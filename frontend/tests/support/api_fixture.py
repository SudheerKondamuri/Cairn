"""Isolated browser fixture using real account storage and real static analyzer. Never shipped in Docker."""
from pathlib import Path
import json
import os
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

from api.app import create_app  # noqa: E402
from audit_worker import process_audit_once  # noqa: E402

class Ledger:
    def list_runs(self):
        return []

with tempfile.TemporaryDirectory(prefix="cairn-browser-test-") as tmpdir:
    root = Path(tmpdir)
    uploads = root / "uploads"
    scan_in = root / "scan_in"
    scan_out = root / "scan_out"
    uploads.mkdir()
    scan_in.mkdir()
    scan_out.mkdir()

    app = create_app(
        {
            "DATABASE_URL": os.environ["DATABASE_URL"],
            "UPLOAD_ROOT": str(uploads),
            "API_KEY": os.environ["CAIRN_API_KEY"],
            "REQUIRE_API_AUTH": True,
            "API_RATE_LIMIT": 10000,
            "ADMIN_IDENTITIES": "github:browser-admin",
            "FEATURE_APPLICATION_AUDIT": os.getenv("CAIRN_FEATURE_APPLICATION_AUDIT", "true").lower() in ("1", "true", "yes"),
            "FEATURE_CLAIM_REVIEW": os.getenv("CAIRN_FEATURE_CLAIM_REVIEW", "true").lower() in ("1", "true", "yes"),
            "CAPABILITY_LOCAL_SCANNER": os.getenv("CAIRN_LOCAL_SCANNER_ENABLED", "true").lower() in ("1", "true", "yes"),
        },
        repository=Ledger(),
    )
    store = app.extensions["workspace_store"]
    store.connect().close()

    def _audit_loop():
        while True:
            try:
                did = process_audit_once(
                    store,
                    upload_root=uploads,
                    scanner_input_dir=scan_in,
                    scanner_output_dir=scan_out,
                    worker_id="browser-audit-worker",
                    inline_scanner=True,
                )
            except Exception:
                did = False
            if not did:
                time.sleep(0.2)

    threading.Thread(target=_audit_loop, daemon=True).start()

    @app.post("/api/test/complete/<job_id>")
    def complete(job_id):
        # Test-only fixture completion for dynamic verification mock.
        report = json.loads((ROOT / "frontend/public/evidence/northstar-vulnerable.json").read_text())
        report["investigation_id"] = job_id
        with store.connect() as db:
            db.execute(
                "UPDATE cairn_web_jobs SET status='running' WHERE investigation_id=%s AND status='queued'",
                (job_id,),
            )
        store.event(job_id, "Test fixture: execution started", execution=True)
        store.finish(job_id, result=report)
        return {"ok": True}

    app.run(host="127.0.0.1", port=8181, threaded=True, use_reloader=False)
