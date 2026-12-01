"""Milestone 4 release integrity & cross-milestone regression tests (pure Python, zero external deps).

Verifies:
1. All 9 SQL migrations exist in strict sequence, use idempotent DDL, and have balanced SQL syntax.
2. Core static analysis, revision comparison, claim-review provenance, bundle safety,
   redaction, auth crypto, and outbound mailer contracts hold without regressions.
3. docker-compose.yml and .env.example remain aligned for Release 1 staging handoff.
"""
from __future__ import annotations

import io
from pathlib import Path
import re
import tarfile
import tempfile
import unittest

from core.auth_security import (
    decrypt_secret,
    derive_mfa_key,
    encrypt_secret,
    generate_totp_secret,
    totp_at,
    verify_totp_code,
)
from core.bundles import BundleValidationError, validate_source_archive
from core.claim_review import evaluate_claim_from_audit, evaluate_github_checks_claim
from core.comparison import compare_audits
from core.mailer import mailer_capability_status
from core.redaction import redact_structure
from core.static_analyzer import analyze_source_tree

ROOT = Path(__file__).resolve().parents[1]


class ReleaseIntegrityTests(unittest.TestCase):
    def test_migrations_sequence_and_idempotency(self):
        mig_dir = ROOT / "migrations"
        files = sorted(mig_dir.glob("*.sql"))
        names = [f.name for f in files]
        self.assertGreaterEqual(len(names), 9)
        for idx, name in enumerate(names, start=1):
            self.assertTrue(
                name.startswith(f"{idx:03d}_"),
                f"Expected migration {idx:03d}_*, got {name}",
            )
            sql = (mig_dir / name).read_text(encoding="utf-8")
            self.assertEqual(
                sql.count("("),
                sql.count(")"),
                f"Unbalanced parentheses in {name}",
            )
            # Every CREATE TABLE / INDEX in additive migrations must be idempotent
            for match in re.finditer(r"(?i)\bCREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(?!IF\s+NOT\s+EXISTS)", sql):
                self.fail(f"Non-idempotent CREATE statement in {name}: {match.group(0)}")

    def test_docker_compose_and_env_example_alignment(self):
        env_text = (ROOT / ".env.example").read_text(encoding="utf-8")
        compose_text = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
        for var in (
            "CAIRN_API_KEY",
            "CAIRN_APP_ORIGIN",
            "CAIRN_PASSWORD_AUTH",
            "CAIRN_EMAIL_PROVIDER",
            "CAIRN_EMAIL_FROM",
            "CAIRN_SMTP_HOST",
            "CAIRN_SMTP_PORT",
            "CAIRN_SMTP_USER",
            "CAIRN_SMTP_PASSWORD",
            "CAIRN_MFA_ENCRYPTION_KEY",
            "CAIRN_REQUIRE_EMAIL_VERIFICATION",
            "GITHUB_APP_SLUG",
            "CELESTO_API_KEY",
            "DATABASE_URL",
        ):
            self.assertRegex(
                env_text,
                rf"(?m)^{re.escape(var)}=$",
                f"{var}= placeholder missing in .env.example",
            )
            self.assertIn(var, compose_text, f"{var} missing from docker-compose.yml")

        # Ensure optional Celesto default in docker-compose does not use non-empty sentinel
        self.assertNotIn("CELESTO_API_KEY:-replace-me", compose_text)

    def test_static_analyzer_honest_coverage_and_comparison_safety(self):
        source_meta = {
            "kind": "github_repository",
            "repository": "acme/demo-app",
            "display_name": "acme/demo-app",
            "project_key": "gh_name:acme/demo-app",
        }
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "app.py").write_text(
                "import requests\nresp = requests.get('https://example.com', verify=False)\n",
                encoding="utf-8",
            )
            report_v1 = analyze_source_tree(root, source_meta=source_meta)
            self.assertEqual(report_v1["kind"], "application_audit")
            self.assertTrue(len(report_v1["findings"]) >= 1)

            # Second revision with file patched
            (root / "app.py").write_text(
                "import requests\nresp = requests.get('https://example.com', verify=True)\n",
                encoding="utf-8",
            )
            report_v2 = analyze_source_tree(root, source_meta=source_meta)
            cmp_clean = compare_audits(
                report_v1,
                report_v2,
                baseline_id="audit-v1",
                candidate_id="audit-v2",
            )
            self.assertTrue(cmp_clean["comparable"])
            self.assertGreaterEqual(cmp_clean["counts"]["no_longer_observed"], 1)

            # Removing the file completely must classify disappearance under cannot_compare
            (root / "app.py").unlink()
            (root / "other.py").write_text("x = 1\n", encoding="utf-8")
            report_v3 = analyze_source_tree(root, source_meta=source_meta)
            cmp_removed = compare_audits(
                report_v1,
                report_v3,
                baseline_id="audit-v1",
                candidate_id="audit-v3",
            )
            self.assertTrue(cmp_removed["comparable"])
            self.assertGreaterEqual(
                cmp_removed["counts"]["cannot_compare"],
                1,
                "Deleted file finding must be classified under cannot_compare rather than silently fixed",
            )

    def test_claim_review_provenance_and_binding(self):
        # User-supplied CI JSON must carry explicit user-supplied provenance, never provider-verified
        ci_report = evaluate_github_checks_claim(
            assertion="All required CI security checks passed.",
            private_report="",
            repository="owner/repo",
            commit="a" * 40,
            checks=[
                {
                    "id": 101,
                    "name": "security-tests",
                    "outcome": "success",
                }
            ],
            total_checks=1,
            provenance="user_supplied",
        )
        self.assertEqual(ci_report["verdict"], "insufficient_evidence")
        self.assertEqual(ci_report["evidence_provenance"]["source_type"], "user_supplied_ci")
        self.assertFalse(ci_report["evidence_provenance"]["verified_by_provider"])

        # Unrelated custom claim against saved finding must not falsely stamp 'supported'
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "app.py").write_text(
                "import requests\nresp = requests.get('https://example.com', verify=False)\n",
                encoding="utf-8",
            )
            audit_report = analyze_source_tree(
                root,
                source_meta={"kind": "archive", "display_name": "demo", "project_key": "proj:demo"},
            )
            finding = audit_report["findings"][0]
            mismatch = evaluate_claim_from_audit(
                {
                    "claim": "Database backups are encrypted with AES-256.",
                    "predicate": {
                        "rule_id": finding["rule_id"],
                        "condition": "tls_verify_disabled",
                        "path": finding["path"],
                    },
                },
                audit_report,
                originating_finding={
                    "audit_id": "audit-1",
                    "finding_id": finding["id"],
                    "rule_id": finding["rule_id"],
                    "path": finding["path"],
                },
            )
            self.assertEqual(mismatch["verdict"], "insufficient_evidence")
            self.assertFalse(mismatch["claim_binding"]["bound"])

    def test_bundle_traversal_and_redaction_safeguards(self):
        with tempfile.TemporaryDirectory() as tmp:
            bad_tar = Path(tmp) / "evil.tar.gz"
            with tarfile.open(bad_tar, "w:gz") as tar:
                info = tarfile.TarInfo("../escape.txt")
                data = b"nope"
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
            with self.assertRaises(BundleValidationError):
                validate_source_archive(bad_tar)

        redacted = redact_structure({"token": "ghp_1234567890abcdefghijklmnopqrstuvwx"})
        self.assertNotIn("ghp_1234567890abcdefghijklmnopqrstuvwx", str(redacted))

    def test_mfa_and_mailer_smoke(self):
        key = derive_mfa_key("release-check-key")
        sec = generate_totp_secret()
        enc = encrypt_secret(sec, key)
        self.assertEqual(decrypt_secret(enc, key), sec)
        code, step = totp_at(sec, timestamp=1_700_000_000)
        self.assertEqual(verify_totp_code(sec, code, timestamp=1_700_000_000), step)
        self.assertEqual(mailer_capability_status({"EMAIL_PROVIDER": "none"}), "unavailable")

    def test_all_backend_table_references_exist_in_migrations_and_detail_attaches_project(self):
        mig_dir = ROOT / "migrations"
        tables: set[str] = set()
        for f in sorted(mig_dir.glob("*.sql")):
            sql = f.read_text(encoding="utf-8")
            for m in re.finditer(r"(?i)CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)", sql):
                tables.add(m.group(1))
        for p in list((ROOT / "api").glob("*.py")) + list((ROOT / "scripts").glob("*.py")):
            txt = p.read_text(encoding="utf-8")
            for m in re.finditer(r"\b(cairn_[a-z0-9_]+)\b", txt):
                name = m.group(1)
                if name not in tables and not any(name.startswith(t + "_") for t in tables):
                    self.fail(f"{p.name} references unknown table/identifier {name}")

        api_src = (ROOT / "api" / "workspace_api.py").read_text(encoding="utf-8")
        detail_match = re.search(r"def detail\(job_id\):(.*?)(?=\n    @bp\.)", api_src, re.S)
        self.assertIsNotNone(detail_match)
        self.assertIn("job['project']", detail_match.group(1))

        store_src = (ROOT / "api" / "workspace_store.py").read_text(encoding="utf-8")
        purge_match = re.search(r"def purge\(self, upload_root\):(.*)", store_src, re.S)
        self.assertIsNotNone(purge_match)
        self.assertIn("DELETE FROM cairn_auth_tokens", purge_match.group(1))

