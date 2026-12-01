"""Pure standard-library authentication security primitives for Cairn.

Provides password strength validation, email normalization, opaque single-use
token hashing, authenticated secret encryption for TOTP seeds, RFC 6238 TOTP
generation/verification with replay protection, and one-time recovery codes.
Zero external packages required so all cryptographic logic is independently
verifiable in minimal environments.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
import struct
import time
from urllib.parse import quote

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,180}\.[^@\s]{2,24}$")

COMMON_WEAK_PASSWORDS = frozenset(
    {
        "password",
        "password1",
        "password123",
        "12345678",
        "123456789",
        "1234567890",
        "qwerty123",
        "letmein123",
        "admin123",
        "welcome123",
        "changeme123",
        "cairn12345",
    }
)

TOTP_PERIOD_SECONDS = 30
TOTP_DIGITS = 6
TOTP_WINDOW_STEPS = 1
RECOVERY_CODE_COUNT = 8
_RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def normalize_email(raw: str) -> str:
    return str(raw or "").strip().lower()


def is_valid_email(raw: str) -> bool:
    email = normalize_email(raw)
    return bool(email and len(email) <= 254 and EMAIL_RE.fullmatch(email))


def validate_password_strength(password: object) -> str | None:
    """Return an actionable validation message or None when valid.

    Policy:
    - 10 to 128 characters
    - Not whitespace-only or a well-known weak password
    - Either >= 14 characters (passphrase friendly) OR includes at least two
      character classes (letters + digits/symbols).
    """
    if not isinstance(password, str):
        return "Password must be text."
    if len(password) < 10 or len(password) > 128:
        return "Choose a password between 10 and 128 characters."
    if not password.strip():
        return "Password cannot be blank spaces."
    if password.strip().lower() in COMMON_WEAK_PASSWORDS:
        return "Choose a less predictable password."
    if len(password) < 14:
        has_alpha = any(ch.isalpha() for ch in password)
        has_non_alpha = any(not ch.isalpha() for ch in password)
        if not (has_alpha and has_non_alpha):
            return "Include letters plus at least one number or symbol, or use a passphrase of 14+ characters."
    return None


def generate_opaque_token(num_bytes: int = 32) -> str:
    return secrets.token_urlsafe(num_bytes)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def derive_mfa_key(configured_key: str, fallback_service_key: str = "") -> bytes:
    """Derive a 32-byte key for encrypting TOTP secrets at rest."""
    material = (configured_key or "").strip() or (fallback_service_key or "").strip()
    if not material:
        raise ValueError("MFA encryption key material is not configured.")
    return hashlib.sha256(f"cairn-mfa-key-v1:{material}".encode("utf-8")).digest()


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hmac.new(
            enc_key,
            nonce + struct.pack(">I", counter),
            hashlib.sha256,
        ).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def encrypt_secret(plaintext: str, key: bytes) -> str:
    """Encrypt a short secret with Encrypt-then-MAC (HMAC-SHA256 CTR + HMAC-SHA256 tag)."""
    if len(key) < 16:
        raise ValueError("Encryption key must be at least 16 bytes.")
    enc_key = hashlib.sha256(b"enc:" + key).digest()
    mac_key = hashlib.sha256(b"mac:" + key).digest()
    nonce = secrets.token_bytes(16)
    pt = plaintext.encode("utf-8")
    stream = _keystream(enc_key, nonce, len(pt))
    ct = bytes(a ^ b for a, b in zip(pt, stream))
    tag = hmac.new(mac_key, b"v1:" + nonce + ct, hashlib.sha256).digest()
    return (
        "v1:"
        + base64.urlsafe_b64encode(nonce).decode("ascii")
        + ":"
        + base64.urlsafe_b64encode(ct).decode("ascii")
        + ":"
        + base64.urlsafe_b64encode(tag).decode("ascii")
    )


def decrypt_secret(envelope: str, key: bytes) -> str:
    """Verify MAC and decrypt an envelope created by encrypt_secret."""
    parts = str(envelope or "").split(":")
    if len(parts) != 4 or parts[0] != "v1":
        raise ValueError("Unsupported secret envelope format.")
    enc_key = hashlib.sha256(b"enc:" + key).digest()
    mac_key = hashlib.sha256(b"mac:" + key).digest()
    nonce = base64.urlsafe_b64decode(parts[1].encode("ascii"))
    ct = base64.urlsafe_b64decode(parts[2].encode("ascii"))
    tag = base64.urlsafe_b64decode(parts[3].encode("ascii"))
    expected = hmac.new(mac_key, b"v1:" + nonce + ct, hashlib.sha256).digest()
    if not hmac.compare_digest(tag, expected):
        raise ValueError("Secret integrity verification failed.")
    stream = _keystream(enc_key, nonce, len(ct))
    pt = bytes(a ^ b for a, b in zip(ct, stream))
    return pt.decode("utf-8")


def generate_totp_secret(num_bytes: int = 20) -> str:
    """Generate a Base32-encoded 160-bit TOTP shared secret without padding."""
    return base64.b32encode(secrets.token_bytes(num_bytes)).decode("ascii").rstrip("=")


def _decode_base32(secret: str) -> bytes:
    cleaned = re.sub(r"[\s-]+", "", str(secret or "")).upper()
    pad_len = (-len(cleaned)) % 8
    return base64.b32decode(cleaned + ("=" * pad_len), casefold=True)


def totp_at(
    secret: str,
    timestamp: int | float | None = None,
    *,
    period: int = TOTP_PERIOD_SECONDS,
    digits: int = TOTP_DIGITS,
) -> tuple[str, int]:
    """Compute an RFC 6238 TOTP code (SHA-1) and return (code, time_step)."""
    ts = int(time.time() if timestamp is None else timestamp)
    step = ts // period
    key = _decode_base32(secret)
    msg = struct.pack(">Q", step)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    binary = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    code = str(binary % (10**digits)).zfill(digits)
    return code, step


def verify_totp_code(
    secret: str,
    candidate: str,
    *,
    timestamp: int | float | None = None,
    window: int = TOTP_WINDOW_STEPS,
    last_used_step: int | None = None,
    period: int = TOTP_PERIOD_SECONDS,
    digits: int = TOTP_DIGITS,
) -> int | None:
    """Verify a TOTP code within +/- window steps and enforce replay protection.

    Returns the matched integer time step if valid and strictly greater than
    last_used_step, or None if invalid/replayed.
    """
    cleaned = re.sub(r"[\s-]+", "", str(candidate or ""))
    if not cleaned.isdigit() or len(cleaned) != digits:
        return None
    ts = int(time.time() if timestamp is None else timestamp)
    current_step = ts // period
    for delta in range(-window, window + 1):
        step = current_step + delta
        if step < 0:
            continue
        if last_used_step is not None and step <= last_used_step:
            continue
        expected, _ = totp_at(secret, step * period, period=period, digits=digits)
        if hmac.compare_digest(expected, cleaned):
            return step
    return None


def build_otpauth_uri(secret: str, account_label: str, *, issuer: str = "Cairn") -> str:
    clean_issuer = (issuer or "Cairn").strip()
    clean_label = (account_label or "workspace").strip()
    label_path = quote(f"{clean_issuer}:{clean_label}", safe="")
    issuer_q = quote(clean_issuer, safe="")
    return (
        f"otpauth://totp/{label_path}"
        f"?secret={secret}&issuer={issuer_q}&algorithm=SHA1&digits={TOTP_DIGITS}&period={TOTP_PERIOD_SECONDS}"
    )


def normalize_recovery_code(raw: str) -> str:
    return re.sub(r"[^A-Za-z0-9]", "", str(raw or "")).upper()


def hash_recovery_code(code: str, *, account_id: str) -> str:
    normalized = normalize_recovery_code(code)
    return hashlib.sha256(f"cairn-recovery-v1:{account_id}:{normalized}".encode("utf-8")).hexdigest()


def generate_recovery_codes(
    account_id: str,
    *,
    count: int = RECOVERY_CODE_COUNT,
) -> tuple[list[str], list[tuple[str, str]]]:
    """Generate human-readable one-time recovery codes and (code_id, code_hash) pairs."""
    plaintext_codes: list[str] = []
    hashed_rows: list[tuple[str, str]] = []
    for _ in range(count):
        raw = "".join(secrets.choice(_RECOVERY_ALPHABET) for _ in range(8))
        formatted = f"{raw[:4]}-{raw[4:]}"
        plaintext_codes.append(formatted)
        hashed_rows.append(("rc-" + secrets.token_hex(8), hash_recovery_code(formatted, account_id=account_id)))
    return plaintext_codes, hashed_rows
