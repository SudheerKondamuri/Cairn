"""Phase 3 tests: isolated static scanner, audit slice rules (CFG-ENV-FILE, SRC-FLASK-COOKIE), API, and determinism."""

from __future__ import annotations

import io
import json
import os
import tarfile
from pathlib import Path

import psycopg
import pytest

from api.app import create_app
from core.static_analyzer import analyze_source_tree
from scripts.audit_worker import process_audit_once
from scripts.static_scanner_entrypoint import scan_once

DSN = os.getenv("CAIRN_TEST_DATABASE_URL", "")
FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
pytestmark = pytest.mark.skipif(not DSN, reason="Set CAIRN_TEST_DATABASE_URL to a disposable Postgres database")


def _reset_schema():
    with psycopg.connect(DSN) as db:
        db.execute(
            """DROP TABLE IF EXISTS
               cairn_mfa_recovery_codes, cairn_account_mfa, cairn_auth_tokens, cairn_credentials,
               cairn_deletion_receipts, cairn_advisory_cache, cairn_comparisons, cairn_shares,
               cairn_triage_events, cairn_findings, cairn_source_revisions, cairn_projects,
               cairn_guest_cleanup, cairn_report_turns, cairn_admin_audit,
               cairn_allowance_requests, cairn_job_events, cairn_web_jobs,
               cairn_sessions, cairn_reservations, cairn_trial, cairn_identities,
               cairn_accounts CASCADE"""
        )


def _archive_from_dir(directory: Path) -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for path in sorted(directory.rglob("*")):
            if path.is_file():
                tar.add(path, arcname=path.relative_to(directory).as_posix())
    return buf.getvalue()


def test_phase3_rules_positive_opposite_ambiguous_and_determinism():
    vuln = analyze_source_tree(
        FIXTURES / "audit_vulnerable_flask",
        source_meta={"kind": "archive", "display_name": "flask-sample"},
    )
    assert vuln["kind"] == "application_audit" and vuln["schema_version"] == 1
    assert vuln["coverage"]["outcome"] == "findings_present"
    rule_ids = [f["rule_id"] for f in vuln["findings"]]
    assert "CFG-ENV-FILE" in rule_ids
    assert "SRC-FLASK-COOKIE" in rule_ids
    cookie_finding = next(f for f in vuln["findings"] if f["rule_id"] == "SRC-FLASK-COOKIE")
    assert cookie_finding["path"] == "app/config.py"
    assert cookie_finding["line_start"] == 4
    assert cookie_finding["severity"] == "medium" and cookie_finding["confidence"] == "high"
    # Placeholder secret contents are never copied into env finding
    env_finding = next(f for f in vuln["findings"] if f["rule_id"] == "CFG-ENV-FILE")
    assert env_finding["path"] == ".env"
    assert "development" not in json.dumps(env_finding)

    # Identical snapshot yields identical digest, fingerprints, and normalized observations
    vuln_repeat = analyze_source_tree(
        FIXTURES / "audit_vulnerable_flask",
        source_meta={"kind": "archive", "display_name": "flask-sample"},
    )
    assert vuln_repeat["source"]["content_digest"] == vuln["source"]["content_digest"]
    assert vuln_repeat["findings"] == vuln["findings"]

    # Clean opposite fixture yields zero findings with both checks assessed
    clean = analyze_source_tree(
        FIXTURES / "audit_clean_flask",
        source_meta={"kind": "archive", "display_name": "flask-sample"},
    )
    assert clean["findings"] == []
    assert clean["coverage"]["outcome"] == "no_findings_in_assessed_checks"
    assert clean["coverage"]["headline"] == "No findings in the assessed checks"
    clean_checks = {c["rule_id"]: c for c in clean["checks"]}
    assert clean_checks["CFG-ENV-FILE"]["status"] == "assessed"
    assert clean_checks["SRC-FLASK-COOKIE"]["status"] == "assessed"
    assert any(ev.get("observed_value") is True for ev in clean["evidence_catalog"])

    # Ambiguous dynamic expression + syntax error triggers partial coverage, zero false positives
    ambig = analyze_source_tree(
        FIXTURES / "audit_ambiguous_syntax",
        source_meta={"kind": "archive", "display_name": "ambig-sample"},
    )
    assert ambig["findings"] == []
    assert ambig["coverage"]["outcome"] == "no_findings_with_incomplete_coverage"
    assert "incomplete coverage" in ambig["coverage"]["headline"].lower()
    flask_chk = next(c for c in ambig["checks"] if c["rule_id"] == "SRC-FLASK-COOKIE")
    assert flask_chk["status"] == "partial"
    assert len(ambig["coverage"]["parser_failures"]) == 1
    assert ambig["coverage"]["parser_failures"][0]["path"] == "app/broken_module.py"


def test_audit_api_container_scanner_handshake_and_persistence(tmp_path):
    import threading
    import time

    _reset_schema()
    upload_dir = tmp_path / "uploads"
    scan_in = tmp_path / "scan_in"
    scan_out = tmp_path / "scan_out"
    upload_dir.mkdir()
    scan_in.mkdir()
    scan_out.mkdir()

    # Disabled feature flag returns 503 cleanly
    disabled_app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase3-key",
            "UPLOAD_ROOT": str(upload_dir),
            "FEATURE_APPLICATION_AUDIT": False,
        }
    )
    dclient = disabled_app.test_client()
    svc = {"X-Cairn-API-Key": "phase3-key"}
    tok = dclient.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "auditor"}).json["token"]
    gated = dclient.post(
        "/api/web/audits",
        headers={**svc, "X-Cairn-Session": tok, "Idempotency-Key": "audit-gated-key-0001"},
        data={"source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "vuln.tar.gz")},
    )
    assert gated.status_code == 503
    assert gated.json["code"] == "audit_unavailable"

    # Enabled app + coordinator worker + offline scanner container entrypoint
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase3-key",
            "API_RATE_LIMIT": 1000,
            "UPLOAD_ROOT": str(upload_dir),
            "FEATURE_APPLICATION_AUDIT": True,
            "CAPABILITY_LOCAL_SCANNER": True,
        }
    )
    client = app.test_client()
    store = app.extensions["workspace_store"]
    tok_b = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "other-user"}).json["token"]

    hdr = {**svc, "X-Cairn-Session": tok, "Idempotency-Key": "audit-vuln-key-00001"}
    submit = client.post(
        "/api/web/audits",
        headers=hdr,
        data={
            "source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "vuln.tar.gz"),
            "archive_project": "northstar-config",
        },
    )
    assert submit.status_code == 202, submit.json
    job_id = submit.json["investigation_id"]
    assert submit.json["detail_url"] == f"/workspace/audits/{job_id}"

    # Same key + same bytes returns accepted run idempotently; changed archive returns 409
    replay = client.post(
        "/api/web/audits",
        headers=hdr,
        data={
            "source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "vuln.tar.gz"),
            "archive_project": "northstar-config",
        },
    )
    assert replay.status_code == 202 and replay.json["investigation_id"] == job_id
    conflict = client.post(
        "/api/web/audits",
        headers=hdr,
        data={
            "source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_clean_flask")), "clean.tar.gz"),
            "archive_project": "northstar-config",
        },
    )
    assert conflict.status_code == 409

    # Run offline scanner polling alongside coordinator audit_worker
    stop = threading.Event()

    def _scanner_sim():
        while not stop.is_set():
            scan_once(scan_in, scan_out)
            time.sleep(0.05)

    t = threading.Thread(target=_scanner_sim, daemon=True)
    t.start()
    try:
        processed = process_audit_once(
            store,
            upload_root=upload_dir,
            scanner_input_dir=scan_in,
            scanner_output_dir=scan_out,
            worker_id="audit-w-test",
            scanner_timeout_s=15.0,
        )
        assert processed is True
    finally:
        stop.set()
        t.join(timeout=2.0)

    # All staged uploads and scanner files cleaned cleanly
    assert list(upload_dir.iterdir()) == []
    assert [p for p in scan_in.iterdir()] == []
    assert [p for p in scan_out.iterdir() if not p.name.startswith(".")] == []

    # Owner reads completed audit + relational findings; User B receives 404
    detail = client.get(f"/api/web/audits/{job_id}", headers={**svc, "X-Cairn-Session": tok})
    assert detail.status_code == 200
    assert detail.json["status"] == "completed"
    assert detail.json["result"]["kind"] == "application_audit"
    assert len(detail.json["findings_state"]) == 2
    assert client.get(f"/api/web/audits/{job_id}", headers={**svc, "X-Cairn-Session": tok_b}).status_code == 404

    # History workflow filter includes this audit cleanly
    hist = client.get("/api/web/investigations?workflow=audit", headers={**svc, "X-Cairn-Session": tok}).json
    assert [h["investigation_id"] for h in hist["items"]] == [job_id]

