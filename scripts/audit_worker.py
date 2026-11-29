#!/usr/bin/env python3
"""Coordinator worker for read-only application audits.

Claims only `application_audit` jobs, stages verified source archives for the
isolated scanner container (zero egress, read-only input), correlates outputs by
(job_id, lease_token), validates schema contracts, and persists findings.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import tempfile
import threading
import time
from pathlib import Path

from api.allowances import AdmissionDenied
from api.workspace_store import WorkspaceStore
from core.advisory import enrich_audit_with_advisories
from core.bundles import MAX_ARCHIVE_COMPRESSED_BYTES, archive_file_sha256, validate_source_archive
from core.claim_review import evaluate_claim_from_audit
from core.control import InvestigationCancelled
from core.result_dispatch import UnsupportedReportSchemaError, normalize_result
from core.static_analyzer import V1_RULES

try:
    from scripts.runner import ROOT, load_env
except ImportError:
    from runner import ROOT, load_env

AUDIT_KINDS = ("application_audit", "claim_review")
DEFAULT_SCAN_TIMEOUT_S = 120.0
SCAN_CLEANUP_GRACE_S = 30.0
MAX_RESULT_BYTES = 2 * 1024 * 1024


def _cleanup_scanner_artifacts(input_dir: Path, output_dir: Path, prefix: str) -> None:
    for directory in (input_dir, output_dir):
        if not directory.is_dir():
            continue
        for item in directory.iterdir():
            if item.name.startswith(prefix) or item.name.startswith(f".{prefix}"):
                item.unlink(missing_ok=True)


def run_container_scanner(
    *,
    job_id: str,
    lease_token: str,
    archive_path: Path,
    archive_sha: str,
    manifest: dict,
    input_dir: Path,
    output_dir: Path,
    is_cancelled,
    timeout_s: float = DEFAULT_SCAN_TIMEOUT_S,
) -> dict:
    prefix = f"{job_id}.{lease_token}"
    staged_archive = input_dir / f"{prefix}.tar.gz"
    staged_tmp = input_dir / f".{prefix}.tar.gz.tmp"
    ready_file = input_dir / f"{prefix}.ready.json"
    ready_tmp = input_dir / f".{prefix}.ready.json.tmp"
    result_file = output_dir / f"{prefix}.result.json"

    input_dir.mkdir(parents=True, exist_ok=True)
    output_dir.mkdir(parents=True, exist_ok=True)

    try:
        staged_tmp.write_bytes(archive_path.read_bytes())
        os.chmod(staged_tmp, 0o644)
        os.replace(staged_tmp, staged_archive)

        req_payload = {
            "job_id": job_id,
            "lease_token": lease_token,
            "archive_name": staged_archive.name,
            "archive_sha256": archive_sha,
            "enabled_rules": manifest.get("enabled_rules") or list(V1_RULES),
            "source_meta": {
                "kind": manifest.get("source_kind", "archive"),
                "project_key": manifest.get("project_key"),
                "project_id": manifest.get("project_id"),
                "display_name": manifest.get("display_name") or manifest.get("repository") or "Uploaded archive",
                "repository_id": manifest.get("repository_id"),
                "repository": manifest.get("repository"),
                "submitted_ref": manifest.get("submitted_ref") or manifest.get("ref"),
                "resolved_sha": manifest.get("resolved_sha") or manifest.get("commit"),
                "archive_sha256": archive_sha,
            },
        }
        ready_tmp.write_text(json.dumps(req_payload, ensure_ascii=True), encoding="utf-8")
        os.chmod(ready_tmp, 0o644)
        os.replace(ready_tmp, ready_file)

        deadline = time.monotonic() + timeout_s
        while time.monotonic() < deadline:
            if is_cancelled():
                raise InvestigationCancelled()
            if result_file.is_file():
                if result_file.stat().st_size > MAX_RESULT_BYTES + 4096:
                    raise ValueError("Scanner output exceeded maximum payload limit.")
                envelope = json.loads(result_file.read_text(encoding="utf-8"))
                if envelope.get("job_id") != job_id or envelope.get("lease_token") != lease_token:
                    raise ValueError("Scanner output correlation mismatch.")
                if not envelope.get("ok"):
                    raise RuntimeError(str(envelope.get("error") or "Static scanner failed."))
                report = envelope.get("result")
                if not isinstance(report, dict):
                    raise ValueError("Scanner emitted invalid report payload.")
                norm = normalize_result(report)
                if norm["kind"] != "application_audit" or norm["schema_version"] != 1:
                    raise UnsupportedReportSchemaError("Unexpected scanner output schema.")
                return report
            time.sleep(0.25)

        raise TimeoutError(f"Static scanner did not finish within {int(timeout_s)} seconds.")
    finally:
        _cleanup_scanner_artifacts(input_dir, output_dir, prefix)


def process_audit_once(
    store: WorkspaceStore,
    *,
    upload_root: Path,
    scanner_input_dir: Path,
    scanner_output_dir: Path,
    worker_id: str | None = None,
    lease_seconds: int = 120,
    heartbeat_interval: float = 20.0,
    scanner_timeout_s: float = DEFAULT_SCAN_TIMEOUT_S,
    inline_scanner: bool = False,
) -> bool:
    job = store.claim(
        worker_id=worker_id or f"audit-worker-{os.getpid()}",
        lease_seconds=lease_seconds,
        allowed_kinds=AUDIT_KINDS,
    )
    if not job:
        return False

    job_id = job["investigation_id"]
    lease_token = job.get("lease_token") or ""
    archive = upload_root / Path(job["source_path"]).name
    stop_hb = threading.Event()
    lease_lost = threading.Event()

    def _hb_loop() -> None:
        while not stop_hb.wait(heartbeat_interval):
            try:
                if not store.heartbeat(job_id, lease_token=lease_token, lease_seconds=lease_seconds):
                    lease_lost.set()
                    return
            except Exception:
                logging.warning("Audit heartbeat failed for %s", job_id)

    hb_thread = threading.Thread(target=_hb_loop, name=f"cairn-audit-hb-{job_id}", daemon=True)
    if lease_token:
        hb_thread.start()

    def emit(message: str, *, stage: str, execution: bool = False) -> None:
        if lease_lost.is_set():
            raise InvestigationCancelled()
        try:
            store.event(
                job_id,
                message,
                execution=execution,
                lease_token=lease_token,
                stage=stage,
            )
        except AdmissionDenied as exc:
            if exc.code == "cancelled":
                raise InvestigationCancelled()
            raise

    try:
        emit("Validating uploaded archive boundary.", stage="validating", execution=True)
        if not archive.is_file():
            raise FileNotFoundError("Uploaded source archive is missing.")
        validate_source_archive(archive, max_compressed_bytes=MAX_ARCHIVE_COMPRESSED_BYTES)
        archive_sha = archive_file_sha256(archive)
        manifest = dict(job.get("manifest") or {})

        emit("Analyzing snapshot in isolated read-only scanner.", stage="analyzing")
        if inline_scanner:
            from core.bundles import extract_source_archive
            from core.static_analyzer import analyze_source_tree

            with tempfile.TemporaryDirectory(prefix="cairn-audit-inline-") as scratch:
                src = extract_source_archive(archive, Path(scratch) / "src")
                report = analyze_source_tree(
                    src,
                    source_meta={
                        "kind": manifest.get("source_kind", "archive"),
                        "project_key": manifest.get("project_key"),
                        "project_id": manifest.get("project_id"),
                        "display_name": manifest.get("display_name") or manifest.get("repository") or "Uploaded archive",
                        "repository_id": manifest.get("repository_id"),
                        "repository": manifest.get("repository"),
                        "submitted_ref": manifest.get("submitted_ref") or manifest.get("ref"),
                        "resolved_sha": manifest.get("resolved_sha") or manifest.get("commit"),
                        "archive_sha256": archive_sha,
                    },
                    enabled_rules=tuple(manifest.get("enabled_rules") or V1_RULES),
                    execution_backend="local_scanner_inline",
                )
        else:
            report = run_container_scanner(
                job_id=job_id,
                lease_token=lease_token,
                archive_path=archive,
                archive_sha=archive_sha,
                manifest=manifest,
                input_dir=scanner_input_dir,
                output_dir=scanner_output_dir,
                is_cancelled=lease_lost.is_set,
                timeout_s=scanner_timeout_s,
            )

        if job.get("job_kind") == "claim_review":
            emit("Evaluating claim predicate against scanned evidence.", stage="publishing")
            claim_result = evaluate_claim_from_audit(manifest.get("claim_spec") or {}, report)
            store.finish(job_id, result=claim_result, lease_token=lease_token)
        else:
            emit("Enriching pinned dependencies and publishing audit findings.", stage="publishing")
            enriched = enrich_audit_with_advisories(
                report,
                store=store,
                account_id=str(job.get("account_id") or "acct-local"),
                osv_consent=bool(manifest.get("osv_consent")),
            )
            if hasattr(store, "finish_audit"):
                store.finish_audit(job_id, result=enriched, lease_token=lease_token)
            else:
                store.finish(job_id, result=enriched, lease_token=lease_token)
    except InvestigationCancelled:
        pass
    except (Exception, KeyboardInterrupt, SystemExit) as exc:
        logging.warning("Audit worker error on %s: %s", job_id, type(exc).__name__)
        store.finish(
            job_id,
            error=f"Audit failed cleanly ({type(exc).__name__}). Source artifacts were purged.",
            lease_token=lease_token,
        )
        if isinstance(exc, (KeyboardInterrupt, SystemExit)):
            raise
    finally:
        stop_hb.set()
        if hb_thread.is_alive():
            hb_thread.join(timeout=2.0)
        archive.unlink(missing_ok=True)
    return True


def reconcile_scanner_dirs(input_dir: Path, output_dir: Path, *, max_age_s: float = 3600.0) -> int:
    """Remove leftover scanner files older than max_age_s while leaving heartbeats."""
    removed = 0
    cutoff = time.time() - max_age_s
    for directory in (input_dir, output_dir):
        if not directory.is_dir():
            continue
        for item in directory.iterdir():
            if item.name.startswith(".scanner-heartbeat"):
                continue
            try:
                if item.stat().st_mtime < cutoff:
                    item.unlink(missing_ok=True)
                    removed += 1
            except OSError:
                continue
    return removed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true")
    parser.add_argument("--poll-seconds", type=float, default=1.0)
    parser.add_argument("--upload-root", type=Path, default=Path("/var/lib/cairn/uploads"))
    parser.add_argument("--scanner-input-dir", type=Path, default=Path("/scan/input"))
    parser.add_argument("--scanner-output-dir", type=Path, default=Path("/scan/output"))
    args = parser.parse_args(argv)
    load_env()

    dsn = os.getenv("DATABASE_URL")
    if not dsn:
        raise RuntimeError("DATABASE_URL is required for audit worker.")
    store = WorkspaceStore(dsn)
    while True:
        did = process_audit_once(
            store,
            upload_root=args.upload_root,
            scanner_input_dir=args.scanner_input_dir,
            scanner_output_dir=args.scanner_output_dir,
        )
        if args.once:
            return 0
        if not did:
            reconcile_scanner_dirs(args.scanner_input_dir, args.scanner_output_dir)
            time.sleep(args.poll_seconds)


if __name__ == "__main__":
    raise SystemExit(main())
