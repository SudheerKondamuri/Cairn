"""Deterministic one-claim verification workflow (`kind: "claim_review"`, `schema_version: 1`)."""

from __future__ import annotations

import posixpath
import re
from datetime import datetime, timezone
from typing import Any, Mapping

from core.redaction import redact_text

MAX_REPORT_TEXT_CHARS = 20_000
MAX_CLAIM_CHARS = 1000

SAFE_REL_PATH_RE = re.compile(r"^[A-Za-z0-9._/@+\-]{1,300}$")

# Predicate specs supported by deterministic evaluation against static_analyzer results.
PREDICATE_SPECS: dict[str, dict[str, Any]] = {
    "SRC-FLASK-COOKIE": {
        "conditions": {
            "secure_false": {"setting": "SESSION_COOKIE_SECURE", "expected": False, "opposite": True},
            "httponly_false": {"setting": "SESSION_COOKIE_HTTPONLY", "expected": False, "opposite": True},
        },
        "default_condition": "secure_false",
        "supports_contradiction": True,
    },
    "SRC-EXPRESS-COOKIE": {
        "conditions": {
            "cookie_secure_false": {"setting": "cookie.secure", "expected": False, "opposite": True},
            "cookie_httponly_false": {"setting": "cookie.httpOnly", "expected": False, "opposite": True},
        },
        "default_condition": "cookie_secure_false",
        "supports_contradiction": True,
    },
    "CFG-TLS-VERIFY": {
        "conditions": {
            "verify_false": {"setting": "verify", "expected": False, "opposite": True},
        },
        "default_condition": "verify_false",
        "supports_contradiction": True,
    },
    "CFG-ENV-FILE": {
        "conditions": {
            "env_file_included": {"setting": None, "expected": True, "opposite": None},
        },
        "default_condition": "env_file_included",
        "supports_contradiction": False,
    },
    "CFG-KEY-MATERIAL": {
        "conditions": {
            "private_key_header_present": {"setting": None, "expected": True, "opposite": None},
        },
        "default_condition": "private_key_header_present",
        "supports_contradiction": False,
    },
}


class ClaimValidationError(ValueError):
    """Raised when claim-review inputs violate size, encoding, or predicate contracts."""


def normalize_predicate_path(raw: str) -> str:
    cleaned = raw.strip().replace("\\", "/")
    if not cleaned or cleaned.startswith("/") or ".." in cleaned.split("/") or not SAFE_REL_PATH_RE.fullmatch(cleaned):
        raise ClaimValidationError("Enter a safe repository-relative file path (for example app/config.py).")
    norm = posixpath.normpath(cleaned)
    if norm in {".", ".."} or norm.startswith("/"):
        raise ClaimValidationError("Invalid target file path.")
    return norm


def validate_report_input(raw_bytes: bytes | None, text_value: str | None, *, filename: str | None = None) -> str:
    """Validate optional pasted or .txt/.md UTF-8 report input up to 20,000 characters."""
    if raw_bytes is not None:
        if filename:
            lower = filename.lower()
            if not (lower.endswith(".txt") or lower.endswith(".md")):
                raise ClaimValidationError("Uploaded report files must be UTF-8 .txt or .md documents.")
        if len(raw_bytes) > MAX_REPORT_TEXT_CHARS * 4:
            raise ClaimValidationError("Uploaded report text exceeds the 20,000-character limit.")
        try:
            text = raw_bytes.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ClaimValidationError("Uploaded report file must be valid UTF-8 text.") from exc
    else:
        text = str(text_value or "")

    text = text.replace("\r\n", "\n").strip()
    if len(text) > MAX_REPORT_TEXT_CHARS:
        raise ClaimValidationError(f"Report text must be at most {MAX_REPORT_TEXT_CHARS:,} characters.")
    return text


def validate_predicate(data: Mapping[str, Any]) -> dict[str, Any]:
    rule_id = str(data.get("rule_id") or "").strip()
    if rule_id not in PREDICATE_SPECS:
        raise ClaimValidationError(f"Unsupported claim predicate rule {rule_id!r}.")
    spec = PREDICATE_SPECS[rule_id]
    condition = str(data.get("condition") or spec["default_condition"]).strip()
    if condition not in spec["conditions"]:
        raise ClaimValidationError(f"Unsupported condition {condition!r} for {rule_id}.")
    raw_path = str(data.get("path") or "").strip()
    path = normalize_predicate_path(raw_path)
    symbol_raw = str(data.get("symbol") or "").strip()[:120]
    expected_setting = spec["conditions"][condition]["setting"] or symbol_raw or None
    return {
        "rule_id": rule_id,
        "condition": condition,
        "path": path,
        "symbol": expected_setting,
    }


def evaluate_claim_from_audit(
    claim_spec: Mapping[str, Any],
    audit_report: Mapping[str, Any],
    *,
    originating_finding: Mapping[str, Any] | None = None,
) -> dict[str, Any]:
    """Deterministically settle one claim as supported, contradicted, or insufficient_evidence."""

    assertion = str(claim_spec.get("claim") or "").strip()[:MAX_CLAIM_CHARS]
    private_report = str(claim_spec.get("report_text") or "")
    predicate = dict(claim_spec.get("predicate") or {})
    rule_id = str(predicate.get("rule_id") or "")
    condition = str(predicate.get("condition") or "")
    target_path = str(predicate.get("path") or "")
    target_setting = predicate.get("symbol")

    source = dict(audit_report.get("source") or {})
    checks = {c.get("rule_id"): c for c in (audit_report.get("checks") or []) if isinstance(c, Mapping)}
    rule_check = checks.get(rule_id)
    inventory = dict(audit_report.get("inventory") or {})
    included_paths = set(inventory.get("included_paths") or [])
    oversized = {o.get("path") for o in (inventory.get("oversized_skipped_files") or []) if isinstance(o, Mapping)}
    parser_failures = [
        pf for pf in ((audit_report.get("coverage") or {}).get("parser_failures") or [])
        if isinstance(pf, Mapping) and pf.get("path") == target_path
    ]
    ev_catalog = [
        ev for ev in (audit_report.get("evidence_catalog") or [])
        if isinstance(ev, Mapping) and ev.get("rule_id") == rule_id and ev.get("path") == target_path
    ]

    spec_meta = PREDICATE_SPECS.get(rule_id)
    if not spec_meta or condition not in spec_meta["conditions"]:
        return _build_claim_envelope(
            assertion=assertion,
            private_report=private_report,
            predicate=predicate,
            source=source,
            verdict="insufficient_evidence",
            reason="The submitted predicate is not in Cairn's supported claim catalog.",
            supporting_ids=[],
            conflicting_ids=[],
            referenced_evidence=[],
            missing=["Supported deterministic rule matching the assertion"],
            next_step="Choose a supported source rule from the predicate catalog or file an evidence-gap summary.",
            originating_finding=originating_finding,
        )

    cond_meta = spec_meta["conditions"][condition]
    expected_setting = cond_meta["setting"] or target_setting
    if expected_setting:
        scoped_ev = [
            ev for ev in ev_catalog
            if ev.get("setting") == expected_setting or ev.get("symbol") == expected_setting
        ]
    else:
        scoped_ev = ev_catalog

    supporting: list[str] = []
    conflicting: list[str] = []
    ambiguous: list[str] = []
    for ev in scoped_ev:
        ev_id = str(ev.get("id") or "")
        if ev.get("type") == "source_config_ambiguous" or ev.get("observed_value") is None:
            ambiguous.append(ev_id)
        elif ev.get("observed_value") is cond_meta["expected"]:
            supporting.append(ev_id)
        elif cond_meta["opposite"] is not None and ev.get("observed_value") is cond_meta["opposite"]:
            conflicting.append(ev_id)

    verdict = "insufficient_evidence"
    reason = ""
    missing = [
        "Deployed runtime behavior, reverse-proxy headers, and process environment variables outside source files remain unassessed."
    ]
    next_step = "Verify deployed production configuration and environment variables in the target environment."

    if target_path not in included_paths:
        reason = f"Target file `{target_path}` was not found in the inspected snapshot."
        missing.insert(0, f"Snapshot containing `{target_path}`")
        next_step = f"Check the file path or attach a snapshot revision containing `{target_path}`."
    elif target_path in oversized:
        reason = f"Target file `{target_path}` exceeded the 1 MiB per-file parser limit and was skipped."
        missing.insert(0, f"Parsed contents of `{target_path}`")
    elif parser_failures:
        reason = f"Parser failed on `{target_path}`: {parser_failures[0].get('reason', 'syntax error')}."
        missing.insert(0, f"Syntax-valid AST coverage of `{target_path}`")
    elif not rule_check or rule_check.get("status") in ("failed", "skipped"):
        reason = f"Rule `{rule_id}` did not run cleanly on this snapshot ({(rule_check or {}).get('status', 'missing')})."
        missing.insert(0, f"Completed coverage from `{rule_id}`")
    elif supporting and not conflicting and not ambiguous:
        verdict = "supported"
        reason = f"Deterministic `{rule_id}` inspection positively observed the asserted condition in `{target_path}`."
    elif conflicting and not supporting and not ambiguous and spec_meta["supports_contradiction"] and rule_check.get("status") == "assessed":
        verdict = "contradicted"
        reason = (
            f"Deterministic `{rule_id}` inspection observed the explicit safe opposite configuration "
            f"in `{target_path}` across complete AST coverage of the file."
        )
    elif (supporting and conflicting) or ambiguous:
        verdict = "insufficient_evidence"
        reason = (
            f"Inspecting `{target_path}` found conflicting assignments or non-literal expressions for `{expected_setting or rule_id}`, "
            "so static analysis alone cannot settle the claim."
        )
        missing.insert(0, "Concrete branch/config selection and runtime environment resolution")
    else:
        verdict = "insufficient_evidence"
        reason = (
            f"No explicit matching literal observation for `{expected_setting or rule_id}` appeared in `{target_path}`. "
            "Absence of a match does not establish the opposite configuration."
        )
        missing.insert(0, f"Direct configuration definition or runtime evidence for `{target_path}`")

    referenced_ids = set(supporting + conflicting + ambiguous)
    referenced_ev = [
        dict(ev) for ev in scoped_ev if str(ev.get("id") or "") in referenced_ids
    ]

    return _build_claim_envelope(
        assertion=assertion,
        private_report=private_report,
        predicate=predicate,
        source=source,
        verdict=verdict,
        reason=reason,
        supporting_ids=supporting,
        conflicting_ids=conflicting,
        referenced_evidence=referenced_ev,
        missing=missing,
        next_step=next_step,
        originating_finding=originating_finding,
    )


def evaluate_github_checks_claim(
    *,
    assertion: str,
    private_report: str,
    repository: str,
    commit: str,
    checks: list[dict[str, Any]],
    total_checks: int,
) -> dict[str, Any]:
    """Evaluate a claim backed only by GitHub check runs (green CI alone is never proof)."""
    return _build_claim_envelope(
        assertion=assertion,
        private_report=private_report,
        predicate={"rule_id": "GITHUB-CHECK-RUNS", "condition": "ci_recorded", "path": repository, "symbol": commit},
        source={
            "kind": "github_commit",
            "repository": repository,
            "display_name": repository,
            "resolved_sha": commit,
        },
        verdict="insufficient_evidence",
        reason=(
            f"Recorded {len(checks)} of {total_checks} GitHub check run(s) at commit {commit[:12]}. "
            "Passing build or test checks alone cannot establish or refute a specific source or runtime security claim."
        ),
        supporting_ids=[],
        conflicting_ids=[],
        referenced_evidence=[
            {
                "id": f"ci-{c.get('id')}",
                "type": "github_check_run",
                "rule_id": "GITHUB-CHECK-RUNS",
                "path": repository,
                "line_start": None,
                "line_end": None,
                "observation": f"Check `{c.get('name')}` concluded `{c.get('outcome')}` on commit {commit[:12]}.",
                "excerpt": None,
            }
            for c in checks[:25]
        ],
        missing=[
            "Direct source predicate inspection or runtime reproduction evidence targeting the specific assertion.",
            "Deployed configuration and access-control verification.",
        ],
        next_step="Attach the source revision under Audit an application or pick a supported source rule to verify the exact file setting.",
        originating_finding=None,
    )


def _build_claim_envelope(
    *,
    assertion: str,
    private_report: str,
    predicate: dict[str, Any],
    source: dict[str, Any],
    verdict: str,
    reason: str,
    supporting_ids: list[str],
    conflicting_ids: list[str],
    referenced_evidence: list[dict[str, Any]],
    missing: list[str],
    next_step: str,
    originating_finding: Mapping[str, Any] | None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "schema_version": 1,
        "kind": "claim_review",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "verdict": verdict,
        "claim": assertion,
        "summary": reason,
        "private_report_text": redact_text(private_report) if private_report else "",
        "predicate": predicate,
        "subject": {
            "kind": source.get("kind", "archive"),
            "display_name": source.get("display_name") or source.get("repository") or "Submitted source",
            "repository": source.get("repository"),
            "resolved_sha": source.get("resolved_sha"),
            "content_digest": source.get("content_digest"),
            "digest_version": source.get("digest_version"),
        },
        "supporting_evidence_ids": supporting_ids,
        "conflicting_evidence_ids": conflicting_ids,
        "evidence": referenced_evidence,
        "missing_information": missing,
        "next_review_step": next_step,
        "scope": "This evaluation covers the declared predicate and source revision only. Deployed runtime configuration remains unassessed.",
    }
    if originating_finding:
        out["originating_finding"] = {
            "audit_id": str(originating_finding.get("audit_id") or ""),
            "finding_id": str(originating_finding.get("finding_id") or ""),
            "rule_id": str(originating_finding.get("rule_id") or ""),
            "path": str(originating_finding.get("path") or ""),
        }
    return out

