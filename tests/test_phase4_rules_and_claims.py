"""Phase 4 tests: Express JS/TS rule, TLS verify, private key headers, exact-pin OSV/cache/catalog advisories, and Claim Review."""

from __future__ import annotations

import io
import json
import os
import tarfile
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import psycopg
import pytest

from api.app import create_app
from core.advisory import AdvisoryLookupError, enrich_audit_with_advisories
from core.claim_review import (
    ClaimValidationError,
    evaluate_claim_from_audit,
    evaluate_github_checks_claim,
    validate_predicate,
    validate_report_input,
)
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


def test_express_cookie_rule_js_ts_clean_spread_and_syntax(tmp_path):
    vuln = analyze_source_tree(
        FIXTURES / "audit_express_vulnerable",
        source_meta={"kind": "archive", "display_name": "express-vuln"},
    )
    express_findings = [f for f in vuln["findings"] if f["rule_id"] == "SRC-EXPRESS-COOKIE"]
    assert len(express_findings) == 3
    paths_and_titles = {(f["path"], f["title"]) for f in express_findings}
    assert ("src/server.js", "Express session cookie `secure` is explicitly disabled") in paths_and_titles
    assert ("src/server.js", "Express session cookie `httpOnly` is explicitly disabled") in paths_and_titles
    assert ("src/admin.ts", "Express session cookie `secure` is explicitly disabled") in paths_and_titles
    chk_vuln = next(c for c in vuln["checks"] if c["rule_id"] == "SRC-EXPRESS-COOKIE")
    assert chk_vuln["status"] == "assessed"
    assert chk_vuln["files_examined"] == 2

    clean = analyze_source_tree(
        FIXTURES / "audit_express_clean",
        source_meta={"kind": "archive", "display_name": "express-clean"},
    )
    assert [f for f in clean["findings"] if f["rule_id"] == "SRC-EXPRESS-COOKIE"] == []
    chk_clean = next(c for c in clean["checks"] if c["rule_id"] == "SRC-EXPRESS-COOKIE")
    assert chk_clean["status"] == "assessed"
    safe_settings = {
        ev.get("setting")
        for ev in clean["evidence_catalog"]
        if ev.get("rule_id") == "SRC-EXPRESS-COOKIE" and ev.get("observed_value") is True
    }
    assert safe_settings == {"cookie.secure", "cookie.httpOnly"}

    spread = analyze_source_tree(
        FIXTURES / "audit_express_spread",
        source_meta={"kind": "archive", "display_name": "express-spread"},
    )
    assert spread["findings"] == []
    chk_spread = next(c for c in spread["checks"] if c["rule_id"] == "SRC-EXPRESS-COOKIE")
    assert chk_spread["status"] == "partial"
    assert any(ev.get("type") == "source_config_ambiguous" for ev in spread["evidence_catalog"])

    broken = tmp_path / "express_broken"
    (broken / "src").mkdir(parents=True)
    (broken / "src" / "broken.js").write_text("function oops( {\n", encoding="utf-8")
    broken_rep = analyze_source_tree(broken, source_meta={"kind": "archive", "display_name": "broken"})
    assert broken_rep["findings"] == []
    assert any(pf["path"] == "src/broken.js" for pf in broken_rep["coverage"]["parser_failures"])
    assert next(c for c in broken_rep["checks"] if c["rule_id"] == "SRC-EXPRESS-COOKIE")["status"] == "failed"


def test_tls_verify_private_keys_and_dependency_pin_extraction():
    rep = analyze_source_tree(
        FIXTURES / "audit_tls_and_keys",
        source_meta={"kind": "archive", "display_name": "tls-keys-deps"},
    )
    tls_findings = [f for f in rep["findings"] if f["rule_id"] == "CFG-TLS-VERIFY"]
    assert len(tls_findings) == 2
    app_tls = next(f for f in tls_findings if f["path"] == "app/client.py")
    test_tls = next(f for f in tls_findings if f["path"] == "tests/test_client.py")
    assert app_tls["severity"] == "high"
    assert test_tls["severity"] == "informational"
    tls_chk = next(c for c in rep["checks"] if c["rule_id"] == "CFG-TLS-VERIFY")
    assert tls_chk["status"] == "partial"

    key_findings = [f for f in rep["findings"] if f["rule_id"] == "CFG-KEY-MATERIAL"]
    assert len(key_findings) == 1
    assert key_findings[0]["path"] == "certs/synthetic_dummy.pem"
    assert key_findings[0]["severity"] == "high"
    serialized = json.dumps(rep)
    assert "SYNTHETIC-TEST-PLACEHOLDER-NO-KEY-MATERIAL" not in serialized

    pinned = rep["inventory"]["pinned_dependencies"]
    assert {(d["ecosystem"], d["name"], d["version"]) for d in pinned} == {
        ("PyPI", "flask", "2.2.5"),
        ("npm", "lodash", "4.17.20"),
    }
    skipped = rep["inventory"]["skipped_dependencies"]
    assert any(s.get("reason") == "non_registry_source" for s in skipped)
    assert any(s.get("reason") == "unpinned_or_version_range" for s in skipped)


def test_advisory_cache_offline_catalog_consent_and_outage_resilience(tmp_path):
    _reset_schema()
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase4-key",
            "UPLOAD_ROOT": str(tmp_path / "uploads"),
        }
    )
    store = app.extensions["workspace_store"]
    client = app.test_client()
    svc = {"X-Cairn-API-Key": "phase4-key"}
    tok = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "adv-tester"}).json["token"]
    account_id = client.get("/api/web/me", headers={**svc, "X-Cairn-Session": tok}).json["account_id"]

    base = analyze_source_tree(
        FIXTURES / "audit_tls_and_keys",
        source_meta={"kind": "archive", "display_name": "adv-app"},
    )
    # 1. Offline mode without consent or catalog skips DEP-ADVISORY while keeping static findings intact
    offline = enrich_audit_with_advisories(base, store=store, account_id=account_id, osv_consent=False)
    assert any(f["rule_id"] == "CFG-TLS-VERIFY" for f in offline["findings"])
    assert any(f["rule_id"] == "CFG-KEY-MATERIAL" for f in offline["findings"])
    dep_off = next(c for c in offline["checks"] if c["rule_id"] == "DEP-ADVISORY")
    assert dep_off["status"] == "skipped"
    assert offline["coverage"]["advisory_freshness"]["status"] == "unassessed"

    # 2. Consented live query populates dated cache & creates DEP-ADVISORY finding
    calls: list[tuple[str, str, str]] = []

    def fake_osv(eco: str, name: str, ver: str):
        calls.append((eco, name, ver))
        if eco == "npm" and name == "lodash" and ver == "4.17.20":
            return [{"id": "GHSA-p6mc-m468-83gw", "summary": "Prototype pollution", "severity": "high", "fixed_versions": ["4.17.21"]}]
        return []

    now_dt = datetime(2026, 11, 26, 12, 0, tzinfo=timezone.utc)
    live = enrich_audit_with_advisories(
        base,
        store=store,
        account_id=account_id,
        osv_consent=True,
        fetcher=fake_osv,
        now=now_dt,
    )
    assert len(calls) == 2
    adv_findings = [f for f in live["findings"] if f["rule_id"] == "DEP-ADVISORY"]
    assert len(adv_findings) == 1
    assert "GHSA-p6mc-m468-83gw" in adv_findings[0]["title"]
    assert "4.17.21" in adv_findings[0]["remediation"]
    dep_live = next(c for c in live["checks"] if c["rule_id"] == "DEP-ADVISORY")
    assert dep_live["status"] == "partial"  # unpinned entries were skipped honestly

    # 3. Cached hit works within 7 days even when osv_consent=False and without calling fetcher
    def forbid_fetch(*_args):
        raise AssertionError("Should hit cache instead of querying OSV again")

    cached = enrich_audit_with_advisories(
        base,
        store=store,
        account_id=account_id,
        osv_consent=False,
        fetcher=forbid_fetch,
        now=now_dt + timedelta(days=3),
    )
    assert [f for f in cached["findings"] if f["rule_id"] == "DEP-ADVISORY"] == adv_findings

    # 4. Stale cache (>7 days) ignores cached rows and consults operator offline catalog when present
    cat_path = tmp_path / "catalog.json"
    cat_path.write_text(
        json.dumps(
            {
                "generated_at": (now_dt + timedelta(days=9)).isoformat(),
                "entries": [
                    {
                        "ecosystem": "PyPI",
                        "name": "flask",
                        "version": "2.2.5",
                        "advisories": [{"id": "PYSEC-2023-62", "summary": "Cookie Vary hint", "severity": "medium", "fixed_versions": ["2.2.5.1"]}],
                    },
                    {"ecosystem": "npm", "name": "lodash", "version": "4.17.20", "advisories": []},
                ],
            }
        ),
        encoding="utf-8",
    )
    from_cat = enrich_audit_with_advisories(
        base,
        store=store,
        account_id=account_id,
        osv_consent=False,
        catalog_path=cat_path,
        now=now_dt + timedelta(days=10),
    )
    cat_findings = [f for f in from_cat["findings"] if f["rule_id"] == "DEP-ADVISORY"]
    assert [f["title"] for f in cat_findings] == ["Known advisory PYSEC-2023-62 for flask (2.2.5)"]
    assert "operator_catalog" in from_cat["coverage"]["advisory_freshness"]["sources"]

    # 5. Live OSV failure preserves static findings intact and marks DEP-ADVISORY failed
    def broken_osv(*_args):
        raise AdvisoryLookupError("timeout")

    failed = enrich_audit_with_advisories(
        base,
        store=store,
        account_id=account_id,
        osv_consent=True,
        fetcher=broken_osv,
        now=now_dt + timedelta(days=20),
    )
    assert any(f["rule_id"] == "CFG-TLS-VERIFY" for f in failed["findings"])
    assert any(f["rule_id"] == "CFG-KEY-MATERIAL" for f in failed["findings"])
    assert next(c for c in failed["checks"] if c["rule_id"] == "DEP-ADVISORY")["status"] == "failed"
    assert failed["coverage"]["advisory_freshness"]["status"] == "lookup_failed"


def test_claim_review_evaluator_contracts_and_validation(tmp_path):
    assert validate_report_input(b"Note text", None, filename="report.md") == "Note text"
    assert validate_report_input(None, "x" * 20_000) == "x" * 20_000
    with pytest.raises(ClaimValidationError):
        validate_report_input(b"bad", None, filename="payload.bin")
    with pytest.raises(ClaimValidationError):
        validate_report_input(b"\xff\xfe\xfd", None, filename="report.txt")
    with pytest.raises(ClaimValidationError):
        validate_report_input(None, "x" * 20_001)
    with pytest.raises(ClaimValidationError):
        validate_predicate({"rule_id": "UNKNOWN-RULE", "path": "app.py"})
    with pytest.raises(ClaimValidationError):
        validate_predicate({"rule_id": "SRC-FLASK-COOKIE", "path": "../etc/passwd"})

    # Express Supported vs Contradicted vs Insufficient (spread)
    exp_vuln = analyze_source_tree(FIXTURES / "audit_express_vulnerable", source_meta={"kind": "archive", "display_name": "ev"})
    sup = evaluate_claim_from_audit(
        {
            "claim": "Express sets cookie.secure to false in src/admin.ts.",
            "predicate": validate_predicate({"rule_id": "SRC-EXPRESS-COOKIE", "condition": "cookie_secure_false", "path": "src/admin.ts"}),
        },
        exp_vuln,
    )
    assert sup["kind"] == "claim_review" and sup["schema_version"] == 1
    assert sup["verdict"] == "supported"
    assert sup["supporting_evidence_ids"]

    exp_clean = analyze_source_tree(FIXTURES / "audit_express_clean", source_meta={"kind": "archive", "display_name": "ec"})
    con = evaluate_claim_from_audit(
        {
            "claim": "Express sets cookie.secure to false in src/server.js.",
            "predicate": validate_predicate({"rule_id": "SRC-EXPRESS-COOKIE", "condition": "cookie_secure_false", "path": "src/server.js"}),
        },
        exp_clean,
    )
    assert con["verdict"] == "contradicted"
    assert con["conflicting_evidence_ids"]

    exp_spread = analyze_source_tree(FIXTURES / "audit_express_spread", source_meta={"kind": "archive", "display_name": "es"})
    amb = evaluate_claim_from_audit(
        {
            "claim": "Express sets cookie.secure to false in src/server.js.",
            "predicate": validate_predicate({"rule_id": "SRC-EXPRESS-COOKIE", "condition": "cookie_secure_false", "path": "src/server.js"}),
        },
        exp_spread,
    )
    assert amb["verdict"] == "insufficient_evidence"

    # Conflicting TLS verify=False and verify=True in same file -> insufficient_evidence
    tls_rep = analyze_source_tree(FIXTURES / "audit_tls_and_keys", source_meta={"kind": "archive", "display_name": "tls"})
    conflicting = evaluate_claim_from_audit(
        {
            "claim": "app/client.py disables TLS verification across calls.",
            "predicate": validate_predicate({"rule_id": "CFG-TLS-VERIFY", "condition": "verify_false", "path": "app/client.py"}),
        },
        tls_rep,
    )
    assert conflicting["verdict"] == "insufficient_evidence"

    # Clean single-assignment TLS verify=True snapshot -> Contradicted
    tls_ok = tmp_path / "tls_ok"
    (tls_ok / "app").mkdir(parents=True)
    (tls_ok / "app" / "client.py").write_text("import requests\ndef ok():\n    return requests.get('https://example.com', verify=True)\n", encoding="utf-8")
    tls_ok_rep = analyze_source_tree(tls_ok, source_meta={"kind": "archive", "display_name": "tls-ok"})
    tls_con = evaluate_claim_from_audit(
        {
            "claim": "app/client.py calls requests with verify=False.",
            "predicate": validate_predicate({"rule_id": "CFG-TLS-VERIFY", "condition": "verify_false", "path": "app/client.py"}),
        },
        tls_ok_rep,
    )
    assert tls_con["verdict"] == "contradicted"

    # Green CI alone -> always insufficient_evidence
    gh_res = evaluate_github_checks_claim(
        assertion="All auth checks pass security review.",
        private_report="",
        repository="acme/api",
        commit="a" * 40,
        checks=[{"id": 1, "name": "ci / unit-tests", "outcome": "success"}],
        total_checks=1,
    )
    assert gh_res["verdict"] == "insufficient_evidence"
    assert gh_res["predicate"]["rule_id"] == "GITHUB-CHECK-RUNS"


def test_claim_reviews_api_modes_worker_and_isolation(tmp_path):
    _reset_schema()
    upload_dir = tmp_path / "uploads"
    scan_in = tmp_path / "scan_in"
    scan_out = tmp_path / "scan_out"
    upload_dir.mkdir()
    scan_in.mkdir()
    scan_out.mkdir()

    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase4-key",
            "API_RATE_LIMIT": 1000,
            "UPLOAD_ROOT": str(upload_dir),
            "FEATURE_APPLICATION_AUDIT": True,
            "FEATURE_CLAIM_REVIEW": True,
            "CAPABILITY_LOCAL_SCANNER": True,
        }
    )
    client = app.test_client()
    store = app.extensions["workspace_store"]
    svc = {"X-Cairn-API-Key": "phase4-key"}
    tok_a = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "user-a"}).json["token"]
    tok_b = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "user-b"}).json["token"]
    with psycopg.connect(DSN) as db:
        db.execute("UPDATE cairn_accounts SET run_limit = 10")
        db.execute("UPDATE cairn_trial SET run_limit = 25")

    # 1. source_check with uploaded .md report + .tar.gz archive processed via offline scanner
    hdr_a = {**svc, "X-Cairn-Session": tok_a, "Idempotency-Key": "claim-source-check-0001"}
    submit = client.post(
        "/api/web/claim-reviews",
        headers=hdr_a,
        data={
            "evidence_mode": "source_check",
            "claim": "SESSION_COOKIE_SECURE is assigned False in app/config.py.",
            "rule_id": "SRC-FLASK-COOKIE",
            "condition": "secure_false",
            "path": "app/config.py",
            "report_file": (io.BytesIO(b"# External report\nCookie lacks Secure attribute."), "triage.md"),
            "source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_vulnerable_flask")), "vuln.tar.gz"),
        },
    )
    assert submit.status_code == 202, submit.json
    claim_job_id = submit.json["investigation_id"]

    stop = threading.Event()

    def _scanner():
        while not stop.is_set():
            scan_once(scan_in, scan_out)
            time.sleep(0.05)

    t = threading.Thread(target=_scanner, daemon=True)
    t.start()
    try:
        assert process_audit_once(
            store,
            upload_root=upload_dir,
            scanner_input_dir=scan_in,
            scanner_output_dir=scan_out,
            worker_id="claim-w-test",
            scanner_timeout_s=15.0,
        )
    finally:
        stop.set()
        t.join(timeout=2.0)

    detail = client.get(f"/api/web/investigations/{claim_job_id}", headers={**svc, "X-Cairn-Session": tok_a})
    assert detail.status_code == 200
    assert detail.json["job_kind"] == "claim_review"
    assert detail.json["workflow"] == "verification"
    assert detail.json["result"]["kind"] == "claim_review"
    assert detail.json["result"]["verdict"] == "supported"
    assert "Cookie lacks Secure attribute." in detail.json["result"]["private_report_text"]

    # 2. saved_finding mode evaluated directly against User A's audit, rejected for User B
    audit_sub = client.post(
        "/api/web/audits",
        headers={**svc, "X-Cairn-Session": tok_a, "Idempotency-Key": "claim-origin-audit-0001"},
        data={
            "source": (io.BytesIO(_archive_from_dir(FIXTURES / "audit_express_vulnerable")), "express.tar.gz"),
            "archive_project": "express-portal",
        },
    )
    audit_id = audit_sub.json["investigation_id"]
    assert process_audit_once(
        store,
        upload_root=upload_dir,
        scanner_input_dir=scan_in,
        scanner_output_dir=scan_out,
        worker_id="claim-w-test",
        inline_scanner=True,
    )
    audit_detail = client.get(f"/api/web/audits/{audit_id}", headers={**svc, "X-Cairn-Session": tok_a}).json
    finding = audit_detail["result"]["findings"][0]

    cross_user = client.post(
        "/api/web/claim-reviews",
        headers={**svc, "X-Cairn-Session": tok_b, "Idempotency-Key": "claim-cross-user-0001"},
        json={
            "evidence_mode": "saved_finding",
            "claim": "Admin session disables secure cookie.",
            "originating_audit_id": audit_id,
            "finding_id": finding["id"],
        },
    )
    assert cross_user.status_code == 404

    saved_sub = client.post(
        "/api/web/claim-reviews",
        headers={**svc, "X-Cairn-Session": tok_a, "Idempotency-Key": "claim-saved-finding-0001"},
        json={
            "evidence_mode": "saved_finding",
            "claim": "Express session sets secure: false in src/server.js.",
            "originating_audit_id": audit_id,
            "finding_id": finding["id"],
        },
    )
    assert saved_sub.status_code == 201, saved_sub.json
    saved_detail = client.get(
        f"/api/web/investigations/{saved_sub.json['investigation_id']}",
        headers={**svc, "X-Cairn-Session": tok_a},
    ).json
    assert saved_detail["result"]["verdict"] == "supported"
    assert saved_detail["result"]["claim_binding"]["bound"] is True
    assert saved_detail["result"]["originating_finding"]["audit_id"] == audit_id
    assert saved_detail["result"]["originating_finding"]["finding_id"] == finding["id"]

    # 2b. Unrelated claim text against a saved finding must settle as insufficient_evidence
    unbound_sub = client.post(
        "/api/web/claim-reviews",
        headers={**svc, "X-Cairn-Session": tok_a, "Idempotency-Key": "claim-unbound-finding-0001"},
        json={
            "evidence_mode": "saved_finding",
            "claim": "The README declares an MIT license.",
            "originating_audit_id": audit_id,
            "finding_id": finding["id"],
        },
    )
    assert unbound_sub.status_code == 201, unbound_sub.json
    unbound_detail = client.get(
        f"/api/web/investigations/{unbound_sub.json['investigation_id']}",
        headers={**svc, "X-Cairn-Session": tok_a},
    ).json
    assert unbound_detail["result"]["verdict"] == "insufficient_evidence"
    assert unbound_detail["result"]["claim_binding"]["bound"] is False

    # 3. github_checks mode always yields insufficient_evidence with explicit user-supplied provenance
    gh_sub = client.post(
        "/api/web/claim-reviews",
        headers={**svc, "X-Cairn-Session": tok_a, "Idempotency-Key": "claim-gh-checks-0001"},
        json={
            "evidence_mode": "github_checks",
            "claim": "Passing CI guarantees TLS certificates are verified.",
            "repository": "acme/web-portal",
            "commit": "b" * 40,
            "checks": [{"id": 9, "name": "ci / pytest", "outcome": "success"}],
            "total_checks": 1,
        },
    )
    assert gh_sub.status_code == 201
    gh_detail = client.get(
        f"/api/web/investigations/{gh_sub.json['investigation_id']}",
        headers={**svc, "X-Cairn-Session": tok_a},
    ).json
    assert gh_detail["result"]["verdict"] == "insufficient_evidence"
    assert gh_detail["result"]["evidence_provenance"]["source_type"] == "user_supplied_ci"
    assert gh_detail["result"]["evidence_provenance"]["verified_by_provider"] is False

    # 4. Ask offline Q&A on claim_review works cleanly
    qa = client.post(
        f"/api/web/investigations/{saved_sub.json['investigation_id']}/conversation",
        headers={**svc, "X-Cairn-Session": tok_a, "Idempotency-Key": "11111111-1111-1111-1111-111111111111"},
        json={"question": "What is the verdict and missing information?", "mode": "offline"},
    )
    assert qa.status_code == 201, qa.json
    assert qa.json["citations"]
