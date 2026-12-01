"""Account-isolated web jobs. Every operation owns its database connection."""
from __future__ import annotations

import copy
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

import psycopg

import re

from core.auth_security import (
    build_otpauth_uri,
    decrypt_secret,
    encrypt_secret,
    generate_opaque_token,
    generate_recovery_codes,
    generate_totp_secret,
    hash_recovery_code,
    hash_token,
    normalize_email,
    verify_totp_code,
)
from core.comparison import compare_audits
from core.redaction import redact_structure
from core.result_dispatch import UnsupportedReportSchemaError, normalize_result

from .allowances import AdmissionDenied, reserve, transition

VALID_JOB_KINDS = frozenset(
    {"legacy_verification", "revision_review", "application_audit", "claim_review"}
)
VALID_STAGES = frozenset({"validating", "analyzing", "publishing"})
VALID_PROJECT_SOURCES = frozenset({"archive", "github_repository", "mixed"})


def _project_slug(name: str, seed: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")[:48] or "project"
    suffix = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:6]
    return f"{base}-{suffix}"

_SCRYPT_N = 16384
_SCRYPT_R = 8
_SCRYPT_P = 1


def _hash_password(password: str, *, salt: bytes | None = None) -> str:
    salt_bytes = salt if salt is not None else secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt_bytes,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=32,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${salt_bytes.hex()}${digest.hex()}"


_DUMMY_PASSWORD_HASH = _hash_password("cairn-dummy-timing-guard", salt=b"0123456789abcdef")


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, n_s, r_s, p_s, salt_hex, key_hex = stored_hash.split("$", 5)
        if scheme != "scrypt":
            return False
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(bytes.fromhex(key_hex)),
        )
        return hmac.compare_digest(derived.hex(), key_hex)
    except Exception:
        return False


def token_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()


def record(cursor):
    row = cursor.fetchone()
    return dict(zip([c.name for c in cursor.description], row)) if row else None


class WorkspaceStore:
    def __init__(self, dsn):
        self.dsn = dsn
        self.ready = False
        self.lock = threading.Lock()

    def connect(self):
        if not self.ready:
            with self.lock:
                if not self.ready:
                    with psycopg.connect(self.dsn, connect_timeout=5) as db:
                        db.execute("SELECT pg_advisory_xact_lock(43821790)")
                        for migration in sorted(
                            (Path(__file__).resolve().parents[1] / "migrations").glob("*.sql")
                        ):
                            db.execute(migration.read_text())
                    self.ready = True
        return psycopg.connect(self.dsn, connect_timeout=5)

    def local_account(self):
        # Dedicated local owner: never impersonate a Google or GitHub identity.
        with self.connect() as db:
            db.execute(
                "INSERT INTO cairn_accounts(account_id, run_limit) VALUES ('acct-local', 999999) ON CONFLICT (account_id) DO UPDATE SET run_limit=999999, suspended=FALSE"
            )
            row = record(
                db.execute(
                    "SELECT account_id,run_limit FROM cairn_accounts WHERE account_id='acct-local'"
                )
            )
            row["identities"] = ["local:owner"]
            row["email"] = ""
            row["email_verified"] = False
            row["has_password"] = False
            row["mfa_enabled"] = False
            row["recovery_codes_remaining"] = 0
            return row

    def login(self, provider, subject, *, allowed=None):
        token = secrets.token_urlsafe(32)
        t_hash = token_hash(token)
        session_id = "ses-" + secrets.token_hex(12)
        with self.connect() as db:
            db.execute("SELECT pg_advisory_xact_lock(43821791)")
            row = db.execute(
                "SELECT account_id FROM cairn_identities WHERE provider=%s AND subject=%s",
                (provider, subject),
            ).fetchone()
            account = row[0] if row else "acct-" + secrets.token_hex(16)
            if not row and allowed and f"{provider}:{subject}" not in allowed:
                raise AdmissionDenied("account_unavailable")
            if not row:
                db.execute("INSERT INTO cairn_accounts(account_id) VALUES (%s)", (account,))
                db.execute(
                    "INSERT INTO cairn_identities(provider,subject,account_id) VALUES (%s,%s,%s)",
                    (provider, subject, account),
                )
            if db.execute(
                "SELECT suspended FROM cairn_accounts WHERE account_id=%s", (account,)
            ).fetchone()[0]:
                raise AdmissionDenied("account_unavailable")
            db.execute("DELETE FROM cairn_sessions WHERE expires_at < now()")
            db.execute(
                """INSERT INTO cairn_sessions(token_hash,session_id,account_id,expires_at,last_active_at)
                   VALUES (%s,%s,%s,now()+interval '8 hours',now())""",
                (t_hash, session_id, account),
            )
        return token

    def register_credentials(self, email, password, *, display_name=""):
        norm_email = email.strip().lower()
        pw_hash = _hash_password(password)
        token = secrets.token_urlsafe(32)
        t_hash = token_hash(token)
        session_id = "ses-" + secrets.token_hex(12)
        with self.connect() as db:
            db.execute("SELECT pg_advisory_xact_lock(43821791)")
            existing = db.execute(
                "SELECT account_id FROM cairn_credentials WHERE email=%s",
                (norm_email,),
            ).fetchone()
            if existing:
                raise AdmissionDenied("email_registered")
            account = "acct-" + secrets.token_hex(16)
            db.execute("INSERT INTO cairn_accounts(account_id) VALUES (%s)", (account,))
            db.execute(
                """INSERT INTO cairn_credentials(email, display_name, password_hash, account_id)
                   VALUES (%s,%s,%s,%s)""",
                (norm_email, display_name.strip()[:80], pw_hash, account),
            )
            db.execute("DELETE FROM cairn_sessions WHERE expires_at < now()")
            db.execute(
                """INSERT INTO cairn_sessions(token_hash,session_id,account_id,expires_at,last_active_at)
                   VALUES (%s,%s,%s,now()+interval '8 hours',now())""",
                (t_hash, session_id, account),
            )
        return token, account

    def login_credentials(self, email, password, *, require_verified: bool = False):
        norm_email = normalize_email(email)
        with self.connect() as db:
            row = db.execute(
                """SELECT c.account_id, c.password_hash, a.suspended, c.email_verified_at,
                          COALESCE(m.enabled, FALSE) AS mfa_enabled
                   FROM cairn_credentials c
                   JOIN cairn_accounts a USING (account_id)
                   LEFT JOIN cairn_account_mfa m USING (account_id)
                   WHERE c.email=%s""",
                (norm_email,),
            ).fetchone()
            stored_hash = row[1] if row else _DUMMY_PASSWORD_HASH
            if not _verify_password(password, stored_hash) or not row:
                raise AdmissionDenied("invalid_credentials")
            if row[2]:
                raise AdmissionDenied("account_unavailable")
            account = row[0]
            verified_at = row[3]
            mfa_enabled = bool(row[4])
            if require_verified and verified_at is None:
                raise AdmissionDenied("email_not_verified")
            if mfa_enabled:
                challenge_token = generate_opaque_token(32)
                c_hash = hash_token(challenge_token)
                db.execute(
                    "DELETE FROM cairn_auth_tokens WHERE expires_at < now() OR (account_id=%s AND purpose='mfa_challenge' AND consumed_at IS NULL)",
                    (account,),
                )
                db.execute(
                    """INSERT INTO cairn_auth_tokens(token_hash, account_id, email, purpose, expires_at)
                       VALUES (%s,%s,%s,'mfa_challenge',now() + interval '5 minutes')""",
                    (c_hash, account, norm_email),
                )
                return {
                    "mfa_required": True,
                    "challenge_token": challenge_token,
                    "account_id": account,
                    "email": norm_email,
                    "expires_in": 300,
                }
            token = secrets.token_urlsafe(32)
            t_hash = token_hash(token)
            session_id = "ses-" + secrets.token_hex(12)
            db.execute("DELETE FROM cairn_sessions WHERE expires_at < now()")
            db.execute(
                """INSERT INTO cairn_sessions(token_hash,session_id,account_id,expires_at,last_active_at)
                   VALUES (%s,%s,%s,now()+interval '8 hours',now())""",
                (t_hash, session_id, account),
            )
        return {
            "mfa_required": False,
            "token": token,
            "account_id": account,
            "email": norm_email,
            "email_verified": verified_at is not None,
        }

    def create_auth_token(
        self,
        account_id: str,
        email: str,
        purpose: str,
        *,
        ttl_seconds: int,
        invalidate_existing: bool = True,
        metadata: dict | None = None,
    ) -> str:
        raw = generate_opaque_token(32)
        t_hash = hash_token(raw)
        with self.connect() as db:
            db.execute("DELETE FROM cairn_auth_tokens WHERE expires_at < now()")
            if invalidate_existing:
                db.execute(
                    """UPDATE cairn_auth_tokens
                       SET consumed_at=now()
                       WHERE account_id=%s AND purpose=%s AND consumed_at IS NULL""",
                    (account_id, purpose),
                )
            db.execute(
                """INSERT INTO cairn_auth_tokens(token_hash, account_id, email, purpose, metadata, expires_at)
                   VALUES (%s,%s,%s,%s,%s::jsonb,now() + (%s * interval '1 second'))""",
                (t_hash, account_id, normalize_email(email), purpose, json.dumps(metadata or {}), int(ttl_seconds)),
            )
        return raw

    def find_credential_by_email(self, email: str):
        norm_email = normalize_email(email)
        with self.connect() as db:
            row = db.execute(
                """SELECT c.account_id, c.email, c.email_verified_at, a.suspended
                   FROM cairn_credentials c
                   JOIN cairn_accounts a USING (account_id)
                   WHERE c.email=%s""",
                (norm_email,),
            ).fetchone()
            if not row:
                return None
            return {
                "account_id": row[0],
                "email": row[1],
                "email_verified": row[2] is not None,
                "suspended": bool(row[3]),
            }

    def verify_email_token(self, raw_token: str):
        if not raw_token or len(raw_token) > 256:
            raise AdmissionDenied("invalid_or_expired_token")
        t_hash = hash_token(raw_token.strip())
        with self.connect() as db:
            row = db.execute(
                """SELECT account_id, email
                   FROM cairn_auth_tokens
                   WHERE token_hash=%s
                     AND purpose='email_verify'
                     AND consumed_at IS NULL
                     AND expires_at > now()
                   FOR UPDATE""",
                (t_hash,),
            ).fetchone()
            if not row:
                raise AdmissionDenied("invalid_or_expired_token")
            account_id, email = row[0], row[1]
            db.execute(
                "UPDATE cairn_auth_tokens SET consumed_at=now() WHERE token_hash=%s",
                (t_hash,),
            )
            db.execute(
                """UPDATE cairn_credentials
                   SET email_verified_at=COALESCE(email_verified_at, now())
                   WHERE account_id=%s AND email=%s""",
                (account_id, email),
            )
        return {"account_id": account_id, "email": email, "email_verified": True}

    def reset_password_with_token(self, raw_token: str, new_password: str):
        if not raw_token or len(raw_token) > 256:
            raise AdmissionDenied("invalid_or_expired_token")
        t_hash = hash_token(raw_token.strip())
        pw_hash = _hash_password(new_password)
        with self.connect() as db:
            row = db.execute(
                """SELECT t.account_id, t.email, a.suspended
                   FROM cairn_auth_tokens t
                   JOIN cairn_accounts a USING (account_id)
                   WHERE t.token_hash=%s
                     AND t.purpose='password_reset'
                     AND t.consumed_at IS NULL
                     AND t.expires_at > now()
                   FOR UPDATE OF t""",
                (t_hash,),
            ).fetchone()
            if not row:
                raise AdmissionDenied("invalid_or_expired_token")
            account_id, email, suspended = row[0], row[1], bool(row[2])
            if suspended:
                raise AdmissionDenied("account_unavailable")
            updated = db.execute(
                """UPDATE cairn_credentials
                   SET password_hash=%s, password_updated_at=now()
                   WHERE account_id=%s AND email=%s""",
                (pw_hash, account_id, email),
            ).rowcount
            if updated == 0:
                raise AdmissionDenied("invalid_or_expired_token")
            db.execute(
                """UPDATE cairn_auth_tokens
                   SET consumed_at=now()
                   WHERE account_id=%s
                     AND purpose IN ('password_reset', 'mfa_challenge')
                     AND consumed_at IS NULL""",
                (account_id,),
            )
            revoked = db.execute(
                "UPDATE cairn_sessions SET revoked_at=now() WHERE account_id=%s AND revoked_at IS NULL",
                (account_id,),
            ).rowcount
        return {"account_id": account_id, "email": email, "sessions_revoked": int(revoked)}

    def change_password(
        self,
        account_id: str,
        *,
        current_password: str = "",
        new_password: str,
        email: str = "",
        display_name: str = "",
        revoke_other_sessions: bool = False,
        current_session_token: str = "",
    ):
        pw_hash = _hash_password(new_password)
        with self.connect() as db:
            db.execute("SELECT pg_advisory_xact_lock(43821791)")
            cred = db.execute(
                "SELECT email, password_hash FROM cairn_credentials WHERE account_id=%s ORDER BY created_at ASC LIMIT 1 FOR UPDATE",
                (account_id,),
            ).fetchone()
            if cred:
                cred_email, stored_hash = cred[0], cred[1]
                if not current_password or not _verify_password(current_password, stored_hash):
                    raise AdmissionDenied("invalid_current_password")
                db.execute(
                    "UPDATE cairn_credentials SET password_hash=%s, password_updated_at=now() WHERE account_id=%s AND email=%s",
                    (pw_hash, account_id, cred_email),
                )
                final_email = cred_email
                created_new_credential = False
            else:
                norm_email = normalize_email(email)
                if not norm_email:
                    raise AdmissionDenied("email_required")
                owner = db.execute(
                    "SELECT account_id FROM cairn_credentials WHERE email=%s",
                    (norm_email,),
                ).fetchone()
                if owner and owner[0] != account_id:
                    raise AdmissionDenied("email_registered")
                db.execute(
                    """INSERT INTO cairn_credentials(email, display_name, password_hash, account_id, password_updated_at)
                       VALUES (%s,%s,%s,%s,now())""",
                    (norm_email, display_name.strip()[:80], pw_hash, account_id),
                )
                final_email = norm_email
                created_new_credential = True

            revoked = 0
            if revoke_other_sessions and current_session_token:
                revoked = db.execute(
                    """UPDATE cairn_sessions
                       SET revoked_at=now()
                       WHERE account_id=%s AND token_hash<>%s AND revoked_at IS NULL""",
                    (account_id, token_hash(current_session_token)),
                ).rowcount
        return {
            "email": final_email,
            "has_password": True,
            "created_credential": created_new_credential,
            "revoked_other_sessions": int(revoked),
        }

    def begin_mfa_enrollment(self, account_id: str, *, account_label: str, mfa_key: bytes):
        secret = generate_totp_secret()
        secret_enc = encrypt_secret(secret, mfa_key)
        with self.connect() as db:
            existing = db.execute(
                "SELECT enabled FROM cairn_account_mfa WHERE account_id=%s FOR UPDATE",
                (account_id,),
            ).fetchone()
            if existing and existing[0]:
                raise AdmissionDenied("mfa_already_enabled")
            db.execute(
                """INSERT INTO cairn_account_mfa(account_id, totp_secret_enc, enabled, enrolled_at, last_used_step, updated_at)
                   VALUES (%s,%s,FALSE,NULL,NULL,now())
                   ON CONFLICT (account_id) DO UPDATE
                   SET totp_secret_enc=EXCLUDED.totp_secret_enc,
                       enabled=FALSE,
                       enrolled_at=NULL,
                       last_used_step=NULL,
                       updated_at=now()""",
                (account_id, secret_enc),
            )
        return {
            "secret": secret,
            "otpauth_uri": build_otpauth_uri(secret, account_label or account_id),
            "digits": 6,
            "period": 30,
        }

    def confirm_mfa_enrollment(self, account_id: str, code: str, *, mfa_key: bytes):
        with self.connect() as db:
            row = db.execute(
                "SELECT totp_secret_enc, enabled, last_used_step FROM cairn_account_mfa WHERE account_id=%s FOR UPDATE",
                (account_id,),
            ).fetchone()
            if not row:
                raise AdmissionDenied("mfa_not_started")
            if row[1]:
                raise AdmissionDenied("mfa_already_enabled")
            secret = decrypt_secret(row[0], mfa_key)
            matched_step = verify_totp_code(secret, code, last_used_step=row[2])
            if matched_step is None:
                raise AdmissionDenied("invalid_mfa_code")
            plaintext_codes, hashed_rows = generate_recovery_codes(account_id)
            db.execute(
                """UPDATE cairn_account_mfa
                   SET enabled=TRUE, enrolled_at=now(), last_used_step=%s, updated_at=now()
                   WHERE account_id=%s""",
                (matched_step, account_id),
            )
            db.execute("DELETE FROM cairn_mfa_recovery_codes WHERE account_id=%s", (account_id,))
            for code_id, code_hash in hashed_rows:
                db.execute(
                    "INSERT INTO cairn_mfa_recovery_codes(code_id, account_id, code_hash) VALUES (%s,%s,%s)",
                    (code_id, account_id, code_hash),
                )
        return {
            "mfa_enabled": True,
            "recovery_codes": plaintext_codes,
            "recovery_codes_remaining": len(plaintext_codes),
        }

    def _verify_active_mfa_code_in_tx(self, db, account_id: str, code: str, *, mfa_key: bytes) -> tuple[bool, bool]:
        """Verify either an active TOTP code (with replay guard) or an unused recovery code.
        Returns (valid, used_recovery_code).
        """
        mfa_row = db.execute(
            "SELECT totp_secret_enc, enabled, last_used_step FROM cairn_account_mfa WHERE account_id=%s FOR UPDATE",
            (account_id,),
        ).fetchone()
        if not mfa_row or not mfa_row[1]:
            return False, False
        secret = decrypt_secret(mfa_row[0], mfa_key)
        matched_step = verify_totp_code(secret, code, last_used_step=mfa_row[2])
        if matched_step is not None:
            db.execute(
                "UPDATE cairn_account_mfa SET last_used_step=%s, updated_at=now() WHERE account_id=%s",
                (matched_step, account_id),
            )
            return True, False
        candidate_hash = hash_recovery_code(code, account_id=account_id)
        rec = db.execute(
            """SELECT code_id FROM cairn_mfa_recovery_codes
               WHERE account_id=%s AND code_hash=%s AND used_at IS NULL
               LIMIT 1 FOR UPDATE""",
            (account_id, candidate_hash),
        ).fetchone()
        if rec:
            db.execute(
                "UPDATE cairn_mfa_recovery_codes SET used_at=now() WHERE code_id=%s",
                (rec[0],),
            )
            return True, True
        return False, False

    def verify_mfa_challenge(self, challenge_token: str, code: str, *, mfa_key: bytes):
        if not challenge_token or len(challenge_token) > 256:
            raise AdmissionDenied("invalid_or_expired_token")
        c_hash = hash_token(challenge_token.strip())
        with self.connect() as db:
            row = db.execute(
                """SELECT t.account_id, t.email, t.attempts, a.suspended
                   FROM cairn_auth_tokens t
                   JOIN cairn_accounts a USING (account_id)
                   WHERE t.token_hash=%s
                     AND t.purpose='mfa_challenge'
                     AND t.consumed_at IS NULL
                     AND t.expires_at > now()
                   FOR UPDATE OF t""",
                (c_hash,),
            ).fetchone()
            if not row:
                raise AdmissionDenied("invalid_or_expired_token")
            account_id, email, attempts, suspended = row[0], row[1], int(row[2]), bool(row[3])
            if suspended:
                raise AdmissionDenied("account_unavailable")
            if attempts >= 5:
                db.execute("UPDATE cairn_auth_tokens SET consumed_at=now() WHERE token_hash=%s", (c_hash,))
                raise AdmissionDenied("mfa_challenge_locked")
            valid, used_recovery = self._verify_active_mfa_code_in_tx(db, account_id, code, mfa_key=mfa_key)
            if not valid:
                next_attempts = attempts + 1
                db.execute(
                    """UPDATE cairn_auth_tokens
                       SET attempts=%s,
                           consumed_at=CASE WHEN %s >= 5 THEN now() ELSE consumed_at END
                       WHERE token_hash=%s""",
                    (next_attempts, next_attempts, c_hash),
                )
                db.commit()
                if next_attempts >= 5:
                    raise AdmissionDenied("mfa_challenge_locked")
                raise AdmissionDenied("invalid_mfa_code")
            db.execute("UPDATE cairn_auth_tokens SET consumed_at=now() WHERE token_hash=%s", (c_hash,))
            token = secrets.token_urlsafe(32)
            t_hash = token_hash(token)
            session_id = "ses-" + secrets.token_hex(12)
            db.execute("DELETE FROM cairn_sessions WHERE expires_at < now()")
            db.execute(
                """INSERT INTO cairn_sessions(token_hash,session_id,account_id,expires_at,last_active_at)
                   VALUES (%s,%s,%s,now()+interval '8 hours',now())""",
                (t_hash, session_id, account_id),
            )
            remaining = db.execute(
                "SELECT count(*) FROM cairn_mfa_recovery_codes WHERE account_id=%s AND used_at IS NULL",
                (account_id,),
            ).fetchone()[0]
        return {
            "token": token,
            "account_id": account_id,
            "email": email,
            "used_recovery_code": used_recovery,
            "recovery_codes_remaining": int(remaining),
        }

    def _require_mfa_reconfirmation_in_tx(self, db, account_id: str, *, password: str = "", code: str = "", mfa_key: bytes):
        if code:
            valid, _ = self._verify_active_mfa_code_in_tx(db, account_id, code, mfa_key=mfa_key)
            if valid:
                return
            raise AdmissionDenied("invalid_mfa_code")
        if password:
            cred = db.execute(
                "SELECT password_hash FROM cairn_credentials WHERE account_id=%s ORDER BY created_at ASC LIMIT 1",
                (account_id,),
            ).fetchone()
            if cred and _verify_password(password, cred[0]):
                return
            raise AdmissionDenied("invalid_current_password")
        raise AdmissionDenied("mfa_confirmation_required")

    def disable_mfa(self, account_id: str, *, password: str = "", code: str = "", mfa_key: bytes):
        with self.connect() as db:
            mfa_row = db.execute(
                "SELECT enabled FROM cairn_account_mfa WHERE account_id=%s FOR UPDATE",
                (account_id,),
            ).fetchone()
            if not mfa_row or not mfa_row[0]:
                raise AdmissionDenied("mfa_not_enabled")
            self._require_mfa_reconfirmation_in_tx(db, account_id, password=password, code=code, mfa_key=mfa_key)
            db.execute("DELETE FROM cairn_mfa_recovery_codes WHERE account_id=%s", (account_id,))
            db.execute("DELETE FROM cairn_account_mfa WHERE account_id=%s", (account_id,))
            db.execute(
                "UPDATE cairn_auth_tokens SET consumed_at=now() WHERE account_id=%s AND purpose='mfa_challenge' AND consumed_at IS NULL",
                (account_id,),
            )
        return {"mfa_enabled": False, "recovery_codes_remaining": 0}

    def regenerate_mfa_recovery_codes(self, account_id: str, *, password: str = "", code: str = "", mfa_key: bytes):
        with self.connect() as db:
            mfa_row = db.execute(
                "SELECT enabled FROM cairn_account_mfa WHERE account_id=%s FOR UPDATE",
                (account_id,),
            ).fetchone()
            if not mfa_row or not mfa_row[0]:
                raise AdmissionDenied("mfa_not_enabled")
            self._require_mfa_reconfirmation_in_tx(db, account_id, password=password, code=code, mfa_key=mfa_key)
            plaintext_codes, hashed_rows = generate_recovery_codes(account_id)
            db.execute("DELETE FROM cairn_mfa_recovery_codes WHERE account_id=%s", (account_id,))
            for code_id, code_hash in hashed_rows:
                db.execute(
                    "INSERT INTO cairn_mfa_recovery_codes(code_id, account_id, code_hash) VALUES (%s,%s,%s)",
                    (code_id, account_id, code_hash),
                )
        return {
            "recovery_codes": plaintext_codes,
            "recovery_codes_remaining": len(plaintext_codes),
        }

    def link_identity(self, account, provider, subject):
        with self.connect() as db:
            db.execute("SELECT pg_advisory_xact_lock(43821791)")
            db.execute(
                "INSERT INTO cairn_identities(provider,subject,account_id) VALUES (%s,%s,%s) ON CONFLICT DO NOTHING",
                (provider, subject, account),
            )
            owner = db.execute(
                "SELECT account_id FROM cairn_identities WHERE provider=%s AND subject=%s",
                (provider, subject),
            ).fetchone()
            if owner[0] != account:
                raise AdmissionDenied("identity_already_linked")

    def identity(self, token):
        if not token or len(token) > 128:
            return None
        with self.connect() as db:
            row = record(
                db.execute(
                    """UPDATE cairn_sessions s
                       SET last_active_at=now()
                       FROM cairn_accounts a
                       WHERE s.account_id=a.account_id
                         AND s.token_hash=%s
                         AND s.expires_at>now()
                         AND s.revoked_at IS NULL
                         AND NOT a.suspended
                       RETURNING a.account_id, a.run_limit, s.session_id, s.created_at AS session_created_at""",
                    (token_hash(token),),
                )
            )
            if row:
                oauth_ids = [
                    f"{p}:{s}"
                    for p, s in db.execute(
                        "SELECT provider,subject FROM cairn_identities WHERE account_id=%s",
                        (row["account_id"],),
                    ).fetchall()
                ]
                cred_rows = db.execute(
                    "SELECT email, display_name, email_verified_at FROM cairn_credentials WHERE account_id=%s ORDER BY created_at ASC",
                    (row["account_id"],),
                ).fetchall()
                email_ids = [f"email:{em}" for em, _, _ in cred_rows]
                row["identities"] = email_ids + oauth_ids
                row["email"] = cred_rows[0][0] if cred_rows else ""
                row["has_password"] = bool(cred_rows)
                row["email_verified"] = bool(cred_rows and cred_rows[0][2] is not None)
                if cred_rows and cred_rows[0][1]:
                    row["display_name"] = cred_rows[0][1]
                mfa_row = db.execute(
                    "SELECT enabled FROM cairn_account_mfa WHERE account_id=%s",
                    (row["account_id"],),
                ).fetchone()
                row["mfa_enabled"] = bool(mfa_row and mfa_row[0])
                row["recovery_codes_remaining"] = int(
                    db.execute(
                        "SELECT count(*) FROM cairn_mfa_recovery_codes WHERE account_id=%s AND used_at IS NULL",
                        (row["account_id"],),
                    ).fetchone()[0]
                )
            return row

    def logout(self, token):
        if not token:
            return
        with self.connect() as db:
            db.execute(
                "UPDATE cairn_sessions SET revoked_at=now() WHERE token_hash=%s AND revoked_at IS NULL",
                (token_hash(token),),
            )

    def list_sessions(self, account, *, current_token=None):
        current_hash = token_hash(current_token) if current_token else None
        with self.connect() as db:
            rows = db.execute(
                """SELECT COALESCE(session_id, substr(token_hash, 1, 16)) AS session_id,
                          created_at, last_active_at, expires_at, revoked_at,
                          token_hash = %s AS current
                   FROM cairn_sessions
                   WHERE account_id=%s AND expires_at>now() AND revoked_at IS NULL
                   ORDER BY created_at DESC""",
                (current_hash, account),
            )
            return [dict(zip([c.name for c in rows.description], r)) for r in rows.fetchall()]

    def revoke_session(self, account, session_id):
        with self.connect() as db:
            cur = db.execute(
                """UPDATE cairn_sessions
                   SET revoked_at=now()
                   WHERE account_id=%s AND COALESCE(session_id, substr(token_hash, 1, 16))=%s AND revoked_at IS NULL""",
                (account, session_id),
            )
            return cur.rowcount == 1

    def revoke_other_sessions(self, account, current_token):
        current_hash = token_hash(current_token) if current_token else ""
        with self.connect() as db:
            cur = db.execute(
                """UPDATE cairn_sessions
                   SET revoked_at=now()
                   WHERE account_id=%s AND token_hash<>%s AND revoked_at IS NULL""",
                (account, current_hash),
            )
            return cur.rowcount

    def allowance(self, account):
        with self.connect() as db:
            total, used = db.execute(
                "SELECT count(*),count(*) FILTER (WHERE account_id=%s) FROM cairn_reservations WHERE state <> 'released'",
                (account,),
            ).fetchone()
            limit, paused = db.execute("SELECT run_limit,paused FROM cairn_trial WHERE singleton").fetchone()
            if account == "acct-local":
                return dict(
                    limit=None,
                    used=used,
                    remaining=None,
                    trial_remaining=None,
                    paused=False,
                    request_pending=False,
                    unlimited=True,
                )
            personal = db.execute(
                "SELECT run_limit FROM cairn_accounts WHERE account_id=%s", (account,)
            ).fetchone()[0]
            pending = db.execute(
                "SELECT 1 FROM cairn_allowance_requests WHERE account_id=%s", (account,)
            ).fetchone()
            return dict(
                limit=personal,
                used=used,
                remaining=max(0, personal - used),
                trial_remaining=max(0, limit - total),
                paused=paused,
                request_pending=bool(pending),
                unlimited=False,
            )

    def submit(
        self,
        account,
        key,
        digest,
        report,
        manifest,
        source,
        *,
        job_kind="legacy_verification",
        workflow="verification",
        request_id=None,
        archive_sha256=None,
        source_digest=None,
        source_digest_version=None,
        source_revision=None,
        project_id=None,
        initial_event="Accepted and queued.",
    ):
        if job_kind not in VALID_JOB_KINDS:
            raise ValueError(f"Invalid job kind: {job_kind!r}")
        if workflow not in ("verification", "audit"):
            raise ValueError(f"Invalid workflow: {workflow!r}")
        with self.connect() as db:
            job_id, created = reserve(
                db.cursor(), account_id=account, idempotency_key=key, request_digest=digest
            )
            if created:
                db.execute(
                    """INSERT INTO cairn_web_jobs(
                           investigation_id, account_id, report, manifest, source_path,
                           job_kind, workflow, request_id, archive_sha256, source_digest, source_digest_version,
                           project_id
                       ) VALUES (%s,%s,%s,%s::jsonb,%s,%s,%s,%s,%s,%s,%s,%s)""",
                    (
                        job_id,
                        account,
                        report,
                        json.dumps(manifest),
                        source,
                        job_kind,
                        workflow,
                        request_id,
                        archive_sha256,
                        source_digest,
                        source_digest_version,
                        project_id,
                    ),
                )
                if source_revision:
                    rev_id = source_revision.get("source_revision_id") or ("srev-" + secrets.token_hex(12))
                    db.execute(
                        """INSERT INTO cairn_source_revisions(
                               source_revision_id, investigation_id, account_id, source_kind,
                               project_key, project_id, repository_id, display_name, submitted_ref, resolved_sha,
                               content_digest, digest_version, archive_sha256, adapter_version
                           ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                        (
                            rev_id,
                            job_id,
                            account,
                            source_revision["source_kind"],
                            source_revision["project_key"],
                            project_id or source_revision.get("project_id"),
                            source_revision.get("repository_id"),
                            source_revision["display_name"],
                            source_revision.get("submitted_ref"),
                            source_revision.get("resolved_sha"),
                            source_revision.get("content_digest"),
                            source_revision.get("digest_version"),
                            source_revision.get("archive_sha256"),
                            source_revision.get("adapter_version", "1"),
                        ),
                    )
                if project_id:
                    db.execute(
                        "UPDATE cairn_projects SET updated_at=now() WHERE project_id=%s AND owner_account_id=%s",
                        (project_id, account),
                    )
                event_msg = (
                    "Accepted and queued for an isolated Celesto investigation."
                    if job_kind == "legacy_verification"
                    else initial_event
                )
                db.execute(
                    "INSERT INTO cairn_job_events(investigation_id,message) VALUES (%s,%s)",
                    (job_id, event_msg),
                )
            return job_id, created

    def save_review(self, account, key, digest, result):
        norm = normalize_result(result)
        with self.connect() as db:
            job, created = reserve(
                db.cursor(), account_id=account, idempotency_key=key, request_digest=digest
            )
            if created:
                manifest = {k: result[k] for k in ("repository", "commit", "kind") if k in result}
                job_kind = "claim_review" if norm["kind"] == "claim_review" else "revision_review"
                db.execute(
                    """INSERT INTO cairn_web_jobs(
                           investigation_id,account_id,report,manifest,source_path,status,result,
                           job_kind,workflow,result_kind,result_schema_version
                       ) VALUES (%s,%s,%s,%s::jsonb,'','completed',%s::jsonb,%s,'verification',%s,%s)""",
                    (
                        job,
                        account,
                        result.get("claim") if isinstance(result.get("claim"), str) else str(result.get("summary") or "Verification report"),
                        json.dumps(manifest),
                        json.dumps(result),
                        job_kind,
                        norm["kind"],
                        norm["schema_version"],
                    ),
                )
                transition(db.cursor(), job, "start")
                transition(db.cursor(), job, "finish")
            return job, created

    def history(self, account, query="", status="", cursor="", workflow=""):
        with self.connect() as db:
            rows = db.execute(
                """SELECT investigation_id,status,job_kind,workflow,
                          COALESCE(result->>'verdict', result->'coverage'->>'outcome') AS verdict,
                          created_at,updated_at,
                          manifest->>'repository' AS repository,
                          COALESCE(manifest->>'commit', manifest->>'resolved_sha') AS commit,
                          manifest->>'runtime' AS runtime,manifest->>'subject_type' AS subject_type,
                          source_digest, left(split_part(report,E'\n',1),120) AS title
                   FROM cairn_web_jobs
                   WHERE account_id=%s AND NOT deleted AND expires_at>now()
                     AND (%s='' OR report ILIKE %s OR investigation_id ILIKE %s OR COALESCE(manifest->>'repository','') ILIKE %s)
                     AND (%s='' OR status=%s)
                     AND (%s='' OR workflow=%s)
                     AND (%s='' OR (created_at,investigation_id) < (SELECT created_at,investigation_id FROM cairn_web_jobs WHERE investigation_id=%s AND account_id=%s))
                   ORDER BY created_at DESC,investigation_id DESC LIMIT 26""",
                (
                    account,
                    query,
                    "%" + query + "%",
                    "%" + query + "%",
                    "%" + query + "%",
                    status,
                    status,
                    workflow,
                    workflow,
                    cursor,
                    cursor,
                    account,
                ),
            )
            items = [dict(zip([c.name for c in rows.description], row)) for row in rows.fetchall()]
            return dict(items=items[:25], next_cursor=items[24]["investigation_id"] if len(items) > 25 else None)

    def get(self, account, job_id):
        with self.connect() as db:
            job = record(
                db.execute(
                    """SELECT investigation_id,status,job_kind,workflow,stage_name,request_id,
                              report,manifest,result,result_kind,result_schema_version,error,
                              source_digest,source_digest_version,archive_sha256,project_id,
                              created_at,updated_at,cancel_requested,expires_at,
                              share_hash IS NOT NULL AS shared
                       FROM cairn_web_jobs
                       WHERE account_id=%s AND investigation_id=%s AND NOT deleted AND expires_at>now()""",
                    (account, job_id),
                )
            )
            if job:
                rows = db.execute(
                    "SELECT message,stage,created_at FROM cairn_job_events WHERE investigation_id=%s ORDER BY event_id LIMIT 500",
                    (job_id,),
                )
                job["events"] = [dict(message=m, stage=s, created_at=t) for m, s, t in rows.fetchall()]
                if job.get("status") == "completed" and isinstance(job.get("result"), dict):
                    job["share_preview"] = redact_structure(copy.deepcopy(job["result"]))
                    job["share_policy_version"] = 1
            return job

    def conversation(self, account, job_id):
        with self.connect() as db:
            owned = db.execute(
                """SELECT result FROM cairn_web_jobs WHERE account_id=%s AND investigation_id=%s
                   AND NOT deleted AND expires_at>now() FOR SHARE""",
                (account, job_id),
            ).fetchone()
            if not owned:
                raise AdmissionDenied("not_found")
            if not owned[0]:
                raise AdmissionDenied("report_not_ready")
            rows = db.execute(
                """SELECT position, request_id::text, question, answer FROM cairn_report_turns
                   WHERE investigation_id=%s ORDER BY position""",
                (job_id,),
            )
            turns = [dict(zip(("position", "request_id", "question", "answer"), row)) for row in rows]
            return owned[0], turns

    def append_turn(self, account, job_id, position, request_id, question, answer, *, scope_key=None):
        with self.connect() as db:
            owned = db.execute(
                """SELECT 1 FROM cairn_web_jobs WHERE account_id=%s AND investigation_id=%s
                   AND status IN ('failed','completed') AND result IS NOT NULL AND NOT deleted AND expires_at>now() FOR UPDATE""",
                (account, job_id),
            ).fetchone()
            if not owned:
                raise AdmissionDenied("not_found")
            existing = db.execute(
                """SELECT question,answer FROM cairn_report_turns
                   WHERE investigation_id=%s AND request_id=%s""",
                (job_id, request_id),
            ).fetchone()
            if existing:
                if existing[0] != question or existing[1].get("mode") != answer.get("mode"):
                    raise AdmissionDenied("idempotency_conflict")
                if scope_key and existing[1].get("_scope_key") and existing[1].get("_scope_key") != scope_key:
                    raise AdmissionDenied("idempotency_conflict")
                return existing[1]
            count = db.execute(
                "SELECT count(*) FROM cairn_report_turns WHERE investigation_id=%s", (job_id,)
            ).fetchone()[0]
            if count >= 100 or count != position - 1:
                raise AdmissionDenied("conversation_changed_or_full")
            persisted = dict(answer)
            if scope_key:
                persisted["_scope_key"] = scope_key
            db.execute(
                """INSERT INTO cairn_report_turns(investigation_id,position,request_id,question,answer)
                   VALUES (%s,%s,%s,%s,%s::jsonb)""",
                (job_id, position, request_id, question, json.dumps(persisted)),
            )
            return persisted

    def action(self, account, job_id, action):
        with self.connect() as db:
            job = record(
                db.execute(
                    "SELECT * FROM cairn_web_jobs WHERE account_id=%s AND investigation_id=%s AND NOT deleted AND expires_at>now() FOR UPDATE",
                    (account, job_id),
                )
            )
            if not job:
                raise AdmissionDenied("not_found")
            if action == "cancel":
                if job["status"] in ("queued", "running"):
                    db.execute(
                        "UPDATE cairn_web_jobs SET status='cancelled',cancel_requested=TRUE,lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE investigation_id=%s",
                        (job_id,),
                    )
                    if not transition(db.cursor(), job_id, "finish"):
                        transition(db.cursor(), job_id, "release_before_execution")
                    db.execute(
                        "INSERT INTO cairn_job_events(investigation_id,message) VALUES (%s,%s)",
                        (job_id, "Investigation cancelled by operator."),
                    )
                else:
                    raise AdmissionDenied("already_finished")
            elif action == "delete":
                if job["status"] in ("queued", "running"):
                    raise AdmissionDenied("cancel_first")
                db.execute(
                    "UPDATE cairn_web_jobs SET deleted=TRUE,share_hash=NULL,report='',manifest='{}',result=NULL,error=NULL WHERE investigation_id=%s",
                    (job_id,),
                )
                db.execute("UPDATE cairn_shares SET revoked_at=now() WHERE investigation_id=%s AND revoked_at IS NULL", (job_id,))
                db.execute("DELETE FROM cairn_job_events WHERE investigation_id=%s", (job_id,))
                db.execute("DELETE FROM cairn_report_turns WHERE investigation_id=%s", (job_id,))
            elif action == "share":
                if job["status"] != "completed" or not job["result"]:
                    raise AdmissionDenied("report_not_ready")
                token = secrets.token_urlsafe(32)
                t_hash = token_hash(token)
                projection = redact_structure(copy.deepcopy(job["result"]))
                share_id = "shr-" + secrets.token_hex(12)
                db.execute(
                    "UPDATE cairn_shares SET revoked_at=now() WHERE investigation_id=%s AND revoked_at IS NULL",
                    (job_id,),
                )
                db.execute(
                    """INSERT INTO cairn_shares(share_id, token_hash, investigation_id, account_id, policy_version, projection, expires_at)
                       VALUES (%s,%s,%s,%s,1,%s::jsonb,%s)""",
                    (share_id, t_hash, job_id, account, json.dumps(projection), job["expires_at"]),
                )
                db.execute(
                    "UPDATE cairn_web_jobs SET share_hash=%s WHERE investigation_id=%s",
                    (t_hash, job_id),
                )
                return dict(
                    token=token,
                    expires_at=job["expires_at"],
                    policy_version=1,
                    projection=projection,
                )
            elif action == "revoke":
                db.execute("UPDATE cairn_web_jobs SET share_hash=NULL WHERE investigation_id=%s", (job_id,))
                db.execute("UPDATE cairn_shares SET revoked_at=now() WHERE investigation_id=%s AND revoked_at IS NULL", (job_id,))
            else:
                raise AdmissionDenied("invalid_action")
            return dict(ok=True)

    def shared(self, token):
        if len(token) > 128:
            return None
        t_hash = token_hash(token)
        with self.connect() as db:
            share_row = db.execute(
                """SELECT s.projection FROM cairn_shares s
                   JOIN cairn_web_jobs j USING (investigation_id)
                   WHERE s.token_hash=%s AND s.revoked_at IS NULL AND s.expires_at>now()
                     AND NOT j.deleted AND j.expires_at>now()""",
                (t_hash,),
            ).fetchone()
            if share_row:
                return share_row[0]
            row = db.execute(
                """SELECT j.result FROM cairn_web_jobs j
                   WHERE j.share_hash=%s AND NOT j.deleted AND j.expires_at>now()""",
                (t_hash,),
            ).fetchone()
            return redact_structure(copy.deepcopy(row[0])) if row and row[0] else None

    def request_allowance(self, account):
        with self.connect() as db:
            db.execute("INSERT INTO cairn_allowance_requests(account_id) VALUES (%s) ON CONFLICT DO NOTHING", (account,))

    def admin(self):
        with self.connect() as db:
            accounts = db.execute(
                "SELECT a.account_id,a.suspended,a.run_limit,count(r.reservation_id) FILTER (WHERE r.state<>'released') AS used, EXISTS(SELECT 1 FROM cairn_allowance_requests q WHERE q.account_id=a.account_id) AS requested FROM cairn_accounts a LEFT JOIN cairn_reservations r USING(account_id) GROUP BY a.account_id ORDER BY a.created_at DESC LIMIT 200"
            )
            accounts = [dict(zip([c.name for c in accounts.description], r)) for r in accounts.fetchall()]
            trial = record(db.execute("SELECT run_limit,paused FROM cairn_trial"))
            jobs = db.execute(
                "SELECT investigation_id,status,job_kind,workflow,created_at,updated_at FROM cairn_web_jobs ORDER BY created_at DESC LIMIT 50"
            )
            jobs = [dict(zip([c.name for c in jobs.description], r)) for r in jobs.fetchall()]
            metrics = db.execute(
                """SELECT
                     count(*) FILTER (WHERE status='queued' AND NOT deleted AND expires_at>now()) AS queued_count,
                     count(*) FILTER (WHERE status='running' AND NOT deleted AND expires_at>now()) AS running_count,
                     count(*) FILTER (WHERE status='failed' AND NOT deleted AND updated_at > now() - interval '24 hours') AS failed_24h,
                     EXTRACT(EPOCH FROM (now() - min(created_at) FILTER (WHERE status='queued' AND NOT deleted AND expires_at>now()))) AS oldest_queued_age_s,
                     (SELECT count(*) FROM cairn_guest_cleanup) + (SELECT count(*) FROM cairn_deletion_receipts WHERE status='pending_purge') AS pending_cleanup_count
                   FROM cairn_web_jobs"""
            ).fetchone()
            hb_path = Path(os.getenv("CAIRN_SCANNER_OUTPUT_DIR", "/scan/output")) / ".scanner-heartbeat"
            scanner_hb_age = None
            if hb_path.is_file():
                try:
                    scanner_hb_age = max(0, int(time.time() - hb_path.stat().st_mtime))
                except OSError:
                    scanner_hb_age = None
            telemetry = {
                "queued_count": int(metrics[0] or 0),
                "running_count": int(metrics[1] or 0),
                "failed_24h": int(metrics[2] or 0),
                "oldest_queued_age_seconds": int(metrics[3]) if metrics[3] is not None else None,
                "pending_cleanup_count": int(metrics[4] or 0),
                "scanner_heartbeat_age_seconds": scanner_hb_age,
            }
            return dict(accounts=accounts, trial=trial, jobs=jobs, telemetry=telemetry)

    def admin_update(self, actor, body):
        with self.connect() as db:
            if body.get("action") == "trial" and type(body.get("paused")) is bool:
                db.execute("UPDATE cairn_trial SET paused=%s WHERE singleton", (body["paused"],))
            elif (
                body.get("action") == "account"
                and isinstance(body.get("account_id"), str)
                and type(body.get("run_limit")) is int
                and 0 <= body["run_limit"] <= 100
                and type(body.get("suspended")) is bool
            ):
                db.execute(
                    "UPDATE cairn_accounts SET run_limit=%s,suspended=%s WHERE account_id=%s",
                    (body["run_limit"], body["suspended"], body["account_id"]),
                )
                db.execute("DELETE FROM cairn_allowance_requests WHERE account_id=%s", (body["account_id"],))
            else:
                raise AdmissionDenied("invalid_admin_action")
            db.execute(
                "INSERT INTO cairn_admin_audit(actor,action,details) VALUES (%s,%s,%s::jsonb)",
                (actor, body["action"], json.dumps(body)),
            )

    def _fail_stalled_jobs(self, db, *, include_idle_timeout: bool = False):
        condition = "(lease_expires_at IS NOT NULL AND lease_expires_at <= now()) OR expires_at <= now()"
        if include_idle_timeout:
            condition = f"({condition}) OR updated_at < now()-interval '30 minutes'"
        stalled = db.execute(
            f"""UPDATE cairn_web_jobs SET status='failed',
                lease_token=NULL, lease_expires_at=NULL,
                error='Worker stopped reporting progress. Cloud cleanup requires confirmation.',updated_at=now()
                WHERE status='running' AND ({condition})
                RETURNING investigation_id"""
        )
        for (job_id,) in stalled.fetchall():
            if not transition(db.cursor(), job_id, "finish"):
                transition(db.cursor(), job_id, "release_before_execution")
            db.execute(
                "INSERT INTO cairn_job_events(investigation_id,message) VALUES (%s,%s)",
                (job_id, "Worker lease expired or stalled; job marked failed."),
            )

    def claim(
        self,
        *,
        worker_id=None,
        lease_seconds=120,
        allowed_kinds=("legacy_verification",),
        max_running_per_deployment=None,
        max_running_per_owner=None,
    ):
        kinds = [k for k in (allowed_kinds or ("legacy_verification",)) if k in VALID_JOB_KINDS]
        if not kinds:
            return None
        max_deploy = (
            max_running_per_deployment
            if max_running_per_deployment is not None
            else max(1, int(os.getenv("CAIRN_MAX_ACTIVE_JOBS", "2")))
        )
        max_owner = (
            max_running_per_owner
            if max_running_per_owner is not None
            else max(1, int(os.getenv("CAIRN_MAX_OWNER_ACTIVE_JOBS", "1")))
        )
        with self.connect() as db:
            db.execute("SELECT pg_advisory_xact_lock(43821792)")
            self._fail_stalled_jobs(db, include_idle_timeout=False)
            active_total = db.execute("SELECT count(*) FROM cairn_web_jobs WHERE status='running'").fetchone()[0]
            if active_total >= max_deploy:
                return None
            if db.execute("SELECT paused FROM cairn_trial").fetchone()[0]:
                return None
            job = record(
                db.execute(
                    """SELECT * FROM cairn_web_jobs j
                       WHERE j.status='queued'
                         AND NOT j.deleted
                         AND j.expires_at>now()
                         AND j.job_kind = ANY(%s)
                         AND (
                             SELECT count(*) FROM cairn_web_jobs r
                             WHERE r.status='running' AND r.account_id=j.account_id
                         ) < %s
                       ORDER BY j.created_at FOR UPDATE SKIP LOCKED LIMIT 1""",
                    (kinds, max_owner),
                )
            )
            if job:
                token = secrets.token_hex(16)
                owner = worker_id or f"worker-{os.getpid()}"
                updated = record(
                    db.execute(
                        """UPDATE cairn_web_jobs
                           SET status='running', worker_id=%s, lease_token=%s,
                               lease_expires_at=now()+make_interval(secs => %s), updated_at=now()
                           WHERE investigation_id=%s
                           RETURNING *""",
                        (owner, token, int(lease_seconds), job["investigation_id"]),
                    )
                )
                return updated
            return None

    def heartbeat(self, job_id, *, lease_token, lease_seconds=120):
        if not lease_token:
            return False
        with self.connect() as db:
            cur = db.execute(
                """UPDATE cairn_web_jobs
                   SET lease_expires_at=now()+make_interval(secs => %s), updated_at=now()
                   WHERE investigation_id=%s AND status='running'
                     AND NOT deleted AND NOT cancel_requested AND expires_at>now()
                     AND lease_token=%s""",
                (int(lease_seconds), job_id, lease_token),
            )
            return cur.rowcount == 1

    def event(self, job_id, message, *, execution=False, lease_token=None, stage=None):
        if stage is not None and stage not in VALID_STAGES:
            stage = None
        with self.connect() as db:
            if lease_token is not None:
                row = db.execute(
                    "SELECT cancel_requested FROM cairn_web_jobs WHERE investigation_id=%s AND status='running' AND NOT deleted AND expires_at>now() AND lease_token=%s FOR UPDATE",
                    (job_id, lease_token),
                ).fetchone()
            else:
                row = db.execute(
                    "SELECT cancel_requested FROM cairn_web_jobs WHERE investigation_id=%s AND status='running' AND NOT deleted AND expires_at>now() FOR UPDATE",
                    (job_id,),
                ).fetchone()
            if not row or row[0]:
                raise AdmissionDenied("cancelled")
            if execution:
                transition(db.cursor(), job_id, "start")
            db.execute(
                "INSERT INTO cairn_job_events(investigation_id,message,stage) VALUES (%s,%s,%s)",
                (job_id, message[:1000], stage),
            )
            db.execute(
                """UPDATE cairn_web_jobs
                   SET updated_at=now(),
                       stage_name=COALESCE(%s, stage_name),
                       lease_expires_at=GREATEST(COALESCE(lease_expires_at, now()), now()+interval '120 seconds')
                   WHERE investigation_id=%s""",
                (stage, job_id),
            )

    def finish(self, job_id, result=None, error=None, *, lease_token=None):
        result_kind = None
        result_version = None
        cleaned_result = result
        if result is not None:
            cleaned_result = redact_structure(result)
            try:
                norm = normalize_result(cleaned_result)
                result_kind = norm["kind"]
                result_version = norm["schema_version"]
            except UnsupportedReportSchemaError:
                result_kind = cleaned_result.get("kind") if isinstance(cleaned_result, dict) else None
                result_version = cleaned_result.get("schema_version") if isinstance(cleaned_result, dict) else None
        with self.connect() as db:
            if lease_token is not None:
                active = db.execute(
                    """SELECT 1 FROM cairn_web_jobs WHERE investigation_id=%s AND status='running'
                       AND NOT deleted AND NOT cancel_requested AND expires_at>now() AND lease_token=%s FOR UPDATE""",
                    (job_id, lease_token),
                ).fetchone()
            else:
                active = db.execute(
                    """SELECT 1 FROM cairn_web_jobs WHERE investigation_id=%s AND status='running'
                       AND NOT deleted AND NOT cancel_requested AND expires_at>now() FOR UPDATE""",
                    (job_id,),
                ).fetchone()
            if not active:
                return
            state = "failed" if error else "completed"
            db.execute(
                """UPDATE cairn_web_jobs
                   SET status=%s, result=%s::jsonb, error=%s,
                       result_kind=COALESCE(%s, result_kind),
                       result_schema_version=COALESCE(%s, result_schema_version),
                       lease_token=NULL, lease_expires_at=NULL, updated_at=now()
                   WHERE investigation_id=%s""",
                (
                    state,
                    json.dumps(cleaned_result) if cleaned_result is not None else None,
                    error,
                    result_kind,
                    result_version,
                    job_id,
                ),
            )
            if not transition(db.cursor(), job_id, "finish"):
                transition(db.cursor(), job_id, "release_before_execution")
            db.execute(
                "INSERT INTO cairn_job_events(investigation_id,message) VALUES (%s,%s)",
                (job_id, "Investigation " + state + "."),
            )

    def finish_audit(self, job_id, *, result, lease_token=None):
        """Persist an application_audit v1 result and populate relational finding rows."""
        cleaned = redact_structure(result)
        norm = normalize_result(cleaned)
        if norm["kind"] != "application_audit" or norm["schema_version"] != 1:
            raise UnsupportedReportSchemaError("Expected application_audit schema_version=1.")
        findings = list(cleaned.get("findings") or [])
        with self.connect() as db:
            if lease_token is not None:
                row = db.execute(
                    """SELECT account_id FROM cairn_web_jobs
                       WHERE investigation_id=%s AND status='running' AND job_kind='application_audit'
                         AND NOT deleted AND NOT cancel_requested AND expires_at>now()
                         AND lease_token=%s FOR UPDATE""",
                    (job_id, lease_token),
                ).fetchone()
            else:
                row = db.execute(
                    """SELECT account_id FROM cairn_web_jobs
                       WHERE investigation_id=%s AND status='running' AND job_kind='application_audit'
                         AND NOT deleted AND NOT cancel_requested AND expires_at>now() FOR UPDATE""",
                    (job_id,),
                ).fetchone()
            if not row:
                return
            account_id = row[0]
            db.execute(
                """UPDATE cairn_web_jobs
                   SET status='completed', result=%s::jsonb, error=NULL,
                       result_kind='application_audit', result_schema_version=1,
                       source_digest=%s, source_digest_version=%s,
                       lease_token=NULL, lease_expires_at=NULL, updated_at=now()
                   WHERE investigation_id=%s""",
                (
                    json.dumps(cleaned),
                    (cleaned.get("source") or {}).get("content_digest"),
                    (cleaned.get("source") or {}).get("digest_version"),
                    job_id,
                ),
            )
            for item in findings:
                db.execute(
                    """INSERT INTO cairn_findings(
                           investigation_id, finding_id, account_id, fingerprint, fingerprint_version,
                           rule_id, rule_version, severity, confidence, path, line_start, line_end,
                           title, observation, impact, remediation, limitations, evidence_ids
                       ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)
                       ON CONFLICT (investigation_id, finding_id) DO NOTHING""",
                    (
                        job_id,
                        item["id"],
                        account_id,
                        item["fingerprint"],
                        int(item.get("fingerprint_version") or 1),
                        item["rule_id"],
                        item["rule_version"],
                        item["severity"],
                        item["confidence"],
                        item["path"],
                        item.get("line_start"),
                        item.get("line_end"),
                        item["title"],
                        item["observation"],
                        item.get("impact") or "",
                        item["remediation"],
                        item.get("limitation") or item.get("limitations") or "",
                        json.dumps(item.get("evidence_ids") or []),
                    ),
                )
            if not transition(db.cursor(), job_id, "finish"):
                transition(db.cursor(), job_id, "release_before_execution")
            f_word = "finding" if len(findings) == 1 else "findings"
            db.execute(
                "INSERT INTO cairn_job_events(investigation_id,stage,message) VALUES (%s,'publishing',%s)",
                (job_id, f"Audit completed ({len(findings)} {f_word})."),
            )

    def get_advisory_cache(self, account_id, ecosystem, package_name, package_version):
        with self.connect() as db:
            row = record(
                db.execute(
                    """SELECT source_kind, retrieved_at, advisories
                       FROM cairn_advisory_cache
                       WHERE account_id=%s AND ecosystem=%s AND package_name=%s AND package_version=%s""",
                    (account_id, ecosystem, package_name, package_version),
                )
            )
            return row

    def upsert_advisory_cache(self, account_id, ecosystem, package_name, package_version, source_kind, advisories, retrieved_at=None):
        with self.connect() as db:
            db.execute(
                """INSERT INTO cairn_advisory_cache(account_id, ecosystem, package_name, package_version, source_kind, retrieved_at, advisories)
                   VALUES (%s,%s,%s,%s,%s,COALESCE(%s, now()),%s::jsonb)
                   ON CONFLICT (account_id, ecosystem, package_name, package_version)
                   DO UPDATE SET source_kind=EXCLUDED.source_kind, retrieved_at=EXCLUDED.retrieved_at, advisories=EXCLUDED.advisories""",
                (account_id, ecosystem, package_name, package_version, source_kind, retrieved_at, json.dumps(advisories)),
            )

    def get_findings(self, account, job_id):
        with self.connect() as db:
            rows = db.execute(
                """SELECT finding_id, fingerprint, fingerprint_version, rule_id, rule_version,
                          severity, confidence, path, line_start, line_end, title,
                          observation, impact, remediation, limitations, evidence_ids,
                          triage_state, triage_version, triage_reason, triage_actor, triage_updated_at
                   FROM cairn_findings
                   WHERE account_id=%s AND investigation_id=%s
                   ORDER BY finding_id""",
                (account, job_id),
            )
            return [dict(zip([c.name for c in rows.description], r)) for r in rows.fetchall()]

    def list_triage_events(self, account, job_id, finding_id=None):
        with self.connect() as db:
            if finding_id is None:
                rows = db.execute(
                    """SELECT event_id, finding_id, actor, prior_state, new_state, reason, triage_version, created_at
                       FROM cairn_triage_events
                       WHERE account_id=%s AND investigation_id=%s
                       ORDER BY event_id DESC LIMIT 50""",
                    (account, job_id),
                )
            else:
                rows = db.execute(
                    """SELECT event_id, finding_id, actor, prior_state, new_state, reason, triage_version, created_at
                       FROM cairn_triage_events
                       WHERE account_id=%s AND investigation_id=%s AND finding_id=%s
                       ORDER BY event_id DESC LIMIT 50""",
                    (account, job_id, finding_id),
                )
            return [dict(zip([c.name for c in rows.description], r)) for r in rows.fetchall()]

    def triage_finding(self, account, job_id, finding_id, *, new_state, expected_version, reason, actor):
        if new_state not in ("open", "acknowledged", "dismissed"):
            raise ValueError("Unsupported triage disposition.")
        if type(expected_version) is not int or expected_version < 1:
            raise ValueError("Expected triage version must be a positive integer.")
        cleaned_reason = (reason or "").strip()[:500] or None
        if new_state == "dismissed" and not cleaned_reason:
            raise ValueError("Enter a short reason before dismissing a finding.")
        with self.connect() as db:
            parent = db.execute(
                """SELECT status, job_kind FROM cairn_web_jobs
                   WHERE account_id=%s AND investigation_id=%s AND NOT deleted AND expires_at>now() FOR SHARE""",
                (account, job_id),
            ).fetchone()
            if not parent or parent[1] != "application_audit":
                raise AdmissionDenied("not_found")
            cur_row = record(
                db.execute(
                    """SELECT finding_id, fingerprint, fingerprint_version, rule_id, rule_version,
                              severity, confidence, path, line_start, line_end, title,
                              observation, impact, remediation, limitations, evidence_ids,
                              triage_state, triage_version, triage_reason, triage_actor, triage_updated_at
                       FROM cairn_findings
                       WHERE account_id=%s AND investigation_id=%s AND finding_id=%s FOR UPDATE""",
                    (account, job_id, finding_id),
                )
            )
            if not cur_row:
                raise AdmissionDenied("not_found")
            if cur_row["triage_version"] != expected_version:
                return False, cur_row
            prior_state = cur_row["triage_state"]
            next_version = expected_version + 1
            updated = record(
                db.execute(
                    """UPDATE cairn_findings
                       SET triage_state=%s, triage_version=%s, triage_reason=%s, triage_actor=%s, triage_updated_at=now()
                       WHERE account_id=%s AND investigation_id=%s AND finding_id=%s
                       RETURNING finding_id, fingerprint, fingerprint_version, rule_id, rule_version,
                                 severity, confidence, path, line_start, line_end, title,
                                 observation, impact, remediation, limitations, evidence_ids,
                                 triage_state, triage_version, triage_reason, triage_actor, triage_updated_at""",
                    (new_state, next_version, cleaned_reason, actor, account, job_id, finding_id),
                )
            )
            db.execute(
                """INSERT INTO cairn_triage_events(
                       investigation_id, finding_id, account_id, actor, prior_state, new_state, reason, triage_version
                   ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                (job_id, finding_id, account, actor, prior_state, new_state, cleaned_reason, next_version),
            )
            return True, updated

    def list_projects(self, account, *, include_archived=False):
        with self.connect() as db:
            rows = db.execute(
                """SELECT p.project_id, p.owner_account_id, p.organization_id, p.slug, p.project_key,
                          p.name, p.description, p.source_kind, p.repository_id, p.repository_full_name,
                          p.default_ref, p.settings, p.archived_at, p.created_at, p.updated_at,
                          count(j.investigation_id) FILTER (
                              WHERE j.job_kind='application_audit' AND NOT j.deleted AND j.expires_at>now()
                          ) AS audit_count,
                          max(j.created_at) FILTER (
                              WHERE j.job_kind='application_audit' AND NOT j.deleted AND j.expires_at>now()
                          ) AS last_audit_at,
                          latest.investigation_id AS latest_audit_id,
                          latest.status AS latest_audit_status,
                          latest.verdict AS latest_audit_outcome,
                          latest.findings_count AS latest_findings_count
                   FROM cairn_projects p
                   LEFT JOIN cairn_web_jobs j
                     ON j.account_id = p.owner_account_id
                    AND (j.project_id = p.project_id OR (j.project_id IS NULL AND COALESCE(j.result->'source'->>'project_key', j.manifest->>'project_key', '') = p.project_key))
                   LEFT JOIN LATERAL (
                       SELECT lj.investigation_id, lj.status,
                              COALESCE(lj.result->'coverage'->>'outcome', lj.result->>'verdict') AS verdict,
                              COALESCE(jsonb_array_length(lj.result->'findings'), 0) AS findings_count
                       FROM cairn_web_jobs lj
                       WHERE lj.account_id = p.owner_account_id
                         AND lj.job_kind = 'application_audit'
                         AND NOT lj.deleted AND lj.expires_at > now()
                         AND (lj.project_id = p.project_id OR (lj.project_id IS NULL AND COALESCE(lj.result->'source'->>'project_key', lj.manifest->>'project_key', '') = p.project_key))
                       ORDER BY lj.created_at DESC, lj.investigation_id DESC
                       LIMIT 1
                   ) latest ON TRUE
                   WHERE p.owner_account_id = %s
                     AND (%s OR p.archived_at IS NULL)
                   GROUP BY p.project_id, latest.investigation_id, latest.status, latest.verdict, latest.findings_count
                   ORDER BY COALESCE(max(j.created_at), p.updated_at) DESC, p.created_at DESC
                   LIMIT 100""",
                (account, bool(include_archived)),
            )
            return [dict(zip([c.name for c in rows.description], r)) for r in rows.fetchall()]

    def create_project(
        self,
        account,
        *,
        name,
        description="",
        source_kind="archive",
        repository_full_name=None,
        repository_id=None,
        default_ref=None,
        project_key=None,
        settings=None,
    ):
        clean_name = str(name or "").strip()[:120]
        if not clean_name:
            raise ValueError("Project name is required.")
        clean_desc = str(description or "").strip()[:500]
        clean_source = source_kind if source_kind in VALID_PROJECT_SOURCES else "archive"
        clean_repo = str(repository_full_name or "").strip()[:200] or None
        clean_ref = str(default_ref or "").strip()[:200] or None
        clean_settings = settings if isinstance(settings, dict) else {}
        project_id = "prj-" + secrets.token_hex(12)
        resolved_key = str(project_key or "").strip()[:200]
        if not resolved_key:
            if repository_id:
                resolved_key = f"gh:{repository_id}"
            elif clean_repo:
                resolved_key = f"gh_name:{clean_repo}"
            else:
                slug_base = re.sub(r"[^A-Za-z0-9._-]+", "-", clean_name).strip("-")[:80] or project_id
                resolved_key = f"arc:{slug_base}"
        slug = _project_slug(clean_name, f"{account}:{resolved_key}:{project_id}")
        with self.connect() as db:
            existing = record(
                db.execute(
                    """SELECT project_id, owner_account_id, organization_id, slug, project_key,
                              name, description, source_kind, repository_id, repository_full_name,
                              default_ref, settings, archived_at, created_at, updated_at
                       FROM cairn_projects
                       WHERE owner_account_id=%s AND project_key=%s""",
                    (account, resolved_key),
                )
            )
            if existing:
                return existing, False
            row = record(
                db.execute(
                    """INSERT INTO cairn_projects(
                           project_id, owner_account_id, slug, project_key, name, description,
                           source_kind, repository_id, repository_full_name, default_ref, settings
                       ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)
                       RETURNING project_id, owner_account_id, organization_id, slug, project_key,
                                 name, description, source_kind, repository_id, repository_full_name,
                                 default_ref, settings, archived_at, created_at, updated_at""",
                    (
                        project_id,
                        account,
                        slug,
                        resolved_key,
                        clean_name,
                        clean_desc,
                        clean_source,
                        repository_id,
                        clean_repo,
                        clean_ref,
                        json.dumps(clean_settings),
                    ),
                )
            )
            return row, True

    def ensure_project(
        self,
        account,
        *,
        project_key,
        name,
        source_kind="archive",
        repository_id=None,
        repository_full_name=None,
        default_ref=None,
    ):
        clean_key = str(project_key or "").strip()
        if not clean_key or clean_key == "arc:default" or clean_key.startswith("arc_unscoped:"):
            return None
        clean_name = str(name or clean_key).strip()[:120]
        clean_source = source_kind if source_kind in VALID_PROJECT_SOURCES else "archive"
        project_id = "prj-" + hashlib.sha256(f"{account}:{clean_key}".encode("utf-8")).hexdigest()[:16]
        slug = _project_slug(clean_name, f"{account}:{clean_key}")
        with self.connect() as db:
            row = record(
                db.execute(
                    """INSERT INTO cairn_projects(
                           project_id, owner_account_id, slug, project_key, name,
                           source_kind, repository_id, repository_full_name, default_ref
                       ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
                       ON CONFLICT (owner_account_id, project_key) DO UPDATE
                       SET updated_at = now(),
                           repository_id = COALESCE(cairn_projects.repository_id, EXCLUDED.repository_id),
                           repository_full_name = COALESCE(cairn_projects.repository_full_name, EXCLUDED.repository_full_name),
                           default_ref = COALESCE(EXCLUDED.default_ref, cairn_projects.default_ref)
                       RETURNING project_id, owner_account_id, organization_id, slug, project_key,
                                 name, description, source_kind, repository_id, repository_full_name,
                                 default_ref, settings, archived_at, created_at, updated_at""",
                    (
                        project_id,
                        account,
                        slug,
                        clean_key,
                        clean_name,
                        clean_source,
                        repository_id,
                        repository_full_name,
                        default_ref,
                    ),
                )
            )
            return row

    def get_project(self, account, project_id):
        with self.connect() as db:
            proj = record(
                db.execute(
                    """SELECT project_id, owner_account_id, organization_id, slug, project_key,
                              name, description, source_kind, repository_id, repository_full_name,
                              default_ref, settings, archived_at, created_at, updated_at
                       FROM cairn_projects
                       WHERE owner_account_id=%s AND project_id=%s""",
                    (account, project_id),
                )
            )
            if not proj:
                return None
            revs = db.execute(
                """SELECT j.investigation_id, j.status, j.job_kind, j.workflow,
                          COALESCE(j.result->'coverage'->>'outcome', j.result->>'verdict') AS outcome,
                          COALESCE(j.result->'coverage'->>'headline', '') AS headline,
                          COALESCE(j.result->'source'->>'display_name', j.manifest->>'display_name', j.investigation_id) AS display_name,
                          COALESCE(j.result->'source'->>'resolved_sha', j.manifest->>'resolved_sha', '') AS resolved_sha,
                          COALESCE(j.result->'source'->>'submitted_ref', j.manifest->>'submitted_ref', '') AS submitted_ref,
                          j.source_digest,
                          COALESCE(jsonb_array_length(j.result->'findings'), 0) AS findings_count,
                          j.created_at, j.updated_at
                   FROM cairn_web_jobs j
                   WHERE j.account_id=%s AND j.job_kind='application_audit'
                     AND NOT j.deleted AND j.expires_at>now()
                     AND (j.project_id=%s OR (j.project_id IS NULL AND COALESCE(j.result->'source'->>'project_key', j.manifest->>'project_key', '')=%s))
                   ORDER BY j.created_at DESC, j.investigation_id DESC
                   LIMIT 50""",
                (account, project_id, proj["project_key"]),
            )
            proj["audits"] = [dict(zip([c.name for c in revs.description], r)) for r in revs.fetchall()]
            return proj

    def update_project(
        self,
        account,
        project_id,
        *,
        name=None,
        description=None,
        default_ref=None,
        settings=None,
        archived=None,
    ):
        with self.connect() as db:
            current = record(
                db.execute(
                    """SELECT project_id, name, description, default_ref, settings, archived_at
                       FROM cairn_projects
                       WHERE owner_account_id=%s AND project_id=%s FOR UPDATE""",
                    (account, project_id),
                )
            )
            if not current:
                raise AdmissionDenied("not_found")
            next_name = current["name"]
            if name is not None:
                cleaned = str(name).strip()[:120]
                if not cleaned:
                    raise ValueError("Project name cannot be empty.")
                next_name = cleaned
            next_desc = current["description"] if description is None else str(description).strip()[:500]
            next_ref = current["default_ref"] if default_ref is None else (str(default_ref).strip()[:200] or None)
            next_settings = current["settings"] if settings is None else (settings if isinstance(settings, dict) else current["settings"])
            if archived is True:
                archived_sql = "COALESCE(archived_at, now())"
            elif archived is False:
                archived_sql = "NULL"
            else:
                archived_sql = "archived_at"
            updated = record(
                db.execute(
                    f"""UPDATE cairn_projects
                        SET name=%s, description=%s, default_ref=%s, settings=%s::jsonb,
                            archived_at={archived_sql}, updated_at=now()
                        WHERE owner_account_id=%s AND project_id=%s
                        RETURNING project_id, owner_account_id, organization_id, slug, project_key,
                                  name, description, source_kind, repository_id, repository_full_name,
                                  default_ref, settings, archived_at, created_at, updated_at""",
                    (next_name, next_desc, next_ref, json.dumps(next_settings), account, project_id),
                )
            )
            return updated

    def list_comparable_audits(self, account, job_id):
        with self.connect() as db:
            current = db.execute(
                """SELECT project_id,
                          COALESCE(result->'source'->>'project_key', manifest->>'project_key', '') AS pk,
                          created_at
                   FROM cairn_web_jobs
                   WHERE account_id=%s AND investigation_id=%s AND job_kind='application_audit'
                     AND NOT deleted AND expires_at>now()""",
                (account, job_id),
            ).fetchone()
            if not current:
                return []
            cur_project_id, cur_pk, cur_created = current
            if not cur_project_id and (not cur_pk or cur_pk == "arc:default" or cur_pk.startswith("arc_unscoped:")):
                return []
            if cur_project_id:
                rows = db.execute(
                    """SELECT investigation_id,
                              COALESCE(result->'source'->>'display_name', manifest->>'display_name', investigation_id) AS display_name,
                              COALESCE(result->'source'->>'resolved_sha', '') AS resolved_sha,
                              source_digest,
                              created_at,
                              COALESCE(jsonb_array_length(result->'findings'), 0) AS findings_count
                       FROM cairn_web_jobs
                       WHERE account_id=%s AND investigation_id<>%s
                         AND job_kind='application_audit' AND status='completed'
                         AND result IS NOT NULL AND NOT deleted AND expires_at>now()
                         AND (project_id=%s OR (project_id IS NULL AND COALESCE(result->'source'->>'project_key', manifest->>'project_key', '')=%s))
                         AND (created_at, investigation_id) < (%s, %s)
                       ORDER BY created_at DESC, investigation_id DESC LIMIT 20""",
                    (account, job_id, cur_project_id, cur_pk, cur_created, job_id),
                )
            else:
                rows = db.execute(
                    """SELECT investigation_id,
                              COALESCE(result->'source'->>'display_name', manifest->>'display_name', investigation_id) AS display_name,
                              COALESCE(result->'source'->>'resolved_sha', '') AS resolved_sha,
                              source_digest,
                              created_at,
                              COALESCE(jsonb_array_length(result->'findings'), 0) AS findings_count
                       FROM cairn_web_jobs
                       WHERE account_id=%s AND investigation_id<>%s
                         AND job_kind='application_audit' AND status='completed'
                         AND result IS NOT NULL AND NOT deleted AND expires_at>now()
                         AND COALESCE(result->'source'->>'project_key', manifest->>'project_key', '') = %s
                         AND (created_at, investigation_id) < (%s, %s)
                       ORDER BY created_at DESC, investigation_id DESC LIMIT 20""",
                    (account, job_id, cur_pk, cur_created, job_id),
                )
            return [dict(zip([c.name for c in rows.description], r)) for r in rows.fetchall()]

    def compare_audits(self, account, candidate_id, baseline_id):
        if candidate_id == baseline_id:
            raise ValueError("Choose an earlier audit snapshot distinct from this revision.")
        with self.connect() as db:
            cand = record(
                db.execute(
                    """SELECT investigation_id, status, job_kind, result
                       FROM cairn_web_jobs
                       WHERE account_id=%s AND investigation_id=%s AND NOT deleted AND expires_at>now()""",
                    (account, candidate_id),
                )
            )
            base = record(
                db.execute(
                    """SELECT investigation_id, status, job_kind, result
                       FROM cairn_web_jobs
                       WHERE account_id=%s AND investigation_id=%s AND NOT deleted AND expires_at>now()""",
                    (account, baseline_id),
                )
            )
            if not cand or not base or cand["job_kind"] != "application_audit" or base["job_kind"] != "application_audit":
                raise AdmissionDenied("not_found")
            if not isinstance(cand.get("result"), dict) or not isinstance(base.get("result"), dict):
                raise AdmissionDenied("report_not_ready")

        cand_triage = self.get_findings(account, candidate_id)
        base_triage = self.get_findings(account, baseline_id)
        diff = compare_audits(
            base["result"],
            cand["result"],
            baseline_id=baseline_id,
            candidate_id=candidate_id,
            baseline_triage=base_triage,
            candidate_triage=cand_triage,
        )
        with self.connect() as db:
            comp_id = f"cmp-{baseline_id[-8:]}-{candidate_id[-8:]}"
            db.execute(
                """INSERT INTO cairn_comparisons(
                       comparison_id, account_id, baseline_id, candidate_id, algorithm_version, compatibility, diff
                   ) VALUES (%s,%s,%s,%s,%s,%s::jsonb,%s::jsonb)
                   ON CONFLICT (account_id, baseline_id, candidate_id, algorithm_version)
                   DO UPDATE SET compatibility=EXCLUDED.compatibility, diff=EXCLUDED.diff, created_at=now()""",
                (
                    comp_id,
                    account,
                    baseline_id,
                    candidate_id,
                    diff["algorithm_version"],
                    json.dumps(diff["compatibility"]),
                    json.dumps(diff),
                ),
            )
        return diff

    def track_guest(self, job_id, provider_id):
        if not isinstance(provider_id, str) or not 1 <= len(provider_id) <= 200:
            raise ValueError("Celesto did not supply a usable cleanup identifier.")
        with self.connect() as db:
            db.execute(
                """INSERT INTO cairn_guest_cleanup(investigation_id,provider_id)
                   VALUES (%s,%s) ON CONFLICT (investigation_id) DO NOTHING""",
                (job_id, provider_id),
            )

    def confirm_cleanup(self, job_id, provider_id):
        with self.connect() as db:
            db.execute(
                "DELETE FROM cairn_guest_cleanup WHERE investigation_id=%s AND provider_id=%s",
                (job_id, provider_id),
            )

    def pending_cleanup(self):
        with self.connect() as db:
            return db.execute(
                """UPDATE cairn_guest_cleanup c SET attempt_after=now()+interval '5 minutes'
                   WHERE c.investigation_id=(SELECT q.investigation_id FROM cairn_guest_cleanup q
                       JOIN cairn_web_jobs j USING (investigation_id)
                       WHERE j.status IN ('cancelled','failed','completed') AND q.attempt_after<=now()
                       ORDER BY q.attempt_after LIMIT 1 FOR UPDATE OF q SKIP LOCKED)
                   RETURNING investigation_id,provider_id"""
            ).fetchone()

    def export_account_data(self, account):
        with self.connect() as db:
            acct = record(
                db.execute(
                    "SELECT account_id, suspended, run_limit, created_at FROM cairn_accounts WHERE account_id=%s",
                    (account,),
                )
            )
            if not acct:
                raise AdmissionDenied("not_found")
            identities = [
                f"email:{em}"
                for (em,) in db.execute(
                    "SELECT email FROM cairn_credentials WHERE account_id=%s ORDER BY created_at ASC",
                    (account,),
                ).fetchall()
            ] + [
                f"{p}:{s}"
                for p, s in db.execute(
                    "SELECT provider, subject FROM cairn_identities WHERE account_id=%s ORDER BY provider, subject",
                    (account,),
                ).fetchall()
            ]
            sessions_rows = db.execute(
                """SELECT COALESCE(session_id, substr(token_hash, 1, 16)) AS session_id,
                          created_at, last_active_at, expires_at, revoked_at
                   FROM cairn_sessions
                   WHERE account_id=%s
                   ORDER BY created_at DESC LIMIT 50""",
                (account,),
            )
            sessions = [dict(zip([c.name for c in sessions_rows.description], r)) for r in sessions_rows.fetchall()]
            jobs_rows = db.execute(
                """SELECT investigation_id, job_kind, workflow, status, report, result,
                          created_at, updated_at, expires_at
                   FROM cairn_web_jobs
                   WHERE account_id=%s AND NOT deleted AND expires_at>now()
                   ORDER BY created_at DESC LIMIT 100""",
                (account,),
            )
            jobs_cols = [c.name for c in jobs_rows.description]
            investigations = []
            for row in jobs_rows.fetchall():
                item = dict(zip(jobs_cols, row))
                jid = item["investigation_id"]
                item["report"] = redact_structure(item.get("report") or "")
                item["result"] = redact_structure(item.get("result")) if item.get("result") else None
                item["findings_state"] = self.get_findings(account, jid) if item.get("job_kind") == "application_audit" else []
                item["triage_events"] = self.list_triage_events(account, jid) if item.get("job_kind") == "application_audit" else []
                turns = db.execute(
                    "SELECT position, question, answer, created_at FROM cairn_report_turns WHERE investigation_id=%s ORDER BY position LIMIT 100",
                    (jid,),
                )
                item["conversation_turns"] = [dict(zip([c.name for c in turns.description], r)) for r in turns.fetchall()]
                investigations.append(item)
            cache_rows = db.execute(
                "SELECT ecosystem, package_name, package_version, source_kind, retrieved_at FROM cairn_advisory_cache WHERE account_id=%s ORDER BY retrieved_at DESC LIMIT 100",
                (account,),
            )
            advisory_cache = [dict(zip([c.name for c in cache_rows.description], r)) for r in cache_rows.fetchall()]
            proj_rows = db.execute(
                """SELECT project_id, slug, project_key, name, description, source_kind,
                          repository_id, repository_full_name, default_ref, settings,
                          archived_at, created_at, updated_at
                   FROM cairn_projects
                   WHERE owner_account_id=%s
                   ORDER BY created_at DESC LIMIT 100""",
                (account,),
            )
            projects = [dict(zip([c.name for c in proj_rows.description], r)) for r in proj_rows.fetchall()]
            cred_meta = db.execute(
                "SELECT email, email_verified_at FROM cairn_credentials WHERE account_id=%s ORDER BY created_at ASC LIMIT 1",
                (account,),
            ).fetchone()
            mfa_meta = db.execute(
                "SELECT enabled, enrolled_at FROM cairn_account_mfa WHERE account_id=%s",
                (account,),
            ).fetchone()
            rec_remaining = db.execute(
                "SELECT count(*) FROM cairn_mfa_recovery_codes WHERE account_id=%s AND used_at IS NULL",
                (account,),
            ).fetchone()[0]
            return {
                "export_version": 1,
                "exported_at": datetime.now(timezone.utc).isoformat(),
                "account": {
                    **acct,
                    "identities": identities,
                    "security": {
                        "has_password": bool(cred_meta),
                        "email_verified": bool(cred_meta and cred_meta[1] is not None),
                        "mfa_enabled": bool(mfa_meta and mfa_meta[0]),
                        "mfa_enrolled_at": mfa_meta[1] if (mfa_meta and mfa_meta[0]) else None,
                        "recovery_codes_remaining": int(rec_remaining),
                    },
                },
                "projects": projects,
                "sessions": sessions,
                "investigations": investigations,
                "advisory_cache_entries": advisory_cache,
            }

    def delete_workspace(self, account, *, upload_root: Path | None = None, suspend_account: bool = True):
        receipt_id = "del-" + secrets.token_hex(12)
        with self.connect() as db:
            jobs = db.execute(
                "SELECT investigation_id, status, source_path FROM cairn_web_jobs WHERE account_id=%s FOR UPDATE",
                (account,),
            ).fetchall()
            active_deleted = db.execute(
                "SELECT count(*) FROM cairn_web_jobs WHERE account_id=%s AND NOT deleted",
                (account,),
            ).fetchone()[0]
            db.execute(
                "INSERT INTO cairn_deletion_receipts(receipt_id, account_id, jobs_deleted, status) VALUES (%s,%s,%s,'pending_purge')",
                (receipt_id, account, int(active_deleted)),
            )
            db.execute(
                "UPDATE cairn_shares SET revoked_at=now() WHERE account_id=%s AND revoked_at IS NULL",
                (account,),
            )
            db.execute(
                "UPDATE cairn_sessions SET revoked_at=now() WHERE account_id=%s AND revoked_at IS NULL",
                (account,),
            )
            for jid, st, spath in jobs:
                if st == "queued":
                    transition(db.cursor(), jid, "release_before_execution")
                elif st == "running":
                    transition(db.cursor(), jid, "finish")
                if upload_root and spath and spath == Path(spath).name:
                    (upload_root / spath).unlink(missing_ok=True)
            db.execute(
                """UPDATE cairn_web_jobs
                   SET deleted=TRUE, share_hash=NULL, report='', manifest='{}', result=NULL, error=NULL,
                       source_path='', project_id=NULL, cancel_requested=TRUE, lease_token=NULL, lease_expires_at=NULL,
                       status = CASE WHEN status IN ('queued','running') THEN 'cancelled' ELSE status END,
                       updated_at=now()
                   WHERE account_id=%s""",
                (account,),
            )
            db.execute("DELETE FROM cairn_triage_events WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_findings WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_comparisons WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_source_revisions WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_projects WHERE owner_account_id=%s", (account,))
            db.execute("DELETE FROM cairn_advisory_cache WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_allowance_requests WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_auth_tokens WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_mfa_recovery_codes WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_account_mfa WHERE account_id=%s", (account,))
            db.execute("DELETE FROM cairn_credentials WHERE account_id=%s", (account,))
            db.execute(
                "DELETE FROM cairn_report_turns WHERE investigation_id IN (SELECT investigation_id FROM cairn_web_jobs WHERE account_id=%s)",
                (account,),
            )
            db.execute(
                "DELETE FROM cairn_job_events WHERE investigation_id IN (SELECT investigation_id FROM cairn_web_jobs WHERE account_id=%s)",
                (account,),
            )
            if suspend_account and account != "acct-local":
                db.execute("UPDATE cairn_accounts SET suspended=TRUE WHERE account_id=%s", (account,))
            db.execute(
                "UPDATE cairn_deletion_receipts SET status='purged' WHERE receipt_id=%s",
                (receipt_id,),
            )
        return {
            "receipt_id": receipt_id,
            "account_id": account,
            "jobs_deleted": int(active_deleted),
            "status": "purged",
            "deleted_at": datetime.now(timezone.utc).isoformat(),
        }

    def purge(self, upload_root):
        # Only generated source filenames and child content are removed. Quota and deletion receipts survive idempotently.
        with self.connect() as db:
            db.execute("DELETE FROM cairn_sessions WHERE expires_at<=now()")
            db.execute("DELETE FROM cairn_auth_tokens WHERE expires_at <= now() - interval '7 days'")
            self._fail_stalled_jobs(db, include_idle_timeout=True)
            expired = db.execute(
                "SELECT investigation_id FROM cairn_web_jobs WHERE status='queued' AND expires_at<=now() FOR UPDATE"
            ).fetchall()
            for (job_id,) in expired:
                transition(db.cursor(), job_id, "release_before_execution")
                db.execute("UPDATE cairn_web_jobs SET status='failed',updated_at=now() WHERE investigation_id=%s", (job_id,))
            rows = db.execute(
                "SELECT investigation_id,source_path FROM cairn_web_jobs WHERE (deleted OR expires_at<=now() OR status IN ('completed','failed','cancelled')) AND source_path<>''"
            ).fetchall()
            for job_id, path in rows:
                if path == Path(path).name:
                    (upload_root / path).unlink(missing_ok=True)
                db.execute("UPDATE cairn_web_jobs SET source_path='' WHERE investigation_id=%s", (job_id,))
            stale_subq = "(SELECT investigation_id FROM cairn_web_jobs WHERE deleted OR expires_at<=now())"
            db.execute(f"DELETE FROM cairn_report_turns WHERE investigation_id IN {stale_subq}")
            db.execute(f"DELETE FROM cairn_triage_events WHERE investigation_id IN {stale_subq}")
            db.execute(f"DELETE FROM cairn_findings WHERE investigation_id IN {stale_subq}")
            db.execute(
                f"DELETE FROM cairn_comparisons WHERE baseline_id IN {stale_subq} OR candidate_id IN {stale_subq}"
            )
            db.execute(f"DELETE FROM cairn_source_revisions WHERE investigation_id IN {stale_subq}")
            db.execute(f"DELETE FROM cairn_job_events WHERE investigation_id IN {stale_subq}")
            db.execute(
                f"UPDATE cairn_shares SET revoked_at=now() WHERE revoked_at IS NULL AND (expires_at<=now() OR investigation_id IN {stale_subq})"
            )
            db.execute(
                """UPDATE cairn_deletion_receipts
                   SET status='purged'
                   WHERE status='pending_purge'
                     AND NOT EXISTS (
                         SELECT 1 FROM cairn_web_jobs j
                         WHERE j.account_id=cairn_deletion_receipts.account_id
                           AND (NOT j.deleted OR j.source_path<>'')
                     )"""
            )
