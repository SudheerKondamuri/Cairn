"""Phase 6 tests: account export, deletion receipts, immutable redacted shares, purge, and admin telemetry."""

from __future__ import annotations

import io
import json
import os
import tarfile
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest

from api.app import create_app
from scripts.audit_worker import process_audit_once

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


def test_account_export_immutable_share_deletion_receipt_and_admin_telemetry(tmp_path):
    _reset_schema()
    upload_dir = tmp_path / "uploads"
    scan_out = tmp_path / "scan_out"
    upload_dir.mkdir()
    scan_out.mkdir()
    hb_file = scan_out / ".scanner-heartbeat"
    hb_file.write_text("ok\n", encoding="utf-8")

    old_out = os.getenv("CAIRN_SCANNER_OUTPUT_DIR")
    os.environ["CAIRN_SCANNER_OUTPUT_DIR"] = str(scan_out)
    try:
        app = create_app(
            {
                "TESTING": True,
                "DATABASE_URL": DSN,
                "API_KEY": "phase6-key",
                "API_RATE_LIMIT": 1000,
                "UPLOAD_ROOT": str(upload_dir),
                "ADMIN_IDENTITIES": "github:ops-admin",
                "FEATURE_APPLICATION_AUDIT": True,
                "CAPABILITY_LOCAL_SCANNER": True,
            }
        )
        client = app.test_client()
        store = app.extensions["workspace_store"]
        svc = {"X-Cairn-API-Key": "phase6-key"}

        tok_a = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "owner-a"}).json["token"]
        tok_b = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "owner-b"}).json["token"]
        tok_adm = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "ops-admin"}).json["token"]

        hdr_a = {**svc, "X-Cairn-Session": tok_a}
        hdr_b = {**svc, "X-Cairn-Session": tok_b}
        hdr_adm = {**svc, "X-Cairn-Session": tok_adm}

        # User A completes an audit with triage + offline conversation, and keeps a second queued job
        sub_a1 = client.post(
            "/api/web/audits",
            headers={**hdr_a, "Idempotency-Key": "p6-a-completed-0001"},
            data={"source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "vuln.tar.gz"), "archive_project": "p6-proj"},
        )
        assert sub_a1.status_code == 202
        aid_a1 = sub_a1.json["investigation_id"]
        assert process_audit_once(
            store,
            upload_root=upload_dir,
            scanner_input_dir=tmp_path / "in",
            scanner_output_dir=scan_out,
            inline_scanner=True,
        )

        # User A leaves a queued audit & User B completes an audit
        sub_a2 = client.post(
            "/api/web/audits",
            headers={**hdr_a, "Idempotency-Key": "p6-a-queued-000002"},
            data={"source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_clean_flask")), "clean.tar.gz"), "archive_project": "p6-proj"},
        )
        assert sub_a2.status_code == 202
        aid_a2 = sub_a2.json["investigation_id"]

        sub_b1 = client.post(
            "/api/web/audits",
            headers={**hdr_b, "Idempotency-Key": "p6-b-completed-0001"},
            data={"source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "b.tar.gz"), "archive_project": "b-proj"},
        )
        assert sub_b1.status_code == 202
        aid_b1 = sub_b1.json["investigation_id"]

        client.patch(
            f"/api/web/audits/{aid_a1}/findings/f-01",
            headers=hdr_a,
            json={"triage_state": "acknowledged", "expected_version": 1},
        )
        client.post(
            f"/api/web/investigations/{aid_a1}/conversation",
            headers={**hdr_a, "Idempotency-Key": str(uuid4())},
            json={"question": "What is the verdict?", "mode": "offline"},
        )

        # Share preview projection matches served /shared/<token> byte-for-byte
        detail_a1 = client.get(f"/api/web/audits/{aid_a1}", headers=hdr_a).json
        share_resp = client.post(f"/api/web/investigations/{aid_a1}/share", headers=hdr_a)
        assert share_resp.status_code == 200
        share_tok = share_resp.json["token"]
        shared_body = client.get(f"/api/web/shared/{share_tok}", headers=svc)
        assert shared_body.status_code == 200
        assert shared_body.json == detail_a1["share_preview"]
        assert shared_body.json == share_resp.json["projection"]

        # Owner export includes A's items cleanly with no secret hashes/tokens
        exp_a = client.get("/api/web/account/export", headers=hdr_a)
        assert exp_a.status_code == 200
        exp_json = exp_a.json
        assert [i["investigation_id"] for i in exp_json["investigations"]] == [aid_a2, aid_a1]
        exp_dump = json.dumps(exp_json)
        assert tok_a not in exp_dump and share_tok not in exp_dump and "token_hash" not in exp_dump

        # Admin operational telemetry reports queue/heartbeat without exposing owner content
        adm = client.get("/api/web/admin", headers=hdr_adm)
        assert adm.status_code == 200
        tel = adm.json["telemetry"]
        assert tel["queued_count"] == 2  # a2 + b1 still queued
        assert isinstance(tel["scanner_heartbeat_age_seconds"], int)
        adm_dump = json.dumps(adm.json)
        assert "What is the verdict?" not in adm_dump
        assert "SESSION_COOKIE_SECURE" not in adm_dump

        # Deletion requires explicit text confirmation and fresh hosted session
        bad_confirm = client.post("/api/web/account/delete", headers=hdr_a, json={"confirm": "wrong"})
        assert bad_confirm.status_code == 422

        with psycopg.connect(DSN) as db:
            db.execute(
                "UPDATE cairn_sessions SET created_at = now() - interval '30 minutes' WHERE account_id = %s",
                (exp_json["account"]["account_id"],),
            )
        stale_del = client.post("/api/web/account/delete", headers=hdr_a, json={"confirm": "DELETE MY WORKSPACE"})
        assert stale_del.status_code == 403 and stale_del.json["code"] == "reauth_required"

        # Fresh sign-in allows deletion; immediately revokes sessions/shares & preserves User B
        tok_a_fresh = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "owner-a"}).json["token"]
        del_ok = client.post(
            "/api/web/account/delete",
            headers={**svc, "X-Cairn-Session": tok_a_fresh},
            json={"confirm": "DELETE MY WORKSPACE"},
        )
        assert del_ok.status_code == 200
        assert del_ok.json["receipt_id"].startswith("del-")
        assert del_ok.json["jobs_deleted"] == 2
        assert del_ok.json["status"] == "purged"

        # Session & share immediately revoked; re-running store.connect() (migrations) preserves deletion/revocation
        assert client.get("/api/web/me", headers={**svc, "X-Cairn-Session": tok_a_fresh}).status_code == 401
        assert client.get(f"/api/web/shared/{share_tok}", headers=svc).status_code == 404
        store.ready = False
        store.connect().close()
        assert client.get(f"/api/web/shared/{share_tok}", headers=svc).status_code == 404

        # Maintenance sweep leaves User B's run intact and does not erase receipt
        store.purge(upload_dir)
        assert client.get(f"/api/web/audits/{aid_b1}", headers=hdr_b).status_code == 200
        with psycopg.connect(DSN) as db:
            rec = db.execute(
                "SELECT status, jobs_deleted FROM cairn_deletion_receipts WHERE receipt_id=%s",
                (del_ok.json["receipt_id"],),
            ).fetchone()
            assert rec == ("purged", 2)
    finally:
        if old_out is None:
            os.environ.pop("CAIRN_SCANNER_OUTPUT_DIR", None)
        else:
            os.environ["CAIRN_SCANNER_OUTPUT_DIR"] = old_out


def test_workspace_credentials_registration_login_and_purge(tmp_path):
    _reset_schema()
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase6-cred-secret",
            "LOCAL_ACCESS": False,
            "PASSWORD_AUTH": True,
            "ADMIN_IDENTITIES": "email:dev@example.com",
            "UPLOAD_ROOT": str(tmp_path),
            "API_RATE_LIMIT": 1000,
        }
    )
    client = app.test_client()
    svc = {"X-Cairn-API-Key": "phase6-cred-secret"}

    bad_pw = client.post("/api/web/auth/register", headers=svc, json={"email": "dev@example.com", "password": "short"})
    assert bad_pw.status_code == 422

    reg = client.post(
        "/api/web/auth/register",
        headers=svc,
        json={"email": "Dev@Example.com", "password": "correct-horse-battery", "display_name": "Dev Reviewer"},
    )
    assert reg.status_code == 201
    tok1 = reg.json["token"]
    assert client.post(
        "/api/web/auth/register",
        headers=svc,
        json={"email": "dev@example.com", "password": "another-password"},
    ).status_code == 409

    credentials_headers = {**svc, "X-Cairn-Session": tok1}
    me = client.get("/api/web/account", headers=credentials_headers)
    assert me.status_code == 200
    assert client.get("/api/web/me", headers=credentials_headers).json == me.json
    assert "email:dev@example.com" in me.json["identities"]
    assert me.json["display_name"] == "Dev Reviewer"
    assert me.json["admin"] is False
    assert client.get("/api/web/admin", headers=credentials_headers).status_code == 403

    app.config["INVITED_IDENTITIES"] = "email:invited@example.com"
    assert client.post(
        "/api/web/auth/register",
        headers=svc,
        json={"email": "invited@example.com", "password": "correct-horse-battery"},
    ).status_code == 403

    wrong = client.post(
        "/api/web/auth/login",
        headers=svc,
        json={"email": "dev@example.com", "password": "wrong-password"},
    )
    assert wrong.status_code == 401

    ok_login = client.post(
        "/api/web/auth/login",
        headers=svc,
        json={"email": "dev@example.com", "password": "correct-horse-battery"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json["account_id"] == reg.json["account_id"]

    del_res = client.post(
        "/api/web/account/delete",
        headers={**svc, "X-Cairn-Session": ok_login.json["token"]},
        json={"confirm": "DELETE MY WORKSPACE"},
    )
    assert del_res.status_code == 200
    assert client.post(
        "/api/web/auth/login",
        headers=svc,
        json={"email": "dev@example.com", "password": "correct-horse-battery"},
    ).status_code == 401

