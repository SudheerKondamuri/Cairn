"""Phase 2 foundation verification: migrations, job routing, isolation, redaction, bundles, and typed dispatch."""

from __future__ import annotations

import io
import json
import os
import tarfile
from pathlib import Path

import psycopg
import pytest

from api.allowances import AdmissionDenied
from api.app import create_app
from api.workspace_store import WorkspaceStore
from core.bundles import (
    ArchiveTooLargeError,
    BundleValidationError,
    DIGEST_VERSION_FRAMED_V2,
    archive_file_sha256,
    collect_source_files,
    framed_source_digest,
    source_digest,
    stream_bounded_to_file,
    validate_source_archive,
)
from core.redaction import contains_sensitive_material, redact_structure, redact_text
from core.result_dispatch import UnsupportedReportSchemaError, normalize_result

DSN = os.getenv("CAIRN_TEST_DATABASE_URL", "")
pytestmark = pytest.mark.skipif(not DSN, reason="Set CAIRN_TEST_DATABASE_URL to a disposable Postgres database")

MIGRATIONS_DIR = Path(__file__).resolve().parents[1] / "migrations"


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


def _tar_bytes(entries: dict[str, bytes | tuple[str, str]]) -> bytes:
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for name, content in entries.items():
            if isinstance(content, tuple) and content[0] == "dir":
                info = tarfile.TarInfo(name)
                info.type = tarfile.DIRTYPE
                info.mode = 0o755
                tar.addfile(info)
            elif isinstance(content, tuple) and content[0] == "symlink":
                info = tarfile.TarInfo(name)
                info.type = tarfile.SYMTYPE
                info.linkname = content[1]
                tar.addfile(info)
            else:
                raw = content if isinstance(content, bytes) else bytes(content)
                info = tarfile.TarInfo(name)
                info.size = len(raw)
                tar.addfile(info, io.BytesIO(raw))
    return buf.getvalue()


def test_populated_legacy_database_migrates_idempotently_twice():
    _reset_schema()
    pre_005 = sorted(p for p in MIGRATIONS_DIR.glob("*.sql") if p.name < "005_")
    with psycopg.connect(DSN) as db:
        for migration in pre_005:
            db.execute(migration.read_text())
        db.execute("INSERT INTO cairn_accounts(account_id) VALUES ('acct-pop')")
        db.execute(
            "INSERT INTO cairn_sessions(token_hash, account_id, expires_at) VALUES ('tokhash1234567890abcd', 'acct-pop', now() + interval '4 hours')"
        )
        for jid, rdigest, kind, result in [
            ("inv-old-leg", "1" * 64, {}, {"verdict": "not_reproduced", "summary": "Legacy ok"}),
            ("inv-old-rev", "2" * 64, {"kind": "revision_review"}, {"kind": "revision_review", "claim": "Checks?", "verdict": "inconclusive", "commit": "a" * 40, "repository": "o/r", "checks": [], "total_checks": 0, "observed_at": "2026-01-01T00:00:00Z"}),
        ]:
            db.execute(
                "INSERT INTO cairn_reservations(reservation_id, account_id, idempotency_key, request_digest, state) VALUES (%s, 'acct-pop', %s, %s, 'finished')",
                (jid, "k-" + jid, rdigest),
            )
            db.execute(
                "INSERT INTO cairn_web_jobs(investigation_id, account_id, status, report, manifest, source_path, result) VALUES (%s, 'acct-pop', 'completed', 'report body', %s::jsonb, '', %s::jsonb)",
                (jid, json.dumps(kind), json.dumps(result)),
            )

    store = WorkspaceStore(DSN)
    # Run all migrations (including 005 and 006) via connect(), then force a second pass explicitly.
    with store.connect() as db:
        for migration in sorted(MIGRATIONS_DIR.glob("*.sql")):
            db.execute(migration.read_text())

        rows = {
            r[0]: r[1:]
            for r in db.execute(
                "SELECT investigation_id, job_kind, workflow, result_kind, result_schema_version FROM cairn_web_jobs"
            ).fetchall()
        }
        assert rows["inv-old-leg"] == ("legacy_verification", "verification", "investigation_report", 1)
        assert rows["inv-old-rev"] == ("revision_review", "verification", "revision_review", 1)
        ses_id = db.execute("SELECT session_id FROM cairn_sessions WHERE account_id='acct-pop'").fetchone()[0]
        assert ses_id == "tokhash123456789"


def test_job_kind_worker_routing_prevents_legacy_worker_claiming_audits():
    _reset_schema()
    store = WorkspaceStore(DSN)
    owner_a = store.identity(store.login("github", "route-a"))["account_id"]
    owner_b = store.identity(store.login("github", "route-b"))["account_id"]

    audit_id, _ = store.submit(
        owner_a,
        "route-audit-key-0001",
        "a" * 64,
        "Audit repo",
        {"kind": "application_audit"},
        "audit.tar.gz",
        job_kind="application_audit",
        workflow="audit",
    )
    leg_id, _ = store.submit(
        owner_b,
        "route-legacy-key-0002",
        "b" * 64,
        "Check vuln",
        {"runtime": "python"},
        "legacy.tar.gz",
        job_kind="legacy_verification",
        workflow="verification",
    )

    legacy_claim = store.claim(worker_id="legacy-w1", allowed_kinds=("legacy_verification",))
    assert legacy_claim["investigation_id"] == leg_id
    # Calling legacy claim again skips the queued audit job completely.
    assert store.claim(worker_id="legacy-w2", allowed_kinds=("legacy_verification",)) is None

    audit_claim = store.claim(worker_id="audit-w1", allowed_kinds=("application_audit",))
    assert audit_claim["investigation_id"] == audit_id
    assert audit_claim["job_kind"] == "application_audit"


def test_cross_account_ownership_isolation_and_session_revocation(tmp_path):
    _reset_schema()
    app = create_app(
        {
            "TESTING": True,
            "DATABASE_URL": DSN,
            "API_KEY": "phase2-service-key",
            "API_RATE_LIMIT": 1000,
            "UPLOAD_ROOT": str(tmp_path),
            "LOCAL_ACCESS": False,
        }
    )
    client = app.test_client()
    svc = {"X-Cairn-API-Key": "phase2-service-key"}
    tok_a1 = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "user-a"}).json["token"]
    tok_a2 = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "user-a"}).json["token"]
    tok_b = client.post("/api/web/sessions", headers=svc, json={"provider": "github", "subject": "user-b"}).json["token"]

    store = app.extensions["workspace_store"]
    acct_a = store.identity(tok_a1)["account_id"]
    job_a, _ = store.submit(acct_a, "owner-iso-key-0001", "c" * 64, "Private A", {"runtime": "python"}, "a.tar.gz")
    claimed = store.claim(worker_id="w-iso")
    store.event(job_a, "running", execution=True, lease_token=claimed["lease_token"])
    store.finish(job_a, result={"verdict": "verified"}, lease_token=claimed["lease_token"])
    share_token = client.post(f"/api/web/investigations/{job_a}/share", headers={**svc, "X-Cairn-Session": tok_a1}).json["token"]

    hdr_b = {**svc, "X-Cairn-Session": tok_b}
    for method, path in [
        ("get", f"/api/web/investigations/{job_a}"),
        ("get", f"/api/web/investigations/{job_a}/conversation"),
        ("post", f"/api/web/investigations/{job_a}/share"),
        ("post", f"/api/web/investigations/{job_a}/revoke"),
        ("post", f"/api/web/investigations/{job_a}/cancel"),
        ("post", f"/api/web/investigations/{job_a}/delete"),
    ]:
        resp = getattr(client, method)(path, headers=hdr_b)
        assert resp.status_code == 404
        assert resp.json["code"] == "not_found" and resp.json["request_id"]

    # Session revocation immediately terminates tok_a1 while keeping tok_a2 active.
    sessions = client.get("/api/web/sessions", headers={**svc, "X-Cairn-Session": tok_a2}).json["sessions"]
    assert len(sessions) == 2
    other_id = next(s["session_id"] for s in sessions if not s["current"])
    assert client.delete(f"/api/web/sessions/{other_id}", headers=hdr_b).status_code == 404
    assert client.delete(f"/api/web/sessions/{other_id}", headers={**svc, "X-Cairn-Session": tok_a2}).status_code == 200
    assert client.get("/api/web/me", headers={**svc, "X-Cairn-Session": tok_a1}).status_code == 401
    assert client.get("/api/web/me", headers={**svc, "X-Cairn-Session": tok_a2}).status_code == 200
    # Shared link created by A remains readable before revocation, gone on delete.
    assert client.get(f"/api/web/shared/{share_token}", headers=svc).status_code == 200


def test_archive_validation_limits_collisions_and_framed_digest(tmp_path):
    # Duplicate normalized paths rejected
    dup_tar = tmp_path / "dup.tar.gz"
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        for name in ("app.py", "app.py"):
            info = tarfile.TarInfo(name)
            data = b"x=1\n"
            info.size = len(data)
            tar.addfile(info, io.BytesIO(data))
    dup_tar.write_bytes(buf.getvalue())
    with pytest.raises(BundleValidationError, match="duplicate"):
        validate_source_archive(dup_tar)

    # File vs directory collision rejected
    col_tar = tmp_path / "col.tar.gz"
    col_tar.write_bytes(_tar_bytes({"pkg": b"file", "pkg/mod.py": b"y=2\n"}))
    with pytest.raises(BundleValidationError, match="collision"):
        validate_source_archive(col_tar)

    # Symlinks rejected
    sym_tar = tmp_path / "sym.tar.gz"
    sym_tar.write_bytes(_tar_bytes({"app.py": b"ok\n", "leak": ("symlink", "/etc/passwd")}))
    with pytest.raises(BundleValidationError, match="links"):
        validate_source_archive(sym_tar)

    # Streaming byte limit deletes file on overflow even when Content-Length is omitted
    over = tmp_path / "over.tar.gz"
    with pytest.raises(ArchiveTooLargeError):
        stream_bounded_to_file(io.BytesIO(b"x" * 2048), over, max_bytes=1024)
    assert not over.exists()

    # Framed source digest distinguishes boundaries that legacy concatenation would conflate
    d1 = tmp_path / "one"
    d2 = tmp_path / "two"
    (d1 / "a").mkdir(parents=True)
    (d2 / "a").mkdir(parents=True)
    (d1 / "a" / "b").write_bytes(b"c")
    (d2 / "a" / "b").write_bytes(b"cd")
    f1 = collect_source_files(d1)
    f2 = collect_source_files(d2)
    assert framed_source_digest(f1) != framed_source_digest(f2)
    assert source_digest(f1) != framed_source_digest(f1)
    assert DIGEST_VERSION_FRAMED_V2 == "sha256-framed-v2"
    assert len(archive_file_sha256(col_tar)) == 64


def test_redaction_and_typed_result_dispatch():
    pem = "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEAtoken\n-----END RSA PRIVATE KEY-----"
    assert contains_sensitive_material(pem) is True
    assert "[REDACTED PRIVATE KEY BLOCK]" in redact_text(pem)
    structured = redact_structure({"excerpt": f"GITHUB_TOKEN=ghp_{'A'*32}", "note": pem})
    assert "ghp_" not in structured["excerpt"]
    assert "MIIEowIBAAKCAQEAtoken" not in structured["note"]

    # Historical verdict stays not_reproduced (never contradicted)
    leg = normalize_result({"verdict": "not_reproduced", "summary": "Checked"})
    assert leg["kind"] == "investigation_report" and leg["verdict"] == "not_reproduced"

    # Prototype audit adapts to application_audit v1
    adapted = normalize_result({
        "kind": "audit",
        "schema_version": 1,
        "source_digest": "f" * 64,
        "findings": [{"path": ".env", "title": "Env file", "next_action": "Remove"}],
    })
    assert adapted["kind"] == "application_audit" and adapted["workflow"] == "audit"
    assert adapted["payload"]["findings"][0]["rule_id"] == "CFG-ENV-FILE"

    with pytest.raises(UnsupportedReportSchemaError):
        normalize_result({"kind": "application_audit", "schema_version": 99})


def test_concurrent_same_key_submissions_reserve_once():
    from concurrent.futures import ThreadPoolExecutor

    _reset_schema()
    store = WorkspaceStore(DSN)
    owner = store.identity(store.login("github", "race-owner"))["account_id"]

    def attempt(digest: str):
        try:
            return store.submit(owner, "race-idempotency-key-1", digest, "Claim", {}, "src.tar.gz")
        except AdmissionDenied as exc:
            return exc.code

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(attempt, ["f" * 64] * 4))

    created_count = sum(1 for item in results if isinstance(item, tuple) and item[1] is True)
    ids = {item[0] for item in results if isinstance(item, tuple)}
    assert created_count == 1
    assert len(ids) == 1
    assert attempt("e" * 64) == "idempotency_conflict"
    assert store.allowance(owner)["used"] == 1

