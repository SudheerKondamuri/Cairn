#!/usr/bin/env python3
"""Process queued Cairn investigations from the Postgres ledger."""

from __future__ import annotations

import argparse
import inspect
import logging
import os
import tempfile
import threading
import time
from collections.abc import Callable
from pathlib import Path

from runner import ROOT, load_env
from investigate import run_investigation

from core.bundles import extract_source_archive
from core.investigation import InvestigationSpec
from api.repository import RunRepository
from api.workspace_store import WorkspaceStore
from api.allowances import AdmissionDenied
from core.control import InvestigationCancelled


def process_once(
    repository: RunRepository,
    *,
    upload_root: Path = ROOT / ".cairn/uploads",
    output_dir: Path = ROOT / "reports/investigations",
) -> bool:
    job = repository.claim_next_investigation()
    if job is None:
        return False
    source_path = Path(str(job["source_path"]))
    if source_path.name != str(source_path):
        repository.fail_investigation(str(job["investigation_id"]), "invalid source path")
        return True
    archive = (upload_root / source_path.name).resolve()
    try:
        archive.relative_to(upload_root.resolve())
        spec = InvestigationSpec.from_mapping(job["manifest"])
        with tempfile.TemporaryDirectory(prefix="cairn-worker-") as temporary:
            source_root = extract_source_archive(archive, Path(temporary))
            report = run_investigation(
                spec,
                source_root,
                investigation_id=str(job["investigation_id"]),
                output_dir=output_dir,
            )
        repository.complete_investigation(str(job["investigation_id"]), report)
    except Exception as exc:
        repository.fail_investigation(
            str(job["investigation_id"]),
            f"{type(exc).__name__}: {exc}",
        )
    finally:
        archive.unlink(missing_ok=True)
    return True


LEGACY_KINDS = ("legacy_verification",)


def process_web_once(
    store,
    *,
    upload_root,
    worker_id: str | None = None,
    lease_seconds: int = 120,
    heartbeat_interval: float = 30.0,
    allowed_kinds: tuple[str, ...] = LEGACY_KINDS,
):
    params = inspect.signature(store.claim).parameters
    if "allowed_kinds" in params or any(
        p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()
    ):
        job = store.claim(
            worker_id=worker_id,
            lease_seconds=lease_seconds,
            allowed_kinds=allowed_kinds,
        )
    else:
        job = store.claim(worker_id=worker_id, lease_seconds=lease_seconds)
    if not job:
        return False
    job_kind = job.get("job_kind", "legacy_verification")
    if job_kind not in LEGACY_KINDS:
        return False
    job_id = job['investigation_id']
    lease_token = job.get('lease_token')
    archive = upload_root / Path(job['source_path']).name
    stop_heartbeat = threading.Event()
    lease_lost = threading.Event()

    def _heartbeat_loop():
        while not stop_heartbeat.wait(heartbeat_interval):
            try:
                if lease_token and not store.heartbeat(
                    job_id, lease_token=lease_token, lease_seconds=lease_seconds
                ):
                    lease_lost.set()
                    return
            except Exception:
                logging.warning("Worker heartbeat failed for %s", job_id)

    heartbeat_thread = threading.Thread(
        target=_heartbeat_loop,
        name=f"cairn-heartbeat-{job_id}",
        daemon=True,
    )
    if lease_token:
        heartbeat_thread.start()

    def progress(message):
        if lease_lost.is_set():
            raise InvestigationCancelled()
        try:
            store.event(
                job_id,
                message,
                execution=message.startswith('creating Celesto guest'),
                lease_token=lease_token,
            )
        except AdmissionDenied as exc:
            if exc.code == 'cancelled':
                raise InvestigationCancelled()
            raise

    try:
        if any(not os.getenv(key) or os.getenv(key) == 'replace-me' for key in ('CELESTO_API_KEY','LLM_API_KEY','LLM_BASE_URL','LLM_MODEL')):
            raise RuntimeError('Investigation providers are not configured')
        spec = InvestigationSpec.from_mapping(job['manifest'])
        with tempfile.TemporaryDirectory(prefix='cairn-private-') as temporary:
            source = extract_source_archive(archive, Path(temporary)/'source')
            report = run_investigation(spec, source, investigation_id=job_id,
                on_guest_created=lambda provider_id: store.track_guest(job_id,provider_id),
                on_guest_deleted=lambda provider_id: store.confirm_cleanup(job_id,provider_id),
                output_dir=Path(temporary)/'results', on_progress=progress, audit_path=Path(temporary)/'commands.jsonl')
        store.finish(job_id, result=report, error=report.get("error"), lease_token=lease_token)
    except (Exception, KeyboardInterrupt, SystemExit) as exc:
        store.finish(
            job_id,
            error='Investigation could not finish. The available activity log records its last confirmed stage.',
            lease_token=lease_token,
        )
        if isinstance(exc, (KeyboardInterrupt, SystemExit)):
            raise
    finally:
        stop_heartbeat.set()
        if heartbeat_thread.is_alive():
            heartbeat_thread.join(timeout=2.0)
        archive.unlink(missing_ok=True)
    return True


def reconcile_cleanup(store):
    pending = store.pending_cleanup()
    if not pending:
        return
    job_id,provider_id = pending
    from celesto import Computer
    from celesto.exceptions import CloudAPIError
    options = {"api_key": os.getenv("CELESTO_API_KEY","")}
    if os.getenv("CELESTO_BASE_URL"):
        options["base_url"] = os.environ["CELESTO_BASE_URL"]
    try:
        Computer.get(provider_id,provider="cloud",**options).delete()
    except CloudAPIError as exc:
        if exc.status_code != 404:
            logging.warning("Cloud cleanup awaiting retry for %s",job_id)
            return
    except Exception:
        logging.warning("Cloud cleanup awaiting retry for %s",job_id)
        return
    store.confirm_cleanup(job_id,provider_id)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="process at most one queued job")
    parser.add_argument("--poll-seconds", type=float, default=5.0)
    parser.add_argument("--upload-root", type=Path, default=ROOT / ".cairn/uploads")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "reports/investigations")
    args = parser.parse_args(argv)
    load_env()
    import signal
    def terminate(signum, frame):
        raise KeyboardInterrupt()
    signal.signal(signal.SIGTERM, terminate)
    repository = RunRepository()
    return run_worker(
        repository,
        upload_root=args.upload_root,
        output_dir=args.output_dir,
        once=args.once,
        poll_seconds=args.poll_seconds,
    )


def run_worker(
    repository: RunRepository,
    *,
    upload_root: Path,
    output_dir: Path,
    once: bool = False,
    poll_seconds: float = 5.0,
    sleep: Callable[[float], None] = time.sleep,
) -> int:
    """Keep polling so jobs submitted after startup are not stranded."""

    web = WorkspaceStore(repository.dsn) if isinstance(repository, RunRepository) else None
    while True:
        if web is not None:
            web.purge(upload_root)
            reconcile_cleanup(web)
            if process_web_once(web, upload_root=upload_root):
                if once: return 0
                continue
        processed = process_once(
            repository, upload_root=upload_root, output_dir=output_dir
        )
        if once:
            return 0
        if not processed:
            sleep(max(poll_seconds, 0.1))


if __name__ == "__main__":
    raise SystemExit(main())
