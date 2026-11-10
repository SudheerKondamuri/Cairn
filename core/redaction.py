"""Centralized redaction for stored evidence, logs, exports, shares, and prompts."""

from __future__ import annotations

import re
from typing import Any

_PRIVATE_KEY_BLOCK_RE = re.compile(
    r"-----BEGIN ([A-Z0-9 ]*?)PRIVATE KEY-----[\s\S]*?-----END ([A-Z0-9 ]*?)PRIVATE KEY-----",
    re.MULTILINE,
)
_GITHUB_TOKEN_RE = re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{20,}")
_OPENAI_KEY_RE = re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b")
_AWS_KEY_RE = re.compile(r"\bAKIA[0-9A-Z]{16}\b")
_BEARER_RE = re.compile(r"(?i)(authorization\s*[:=]\s*bearer\s+)([^\s'\"`]{8,})")
_ASSIGN_SECRET_RE = re.compile(
    r"(?i)(\b(?:api_?key|secret_?key|client_?secret|private_?key|access_?token|auth_?token|password|passwd|session_?secret)\b\s*[:=]\s*['\"]?)([^'\"\s#;,\n]{6,})(['\"]?)"
)

MAX_REDACT_DEPTH = 16


def contains_sensitive_material(text: str) -> bool:
    """Return True when raw secret patterns or PEM private keys are detected."""
    if not text:
        return False
    return bool(
        _PRIVATE_KEY_BLOCK_RE.search(text)
        or _GITHUB_TOKEN_RE.search(text)
        or _OPENAI_KEY_RE.search(text)
        or _AWS_KEY_RE.search(text)
        or _BEARER_RE.search(text)
        or _ASSIGN_SECRET_RE.search(text)
    )


def redact_text(text: str) -> str:
    """Replace private-key blocks, credential assignments, and known tokens."""
    if not text:
        return text
    cleaned = _PRIVATE_KEY_BLOCK_RE.sub("[REDACTED PRIVATE KEY BLOCK]", text)
    cleaned = _GITHUB_TOKEN_RE.sub("[REDACTED_GITHUB_TOKEN]", cleaned)
    cleaned = _OPENAI_KEY_RE.sub("[REDACTED_API_KEY]", cleaned)
    cleaned = _AWS_KEY_RE.sub("[REDACTED_AWS_KEY]", cleaned)
    cleaned = _BEARER_RE.sub(r"\1[REDACTED_TOKEN]", cleaned)
    cleaned = _ASSIGN_SECRET_RE.sub(r"\1[REDACTED_SECRET]\3", cleaned)
    return cleaned


def redact_structure(value: Any, *, depth: int = 0) -> Any:
    """Recursively redact nested JSON-like structures with bounded depth."""
    if depth > MAX_REDACT_DEPTH:
        return "[TRUNCATED]"
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, list):
        return [redact_structure(item, depth=depth + 1) for item in value]
    if isinstance(value, tuple):
        return [redact_structure(item, depth=depth + 1) for item in value]
    if isinstance(value, dict):
        return {
            (redact_text(k) if isinstance(k, str) else k): redact_structure(v, depth=depth + 1)
            for k, v in value.items()
        }
    return value

