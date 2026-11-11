"""Typed report and evidence envelope dispatch keyed on (kind, schema_version)."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any


class UnsupportedReportSchemaError(ValueError):
    """Raised when a report payload declares an unknown kind or schema version."""


SUPPORTED_VERIFICATION_VERDICTS = frozenset({"verified", "not_reproduced", "inconclusive"})
SUPPORTED_CLAIM_VERDICTS = frozenset({"supported", "contradicted", "insufficient_evidence"})
SUPPORTED_KINDS: set[tuple[str, int]] = {
    ("application_audit", 1),
    ("claim_review", 1),
    ("revision_review", 1),
    ("revision_review", 2),
    ("investigation_report", 1),
    ("audit", 1),
}


def dispatch_kind_version(payload: Mapping[str, Any]) -> tuple[str, int]:
    """Resolve explicit (kind, schema_version) without stripping legacy semantics."""
    if not isinstance(payload, Mapping):
        raise UnsupportedReportSchemaError("Report payload must be a JSON object.")

    raw_kind = payload.get("kind")
    raw_version = payload.get("schema_version")

    if raw_kind is None:
        # Pre-Phase-2 legacy dynamic investigations omitted `kind` and carried `verdict`.
        if payload.get("verdict") in SUPPORTED_VERIFICATION_VERDICTS:
            kind = "investigation_report"
        else:
            raise UnsupportedReportSchemaError("Missing report kind discriminator.")
    elif isinstance(raw_kind, str) and raw_kind:
        kind = raw_kind
    else:
        raise UnsupportedReportSchemaError("Invalid report kind discriminator.")

    if raw_version is None:
        if kind in ("investigation_report", "revision_review"):
            version = 1
        else:
            raise UnsupportedReportSchemaError(f"Missing schema_version for report kind {kind!r}.")
    elif isinstance(raw_version, int) and not isinstance(raw_version, bool):
        version = raw_version
    else:
        raise UnsupportedReportSchemaError("schema_version must be an integer.")

    if (kind, version) not in SUPPORTED_KINDS:
        raise UnsupportedReportSchemaError(f"Unsupported report schema {(kind, version)!r}.")
    return kind, version


def adapt_audit_prototype(payload: Mapping[str, Any]) -> dict[str, Any]:
    """Adapt the prototype `kind='audit'` output into `application_audit` schema v1 shape."""
    findings = []
    for idx, item in enumerate(payload.get("findings") or [], 1):
        if not isinstance(item, Mapping):
            continue
        findings.append({
            "id": f"f-{idx:02d}",
            "rule_id": "CFG-ENV-FILE",
            "rule_version": "1.0",
            "severity": "informational",
            "confidence": "high",
            "path": str(item.get("path", "")),
            "line_start": None,
            "line_end": None,
            "evidence_ids": [f"e-{idx:02d}"],
            "title": str(item.get("title", "Environment file included in source snapshot")),
            "observation": f"Environment filename `{item.get('path', '')}` was included in the inspected snapshot.",
            "impact": "Operational environment files frequently contain runtime configuration or credentials.",
            "remediation": str(item.get("next_action", "Remove operational .env files from shared snapshots.")),
            "limitation": "A filename alone does not prove secret values were present.",
        })

    return {
        "schema_version": 1,
        "kind": "application_audit",
        "source": {
            "kind": "archive",
            "content_digest": payload.get("source_digest"),
            "digest_version": "legacy-v1",
        },
        "stacks": list(payload.get("stacks") or []),
        "manifests": list(payload.get("manifests") or []),
        "lockfiles": list(payload.get("lockfiles") or []),
        "findings": findings,
        "checks": [
            {
                "rule_id": "CFG-ENV-FILE",
                "status": "assessed",
                "reason": "Adapted from legacy repository audit prototype.",
            }
        ],
        "coverage": dict(payload.get("coverage") or {}),
    }


def normalize_result(payload: Mapping[str, Any]) -> dict[str, Any]:
    """Dispatch on (kind, schema_version) and preserve historical verdict semantics."""
    kind, version = dispatch_kind_version(payload)
    if kind == "audit":
        adapted = adapt_audit_prototype(payload)
        return {
            "kind": "application_audit",
            "schema_version": 1,
            "workflow": "audit",
            "verdict": None,
            "adapted_from": ("audit", version),
            "payload": adapted,
        }
    if kind == "application_audit":
        return {
            "kind": "application_audit",
            "schema_version": version,
            "workflow": "audit",
            "verdict": None,
            "payload": dict(payload),
        }
    if kind == "claim_review":
        verdict = payload.get("verdict")
        if verdict not in SUPPORTED_CLAIM_VERDICTS:
            raise UnsupportedReportSchemaError(f"Invalid claim_review verdict {verdict!r}.")
        return {
            "kind": "claim_review",
            "schema_version": version,
            "workflow": "verification",
            "verdict": verdict,
            "payload": dict(payload),
        }
    if kind == "revision_review":
        return {
            "kind": "revision_review",
            "schema_version": version,
            "workflow": "verification",
            "verdict": str(payload.get("verdict") or "inconclusive"),
            "payload": dict(payload),
        }
    # investigation_report v1: retain `not_reproduced` cleanly (never rename to `contradicted`).
    return {
        "kind": "investigation_report",
        "schema_version": version,
        "workflow": "verification",
        "verdict": str(payload.get("verdict") or "inconclusive"),
        "payload": dict(payload),
    }

