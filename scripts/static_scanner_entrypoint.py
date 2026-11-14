#!/usr/bin/env python3
"""Non-root, offline static scanner container entrypoint.

Polls a read-only input directory for validated snapshots, executes deterministic
AST/configuration analyzers in bounded scratch space, and atomically writes bounded
JSON results into a separate output directory.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import resource
import shutil
import tempfile
import time
from pathlib import Path

from core.bundles import extract_source_archive
from core.static_analyzer import V1_RULES, analyze_source_tree

MAX_OUTPUT_BYTES = 2 * 1024 * 1024


def _write_heartbeat(output_dir: Path) -> None:
    tmp = output_dir / ".scanner-heartbeat.tmp"
    target = output_dir / ".scanner-heartbeat"
    tmp.write_text(str(int(time.time())), encoding="utf-8")
    os.replace(tmp, target)


def process_request(manifest_path: Path, input_dir: Path, output_dir: Path) -> bool:
    name = manifest_path.name
    if not name.endswith(".ready.json"):
        return False

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return False

    job_id = manifest.get("job_id")
    lease_token = manifest.get("lease_token")
    archive_name = manifest.get("archive_name")
    expected_sha = manifest.get("archive_sha256")
    enabled_rules = tuple(manifest.get("enabled_rules") or V1_RULES)
    source_meta = dict(manifest.get("source_meta") or {})

    if not isinstance(job_id, str) or not isinstance(lease_token, str) or not isinstance(archive_name, str):
        return False
    if Path(archive_name).name != archive_name:
        return False

    out_name = f"{job_id}.{lease_token}.result.json"
    out_path = output_dir / out_name
    if out_path.exists():
        return False

    archive_path = input_dir / archive_name
    if not archive_path.is_file():
        return False

    start = time.monotonic()
    envelope: dict[str, object]
    scratch = tempfile.mkdtemp(prefix=f"cairn-scan-{job_id[:12]}-")
    try:
        # Verify exact compressed tar digest before extracting inside scratch.
        actual_sha = hashlib.sha256(archive_path.read_bytes()).hexdigest()
        if expected_sha and actual_sha != expected_sha:
            raise ValueError("Staged archive digest mismatch.")
        source_root = extract_source_archive(archive_path, Path(scratch) / "src")
        result = analyze_source_tree(
            source_root,
            source_meta=source_meta,
            enabled_rules=enabled_rules,
            execution_backend="local_scanner",
            wall_clock_s=time.monotonic() - start,
        )
        encoded = json.dumps(result, ensure_ascii=True).encode("utf-8")
        if len(encoded) > MAX_OUTPUT_BYTES:
            raise ValueError("Audit result exceeds 2 MiB output payload limit.")
        envelope = {
            "job_id": job_id,
            "lease_token": lease_token,
            "ok": True,
            "result": result,
        }
    except Exception as exc:
        envelope = {
            "job_id": job_id,
            "lease_token": lease_token,
            "ok": False,
            "error": f"{type(exc).__name__}: {str(exc)[:300]}",
        }
    finally:
        shutil.rmtree(scratch, ignore_errors=True)

    payload = json.dumps(envelope, ensure_ascii=True).encode("utf-8")
    tmp_out = output_dir / f".{out_name}.tmp"
    tmp_out.write_bytes(payload)
    os.replace(tmp_out, out_path)
    return True


def scan_once(input_dir: Path, output_dir: Path) -> bool:
    for item in sorted(input_dir.glob("*.ready.json")):
        if process_request(item, input_dir, output_dir):
            return True
    return False


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input-dir", type=Path, default=Path("/scan/input"))
    parser.add_argument("--output-dir", type=Path, default=Path("/scan/output"))
    parser.add_argument("--poll-seconds", type=float, default=0.5)
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args(argv)

    # Apply conservative virtual memory ceiling inside container when supported.
    try:
        resource.setrlimit(resource.RLIMIT_AS, (768 * 1024 * 1024, 768 * 1024 * 1024))
    except (OSError, ValueError):
        pass

    args.output_dir.mkdir(parents=True, exist_ok=True)
    last_hb = 0.0
    while True:
        now = time.monotonic()
        if now - last_hb >= 10.0:
            try:
                _write_heartbeat(args.output_dir)
                last_hb = now
            except OSError:
                pass
        did_work = scan_once(args.input_dir, args.output_dir)
        if args.once:
            return 0
        if not did_work:
            time.sleep(args.poll_seconds)


if __name__ == "__main__":
    raise SystemExit(main())

