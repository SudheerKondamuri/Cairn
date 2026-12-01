"""Milestone 3 tests: pure-Python auth crypto/mailer verification + PostgreSQL integration lifecycle."""
from __future__ import annotations

import os
import re
import unittest

from core.auth_security import (
    build_otpauth_uri,
    decrypt_secret,
    derive_mfa_key,
    encrypt_secret,
    generate_opaque_token,
    generate_recovery_codes,
    generate_totp_secret,
    hash_recovery_code,
    hash_token,
    is_valid_email,
    normalize_email,
    totp_at,
    validate_password_strength,
    verify_totp_code,
)
from core.mailer import (
    ConsoleEmailProvider,
    EmailMessagePayload,
    NullEmailProvider,
    SmtpEmailProvider,
    build_mailer,
    build_password_reset_email,
    build_verification_email,
    mailer_capability_status,
    sanitize_app_origin,
)


class AuthSecurityPureTests(unittest.TestCase):
    def test_password_policy(self):
        self.assertIsNotNone(validate_password_strength("short1!"))
        self.assertIsNotNone(validate_password_strength("            "))
        self.assertIsNotNone(validate_password_strength("password123"))
        self.assertIsNotNone(validate_password_strength("onlylettersxx"))
        self.assertIsNone(validate_password_strength("CairnVault2026!"))
        self.assertIsNone(validate_password_strength("fourteen letter passphrase"))

    def test_email_normalization_and_validation(self):
        self.assertEqual(normalize_email("  Alice@Example.ORG "), "alice@example.org")
        self.assertTrue(is_valid_email("alice@example.org"))
        self.assertFalse(is_valid_email("alice@localhost"))
        self.assertFalse(is_valid_email("no-at-sign.org"))

    def test_secret_encryption_roundtrip_and_tamper_detection(self):
        key = derive_mfa_key("unit-test-mfa-master-key")
        secret = generate_totp_secret()
        envelope = encrypt_secret(secret, key)
        self.assertTrue(envelope.startswith("v1:"))
        self.assertNotIn(secret, envelope)
        self.assertEqual(decrypt_secret(envelope, key), secret)

        # Tampering with MAC or ciphertext fails verification.
        tampered = envelope[:-2] + ("AA" if not envelope.endswith("AA") else "BB")
        with self.assertRaises(ValueError):
            decrypt_secret(tampered, key)

        wrong_key = derive_mfa_key("different-mfa-key")
        with self.assertRaises(ValueError):
            decrypt_secret(envelope, wrong_key)

    def test_totp_rfc6238_sha1_vector_and_replay_guard(self):
        # RFC 6238 Appendix B SHA-1 test seed: "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
        rfc_secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
        code_8, step = totp_at(rfc_secret, timestamp=59, period=30, digits=8)
        self.assertEqual(code_8, "94287082")
        self.assertEqual(step, 1)

        # Standard 6-digit verification within +/-1 window and replay rejection
        code_6, step_now = totp_at(rfc_secret, timestamp=1_700_000_010)
        matched = verify_totp_code(rfc_secret, code_6, timestamp=1_700_000_010)
        self.assertEqual(matched, step_now)
        # Replaying same or older step is rejected
        self.assertIsNone(
            verify_totp_code(
                rfc_secret, code_6, timestamp=1_700_000_010, last_used_step=matched
            )
        )
        # Adjacent +1 step window accepted when later than last_used_step
        next_code, next_step = totp_at(rfc_secret, timestamp=1_700_000_040)
        self.assertEqual(
            verify_totp_code(
                rfc_secret, next_code, timestamp=1_700_000_010, last_used_step=matched
            ),
            next_step,
        )

    def test_otpauth_uri_and_recovery_codes(self):
        secret = "JBSWY3DPEHPK3PXP"
        uri = build_otpauth_uri(secret, "alice@example.org", issuer="Cairn")
        self.assertTrue(uri.startswith("otpauth://totp/Cairn%3Aalice%40example.org?"))
        self.assertIn("secret=JBSWY3DPEHPK3PXP", uri)
        self.assertIn("issuer=Cairn", uri)

        codes, rows = generate_recovery_codes("acct-1234")
        self.assertEqual(len(codes), 8)
        self.assertEqual(len(rows), 8)
        for code, (_, digest) in zip(codes, rows):
            self.assertRegex(code, r"^[A-Z2-9]{4}-[A-Z2-9]{4}$")
            self.assertEqual(
                hash_recovery_code(code.lower().replace("-", ""), account_id="acct-1234"),
                digest,
            )
            self.assertNotEqual(
                hash_recovery_code(code, account_id="acct-other"),
                digest,
            )

    def test_opaque_token_hashing(self):
        t1 = generate_opaque_token()
        t2 = generate_opaque_token()
        self.assertNotEqual(t1, t2)
        self.assertEqual(len(hash_token(t1)), 64)


class MailerPureTests(unittest.TestCase):
    def test_null_provider_reports_honest_unconfigured_state(self):
        provider = build_mailer({"EMAIL_PROVIDER": "none"})
        self.assertIsInstance(provider, NullEmailProvider)
        self.assertFalse(provider.is_configured())
        self.assertEqual(mailer_capability_status({"EMAIL_PROVIDER": "none"}), "unavailable")
        res = provider.send(EmailMessagePayload(to="a@b.com", subject="Hi", text_body="Hello"))
        self.assertFalse(res.delivered)
        self.assertFalse(res.configured)

    def test_console_provider_records_messages_and_rejects_crlf(self):
        sink: list[EmailMessagePayload] = []
        provider = build_mailer(
            {
                "EMAIL_PROVIDER": "console",
                "EMAIL_FROM": "security@cairn.local",
                "EMAIL_TEST_SINK": sink,
            }
        )
        self.assertIsInstance(provider, ConsoleEmailProvider)
        self.assertTrue(provider.is_configured())
        payload = build_verification_email(
            "dev@example.com",
            raw_token="tok-abc123456789",
            app_origin="https://cairn.example.com/",
        )
        res = provider.send(payload)
        self.assertTrue(res.delivered)
        self.assertEqual(len(sink), 1)
        self.assertIn("https://cairn.example.com/verify-email?token=tok-abc123456789", sink[0].text_body)

        with self.assertRaises(ValueError):
            provider.send(
                EmailMessagePayload(
                    to="dev@example.com\r\nBcc: attacker@evil.test",
                    subject="Injected",
                    text_body="Body",
                )
            )

    def test_smtp_config_validation_and_origin_enforcement(self):
        self.assertEqual(
            mailer_capability_status({"EMAIL_PROVIDER": "smtp", "SMTP_HOST": "", "EMAIL_FROM": ""}),
            "unavailable",
        )
        smtp = SmtpEmailProvider(host="smtp.example.org", port=587, sender="no-reply@cairn.org")
        self.assertTrue(smtp.is_configured())
        msg = smtp.build_mime(
            build_password_reset_email(
                "owner@example.org",
                raw_token="reset-tok-12345",
                app_origin="https://app.cairn.org",
            )
        )
        self.assertEqual(msg["To"], "owner@example.org")
        self.assertIn("https://app.cairn.org/reset-password?token=reset-tok-12345", msg.get_content())

        with self.assertRaises(ValueError):
            sanitize_app_origin("http://public.example.com")
        self.assertEqual(sanitize_app_origin("http://localhost:3000/"), "http://localhost:3000")


# Full HTTP + PostgreSQL integration tests (executed when DATABASE_URL, flask, and psycopg are present).
try:
    import pytest
    import psycopg
    from api.app import create_app
except Exception:  # pragma: no cover - optional in container without Postgres/Flask
    pytest = None  # type: ignore[assignment]
    psycopg = None  # type: ignore[assignment]
    create_app = None  # type: ignore[assignment]


_TEST_DSN = os.getenv("CAIRN_TEST_DATABASE_URL") or os.getenv("DATABASE_URL")

if pytest is not None and _TEST_DSN:
    API_KEY = "milestone3-test-service-key"
    HEADERS = {"X-Cairn-API-Key": API_KEY}

    def _reset_m3_schema():
        with psycopg.connect(_TEST_DSN) as db:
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

    def test_milestone3_full_auth_lifecycle_integration():
        _reset_m3_schema()
        sink: list[EmailMessagePayload] = []
        app = create_app(
            {
                "DATABASE_URL": _TEST_DSN,
                "API_KEY": API_KEY,
                "LOCAL_ACCESS": False,
                "PASSWORD_AUTH": True,
                "APP_ORIGIN": "https://cairn.test",
                "EMAIL_PROVIDER": "console",
                "EMAIL_FROM": "no-reply@cairn.test",
                "EMAIL_TEST_SINK": sink,
                "MFA_ENCRYPTION_KEY": "integration-test-mfa-key",
            }
        )
        client = app.test_client()

        # 1. Register -> sends verification email via console sink
        reg = client.post(
            "/api/web/auth/register",
            headers=HEADERS,
            json={
                "email": "alice@example.org",
                "password": "InitialPassword2026!",
                "display_name": "Alice",
            },
        )
        assert reg.status_code == 201
        reg_data = reg.get_json()
        session_token = reg_data["token"]
        assert reg_data["email_verified"] is False
        assert reg_data["verification_email_sent"] is True
        assert len(sink) == 1

        # 2. Extract verification token and confirm email
        match = re.search(r"verify-email\?token=([A-Za-z0-9._~-]+)", sink[0].text_body)
        assert match
        verify_res = client.post(
            "/api/web/auth/verify-email",
            headers=HEADERS,
            json={"token": match.group(1)},
        )
        assert verify_res.status_code == 200
        assert verify_res.get_json()["email_verified"] is True

        # Single-use token cannot be replayed
        replay_res = client.post(
            "/api/web/auth/verify-email",
            headers=HEADERS,
            json={"token": match.group(1)},
        )
        assert replay_res.status_code == 400

        # 3. Change password
        auth_headers = {**HEADERS, "X-Cairn-Session": session_token}
        chg = client.post(
            "/api/web/account/password",
            headers=auth_headers,
            json={
                "current_password": "InitialPassword2026!",
                "new_password": "UpdatedPassword2026!",
                "revoke_other_sessions": True,
            },
        )
        assert chg.status_code == 200

        # 4. Enroll and confirm TOTP 2FA
        enroll = client.post("/api/web/account/mfa/enroll", headers=auth_headers, json={})
        assert enroll.status_code == 200
        secret = enroll.get_json()["secret"]
        code_now, _ = totp_at(secret)
        confirm = client.post(
            "/api/web/account/mfa/confirm",
            headers=auth_headers,
            json={"code": code_now},
        )
        assert confirm.status_code == 200
        recovery_codes = confirm.get_json()["recovery_codes"]
        assert len(recovery_codes) == 8

        # 5. Login now requires MFA challenge (no session token issued before verification)
        login_res = client.post(
            "/api/web/auth/login",
            headers=HEADERS,
            json={"email": "alice@example.org", "password": "UpdatedPassword2026!"},
        )
        assert login_res.status_code == 200
        login_data = login_res.get_json()
        assert login_data["mfa_required"] is True
        assert "token" not in login_data

        # Complete login using a one-time recovery code
        mfa_verify = client.post(
            "/api/web/auth/mfa/verify",
            headers=HEADERS,
            json={
                "challenge_token": login_data["challenge_token"],
                "code": recovery_codes[0],
            },
        )
        assert mfa_verify.status_code == 200
        assert mfa_verify.get_json()["used_recovery_code"] is True
        assert mfa_verify.get_json()["recovery_codes_remaining"] == 7

        # 6. Account export exposes boolean security summary only (never secrets/hashes)
        export_res = client.get("/api/web/account/export", headers=auth_headers)
        assert export_res.status_code == 200
        export_text = export_res.get_data(as_text=True)
        assert secret not in export_text
        assert "scrypt$" not in export_text
        assert export_res.get_json()["account"]["security"]["mfa_enabled"] is True

        # 7. Password reset revokes all sessions
        reset_req = client.post(
            "/api/web/auth/password-reset/request",
            headers=HEADERS,
            json={"email": "alice@example.org"},
        )
        assert reset_req.status_code == 200
        reset_match = re.search(r"reset-password\?token=([A-Za-z0-9._~-]+)", sink[-1].text_body)
        assert reset_match
        reset_confirm = client.post(
            "/api/web/auth/password-reset/confirm",
            headers=HEADERS,
            json={"token": reset_match.group(1), "password": "RecoveredPassword2026!"},
        )
        assert reset_confirm.status_code == 200
        assert reset_confirm.get_json()["sessions_revoked"] >= 1
        assert client.get("/api/web/account", headers=auth_headers).status_code == 401
