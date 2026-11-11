"""Detailed, human-readable reports for one Cairn investigation."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Mapping


def build_investigation_report(
    *,
    investigation_id: str,
    spec: Mapping[str, Any],
    finding: Mapping[str, Any] | None,
    lifecycle: Mapping[str, Any] | None = None,
    dependencies: Mapping[str, Any] | None = None,
    error: str | None = None,
) -> dict[str, Any]:
    """Build a report whose status is evidence-backed rather than model-only."""

    finding = dict(finding or {})
    proposal = dict(finding.get("proposal") or {})
    verdict = str(finding.get("verdict") or "inconclusive")
    attempts = list(finding.get("attempts") or [])
    inspections = list(finding.get("inspections") or [])
    independent = finding.get("independent_recheck")
    positive_observation = any(isinstance(a, Mapping) and a.get("marker_detected") is True for a in attempts)
    if verdict == "verified" and (not positive_observation or _recheck_status(independent) != "confirmed"):
        verdict = "inconclusive"
    elif verdict == "not_reproduced" and (not attempts or positive_observation or error):
        verdict = "inconclusive"
    elif verdict not in ("verified", "not_reproduced", "inconclusive"):
        verdict = "inconclusive"
    source_hash = finding.get("source_hash") or ((lifecycle or {}).get("subject_manifest") or {}).get("source_hash")
    summary, why, remediation, next_action = _explanation(
        verdict=verdict,
        finding=finding,
        error=error,
    )

    subject: dict[str, Any] = {
        "source_hash": source_hash,
        "working_directory": spec.get("working_directory", "."),
        "port": spec.get("port"),
    }
    for key in ("repository", "commit", "ref"):
        if spec.get(key):
            subject[key] = spec[key]

    return {
        "schema_version": 1,
        "investigation_id": investigation_id,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "verdict": verdict,
        "summary": summary,
        "claim": {
            "report": spec.get("report", ""),
            "subject_type": spec.get("subject_type"),
            "runtime": spec.get("runtime"),
        },
        "subject": subject,
        "evidence": {
            "source_hash": source_hash,
            "request": {
                key: proposal.get(key)
                for key in ("path", "param_name", "param_value")
                if key in proposal
            },
            "agent_rationale": proposal.get("rationale"),
            "attempts": attempts,
            "inspections": inspections,
            "independent_recheck": independent,
        },
        "explanation": {
            "why": why,
            "remediation": remediation,
            "next_action": next_action,
        },
        "dependencies": dict(dependencies or {}),
        "lifecycle": dict(lifecycle or {}),
        "error": error,
    }


def render_markdown(report: Mapping[str, Any]) -> str:
    """Render the stable report fields into a ticket-friendly Markdown report."""

    evidence = report.get("evidence") or {}
    explanation = report.get("explanation") or {}
    request = evidence.get("request") or {}
    subject = report.get("subject") or {}
    lines = [
        f"# Cairn investigation `{report.get('investigation_id', 'unknown')}`",
        "",
        f"**Verdict:** `{report.get('verdict', 'inconclusive')}`",
        "",
        str(report.get("summary", "")),
        "",
        "## Claim",
        "",
        str((report.get("claim") or {}).get("report", "")),
        "",
        "## Evidence",
        "",
        *( [f"- Repository: `{subject['repository']}`"] if subject.get("repository") else [] ),
        *( [f"- Commit: `{subject['commit']}`"] if subject.get("commit") else [] ),
        f"- Source hash: `{evidence.get('source_hash') or 'unavailable'}`",
        f"- Route: `{request.get('path', 'not recorded')}`",
        f"- Parameter: `{request.get('param_name', 'not recorded')}`",
        f"- Attempts: `{len(evidence.get('attempts') or [])}`",
        f"- Independent recheck: `{_recheck_status(evidence.get('independent_recheck'))}`",
        f"- Agent evidence rationale: {evidence.get('agent_rationale') or 'not provided'}",
        "",
        "## Why",
        "",
    ]
    lines.extend(f"- {item}" for item in explanation.get("why", []))
    lines.extend(["", "## Remediation", ""])
    lines.extend(f"- {item}" for item in explanation.get("remediation", []))
    lines.extend(["", "## Next action", "", str(explanation.get("next_action", "")), ""])
    dependencies = report.get("dependencies") or {}
    lines.extend(
        [
            "## Dependencies",
            "",
            f"- Mode: `{dependencies.get('mode', 'not recorded')}`",
            f"- Installation events: `{len(dependencies.get('events') or [])}`",
            "",
            "## Cleanup",
            "",
            f"- Sandbox deleted: `{(report.get('lifecycle') or {}).get('sandbox_deleted', False)}`",
            "",
        ]
    )
    if report.get("error"):
        lines.extend(["## Error", "", f"`{report['error']}`", ""])
    return "\n".join(lines)


def _explanation(
    *, verdict: str, finding: Mapping[str, Any], error: str | None
) -> tuple[str, list[str], list[str], str]:
    attempts = finding.get("attempts") or []
    if verdict == "verified":
        return (
            "The reported behavior was reproduced and confirmed by an independent control-plane recheck.",
            [
                "At least one investigation request produced marker evidence.",
                "The control plane constructed a fresh independent request and observed its marker.",
            ],
            [
                "Review the source location identified in the evidence.",
                "Replace shell composition with an argument vector or a safe library API.",
                "Validate attacker-controlled input before invoking operating-system functionality.",
            ],
            "Open a remediation ticket with the source hash and reproduction recipe.",
        )
    if verdict == "not_reproduced":
        why = ["No marker was observed under the recorded conditions."]
        missing = [a for a in attempts if isinstance(a, Mapping) and a.get("status") == 404]
        if missing:
            why.append(f"{len(missing)} of {len(attempts)} recorded requests returned HTTP 404.")
        return (
            "The reported behavior was not reproduced under the recorded conditions.",
            why,
            ["Compare the tested revision, route and runtime with the submitted claim."],
            "Review coverage before closing the finding.",
        )
    return (
        "The available evidence does not settle the submitted claim.",
        [error or "The record lacks sufficient observations for a conclusive verdict."],
        ["Identify missing evidence or environment details in the activity log."],
        "Review the evidence gap before making a release decision.",
    )


def _recheck_status(value: object) -> str:
    if not isinstance(value, Mapping):
        return "not requested"
    if value.get("marker_detected") is True and value.get("request_constructed_by") == "control_plane":
        return "confirmed"
    return "not confirmed"
