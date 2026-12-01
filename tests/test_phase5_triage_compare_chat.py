"""Phase 5 tests: finding triage concurrency, same-project comparison, coverage regressions, and scoped chat."""

from __future__ import annotations

import http.server
import io
import json
import os
import tarfile
import threading
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest

from api.app import create_app
from core.comparison import compare_audits
from core.static_analyzer import analyze_source_tree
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


def _archive_from_map(files: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for name, content in sorted(files.items()):
            data = content.encode("utf-8")
            info = tarfile.TarInfo(name)
            info.size = len(data)
            info.mtime = 0
            tar.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def test_comparison_line_shifts_coverage_regression_and_incompatibility(tmp_path):
    # Same project, shifted line numbers stay Still observed; fixed finding becomes No longer observed
    rev_a = tmp_path / "rev_a"
    rev_b = tmp_path / "rev_b"
    (rev_a / "app").mkdir(parents=True)
    (rev_b / "app").mkdir(parents=True)

    (rev_a / ".env").write_text("SECRET=placeholder\n", encoding="utf-8")
    (rev_a / "app" / "config.py").write_text("SESSION_COOKIE_SECURE = False\n", encoding="utf-8")

    # Rev B removes .env (no longer observed), keeps SESSION_COOKIE_SECURE shifted down by 3 lines (still observed), and adds TLS verify=False (new)
    (rev_b / "app" / "config.py").write_text("\n\n\nSESSION_COOKIE_SECURE = False\n", encoding="utf-8")
    (rev_b / "app" / "client.py").write_text("import requests\nrequests.get('https://x', verify=False)\n", encoding="utf-8")

    rep_a = analyze_source_tree(rev_a, source_meta={"kind": "archive", "project_key": "arc:demo", "display_name": "demo"})
    rep_b = analyze_source_tree(rev_b, source_meta={"kind": "archive", "project_key": "arc:demo", "display_name": "demo"})
    diff = compare_audits(rep_a, rep_b, baseline_id="inv-a", candidate_id="inv-b")
    assert diff["comparable"] is True
    assert diff["counts"] == {
        "new": 1,
        "still_observed": 1,
        "no_longer_observed": 1,
        "cannot_compare": 0,
    }

    # Regression case: candidate has syntax error breaking SRC-FLASK-COOKIE -> missing finding MUST be cannot_compare
    rep_broken = analyze_source_tree(
        FIXTURES / "audit_ambiguous_syntax",
        source_meta={"kind": "archive", "project_key": "arc:demo", "display_name": "demo"},
    )
    reg_diff = compare_audits(rep_a, rep_broken, baseline_id="inv-a", candidate_id="inv-broken")
    assert reg_diff["comparable"] is True
    assert reg_diff["compatibility"]["coverage_regression"] is True
    cookie_item = next(i for i in reg_diff["items"] if i["rule_id"] == "SRC-FLASK-COOKIE")
    assert cookie_item["category"] == "cannot_compare"

    # Cross-project incompatibility
    rep_other = analyze_source_tree(rev_b, source_meta={"kind": "archive", "project_key": "arc:other-project", "display_name": "other-project"})
    incompat = compare_audits(rep_a, rep_other, baseline_id="inv-a", candidate_id="inv-other")
    assert incompat["comparable"] is False
    assert "different projects" in incompat["compatibility"]["reason"]

    # Unscoped / legacy arc:default archives must not be compared
    rep_unscoped_a = analyze_source_tree(rev_a, source_meta={"kind": "archive", "project_key": "arc:default", "display_name": "unnamed"})
    rep_unscoped_b = analyze_source_tree(rev_b, source_meta={"kind": "archive", "project_key": "arc:default", "display_name": "unnamed"})
    unscoped_diff = compare_audits(rep_unscoped_a, rep_unscoped_b, baseline_id="inv-u1", candidate_id="inv-u2")
    assert unscoped_diff["comparable"] is False

    # Missing code file in candidate must be classified as cannot_compare rather than no_longer_observed
    rep_tls_only = analyze_source_tree(
        FIXTURES / "audit_tls_and_keys",
        source_meta={"kind": "archive", "project_key": "arc:demo", "display_name": "demo"},
    )
    missing_file_diff = compare_audits(rep_a, rep_tls_only, baseline_id="inv-a", candidate_id="inv-tls")
    assert missing_file_diff["comparable"] is True
    cookie_missing = next(i for i in missing_file_diff["items"] if i["rule_id"] == "SRC-FLASK-COOKIE")
    assert cookie_missing["category"] == "cannot_compare"


def test_triage_concurrency_compare_api_and_scoped_conversation(tmp_path):
    _reset_schema()
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir()
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase5-key",
            "API_RATE_LIMIT": 1000,
            "UPLOAD_ROOT": str(upload_dir),
            "FEATURE_APPLICATION_AUDIT": True,
            "CAPABILITY_LOCAL_SCANNER": True,
        }
    )
    client = app.test_client()
    store = app.extensions["workspace_store"]
    svc = {"X-Cairn-API-Key": "phase5-key"}
    tok_a = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "triage-a"}).json["token"]
    tok_b = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "triage-b"}).json["token"]
    with psycopg.connect(DSN) as db:
        db.execute("UPDATE cairn_accounts SET run_limit = 10")
        db.execute("UPDATE cairn_trial SET run_limit = 25")

    # Submit baseline (vulnerable) and candidate (clean) under same project for User A, plus one for User B
    def _run_audit(tok: str, tarball: bytes, project: str, key: str) -> str:
        res = client.post(
            "/api/web/audits",
            headers={**svc, "X-Cairn-Session": tok, "Idempotency-Key": key},
            data={"source": (io.BytesIO(tarball), f"{project}.tar.gz"), "archive_project": project},
        )
        assert res.status_code == 202, res.json
        assert process_audit_once(
            store,
            upload_root=upload_dir,
            scanner_input_dir=tmp_path / "in",
            scanner_output_dir=tmp_path / "out",
            inline_scanner=True,
        )
        return res.json["investigation_id"]

    base_id = _run_audit(tok_a, _archive_from_dir(FIXTURES / "audit_vulnerable_flask"), "same-app", "p5-base-0000000001")
    cand_id = _run_audit(tok_a, _archive_from_dir(FIXTURES / "audit_clean_flask"), "same-app", "p5-cand-0000000002")
    other_id = _run_audit(tok_b, _archive_from_dir(FIXTURES / "audit_vulnerable_flask"), "same-app", "p5-other-000000003")

    hdr_a = {**svc, "X-Cairn-Session": tok_a}

    # Dismiss without reason -> 422
    no_reason = client.patch(
        f"/api/web/audits/{base_id}/findings/f-01",
        headers=hdr_a,
        json={"triage_state": "dismissed", "expected_version": 1},
    )
    assert no_reason.status_code == 422

    # Valid dismiss -> version 2
    dismissed = client.patch(
        f"/api/web/audits/{base_id}/findings/f-01",
        headers=hdr_a,
        json={"triage_state": "dismissed", "expected_version": 1, "reason": "Handled at ingress proxy."},
    )
    assert dismissed.status_code == 200
    assert dismissed.json["finding"]["triage_state"] == "dismissed"
    assert dismissed.json["finding"]["triage_version"] == 2

    # Stale concurrency conflict with expected_version 1 -> 409 returning current row
    conflict = client.patch(
        f"/api/web/audits/{base_id}/findings/f-01",
        headers=hdr_a,
        json={"triage_state": "acknowledged", "expected_version": 1},
    )
    assert conflict.status_code == 409
    assert conflict.json["code"] == "triage_conflict"
    assert conflict.json["finding"]["triage_version"] == 2

    # Reopen with version 2 -> version 3
    reopened = client.patch(
        f"/api/web/audits/{base_id}/findings/f-01",
        headers=hdr_a,
        json={"triage_state": "open", "expected_version": 2, "reason": "Verify proxy config"},
    )
    assert reopened.status_code == 200 and reopened.json["finding"]["triage_version"] == 3

    # Detail includes triage events, linked project, & chronological comparable baselines
    detail = client.get(f"/api/web/audits/{cand_id}", headers=hdr_a).json
    assert [b["investigation_id"] for b in detail["comparable_baselines"]] == [base_id]
    assert detail["project"] and detail["project"]["project_id"].startswith("prj-")

    # Earlier baseline must NOT list newer candidate as a baseline
    base_detail = client.get(f"/api/web/audits/{base_id}", headers=hdr_a).json
    assert base_detail["comparable_baselines"] == []

    # Persistent project CRUD and ownership isolation
    projects_res = client.get("/api/web/projects", headers=hdr_a)
    assert projects_res.status_code == 200
    proj_id = detail["project"]["project_id"]
    assert any(p["project_id"] == proj_id for p in projects_res.json["items"])
    proj_detail = client.get(f"/api/web/projects/{proj_id}", headers=hdr_a)
    assert proj_detail.status_code == 200
    assert len(proj_detail.json["project"]["audits"]) == 2
    cross_proj = client.get(f"/api/web/projects/{proj_id}", headers={**svc, "X-Cairn-Session": tok_b})
    assert cross_proj.status_code == 404
    patched_proj = client.patch(
        f"/api/web/projects/{proj_id}",
        headers=hdr_a,
        json={"description": "Production Flask service"},
    )
    assert patched_proj.status_code == 200
    assert patched_proj.json["project"]["description"] == "Production Flask service"

    # Compare endpoint succeeds for owner, blocks cross-account with 404
    cmp_res = client.get(f"/api/web/audits/{cand_id}/compare?baseline={base_id}", headers=hdr_a)
    assert cmp_res.status_code == 200
    assert cmp_res.json["counts"]["no_longer_observed"] == 2

    cross_cmp = client.get(f"/api/web/audits/{cand_id}/compare?baseline={other_id}", headers=hdr_a)
    assert cross_cmp.status_code == 404

    # Scoped Q&A citing comparison and finding ("Why was this flagged?"), plus idempotency scope conflict
    q_key = str(uuid4())
    qa_cmp = client.post(
        f"/api/web/investigations/{cand_id}/conversation",
        headers={**hdr_a, "Idempotency-Key": q_key},
        json={"question": "What did the new revision change?", "mode": "offline", "baseline_id": base_id},
    )
    assert qa_cmp.status_code == 201
    cite_ids = {c["id"] for c in qa_cmp.json["citations"]}
    assert "comparison-summary" in cite_ids

    qa_why = client.post(
        f"/api/web/investigations/{base_id}/conversation",
        headers={**hdr_a, "Idempotency-Key": str(uuid4())},
        json={"question": "Why was this flagged?", "mode": "offline", "finding_id": "f-01"},
    )
    assert qa_why.status_code == 201
    assert any(c["id"] in {"selected-finding", "finding-f-01"} for c in qa_why.json["citations"])

    qa_conflict = client.post(
        f"/api/web/investigations/{cand_id}/conversation",
        headers={**hdr_a, "Idempotency-Key": q_key},
        json={"question": "What did the new revision change?", "mode": "offline", "finding_id": "f-01"},
    )
    assert qa_conflict.status_code == 409

    # Test-connection rejects loopback in hosted mode
    hosted_probe = client.post(
        "/api/web/chat/test-endpoint",
        headers=hdr_a,
        json={"endpoint": {"base_url": "http://127.0.0.1:11434/v1", "model": "qwen2.5"}},
    )
    assert hosted_probe.status_code == 400


def test_local_custom_endpoint_synthetic_probe_and_destination_isolation(tmp_path):
    received_histories: list[list] = []

    class _Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            length = int(self.headers.get("Content-Length") or 0)
            body = json.loads(self.rfile.read(length).decode("utf-8"))
            assert "northstar" not in json.dumps(body).lower()
            msgs = body.get("messages") or []
            if msgs and msgs[0].get("role") == "system":
                user_ctx = json.loads(msgs[1]["content"])
                received_histories.append(user_ctx.get("history") or [])
                reply = json.dumps({"summary": "Checked evidence cleanly.", "citations": ["verdict"]})
            else:
                reply = "OK"
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"choices": [{"message": {"content": reply}}]}).encode("utf-8"))

        def log_message(self, *_args):
            return

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    try:
        _reset_schema()
        upload_dir = tmp_path / "uploads"
        upload_dir.mkdir()
        app = create_app(
            {
                "TESTING": True,
                "DATABASE_URL": DSN,
                "API_KEY": "probe-key",
                "LOCAL_ACCESS": True,
                "FEATURE_APPLICATION_AUDIT": True,
                "CAPABILITY_LOCAL_SCANNER": True,
                "UPLOAD_ROOT": str(upload_dir),
            }
        )
        client = app.test_client()
        hdr = {"X-Cairn-API-Key": "probe-key", "X-Cairn-Local": "true"}
        res = client.post(
            "/api/web/chat/test-endpoint",
            headers=hdr,
            json={
                "endpoint": {
                    "base_url": f"http://127.0.0.1:{server.server_port}/v1",
                    "model": "model-a",
                    "api_key": "ephemeral",
                }
            },
        )
        assert res.status_code == 200
        assert res.json["ok"] is True

        # Ask on Destination A, then switch to Destination B -> history must be empty
        sub = client.post(
            "/api/web/audits",
            headers={**hdr, "Idempotency-Key": "p5-dest-iso-0000001"},
            data={"source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "vuln.tar.gz")},
        )
        jid = sub.json["investigation_id"]
        assert process_audit_once(
            app.extensions["workspace_store"],
            upload_root=upload_dir,
            scanner_input_dir=tmp_path / "in",
            scanner_output_dir=tmp_path / "out",
            inline_scanner=True,
        )
        q1 = client.post(
            f"/api/web/investigations/{jid}/conversation",
            headers={**hdr, "Idempotency-Key": str(uuid4())},
            json={
                "question": "Secret-topic first question?",
                "mode": "custom",
                "include_details": True,
                "endpoint": {"base_url": f"http://127.0.0.1:{server.server_port}/v1", "model": "model-a"},
            },
        )
        assert q1.status_code == 201
        q2 = client.post(
            f"/api/web/investigations/{jid}/conversation",
            headers={**hdr, "Idempotency-Key": str(uuid4())},
            json={
                "question": "Fresh second destination question?",
                "mode": "custom",
                "include_details": False,
                "endpoint": {"base_url": f"http://127.0.0.1:{server.server_port}/v1", "model": "model-b"},
            },
        )
        assert q2.status_code == 201
        assert received_histories == [[], []]
    finally:
        server.shutdown()
        server.server_close()

