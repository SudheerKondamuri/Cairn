"""Deterministic same-project audit revision comparison (`compare-v1`).

Matches findings across two immutable `application_audit` snapshots using
stable finding fingerprints while separating coverage regressions from genuine
improvements so parser failures or skipped checks are never labeled fixed.
"""

from __future__ import annotations

from typing import Any

COMPARISON_ALGORITHM_VERSION = "compare-v1"


_ARTIFACT_REMOVAL_RULES = frozenset({"CFG-ENV-FILE", "CFG-KEY-MATERIAL"})
_UNSCOPED_PROJECT_PREFIXES = ("arc_unscoped:",)
_UNSCOPED_PROJECT_KEYS = frozenset({"", "arc:default"})


def _is_unscoped_project_key(key: str) -> bool:
    return key in _UNSCOPED_PROJECT_KEYS or any(key.startswith(p) for p in _UNSCOPED_PROJECT_PREFIXES)


def _project_identity(audit: dict[str, Any]) -> tuple[str, str]:
    src = audit.get("source") or {}
    if src.get("project_id"):
        pid = str(src["project_id"]).strip()
        return f"prj:{pid}", str(src.get("display_name") or src.get("repository") or pid)
    if src.get("repository_id"):
        return f"gh_id:{src['repository_id']}", src.get("repository") or src.get("display_name") or "GitHub repository"
    if src.get("project_key"):
        pk = str(src["project_key"]).strip()
        return pk, str(src.get("display_name") or src.get("repository") or pk)
    repo = src.get("repository")
    if repo:
        return f"gh_name:{repo}", str(repo)
    return str(src.get("display_name") or "").strip(), str(src.get("display_name") or "Archive")


def compare_audits(
    baseline: dict[str, Any],
    candidate: dict[str, Any],
    *,
    baseline_id: str,
    candidate_id: str,
    baseline_triage: list[dict[str, Any]] | None = None,
    candidate_triage: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Compare baseline and candidate immutable `application_audit` results."""

    if baseline.get("kind") != "application_audit" or candidate.get("kind") != "application_audit":
        return _incompatible_result(
            baseline_id=baseline_id,
            candidate_id=candidate_id,
            baseline=baseline,
            candidate=candidate,
            reason="Both compared runs must be completed application audits.",
        )

    b_key, b_label = _project_identity(baseline)
    c_key, c_label = _project_identity(candidate)
    if _is_unscoped_project_key(b_key) or _is_unscoped_project_key(c_key):
        return _incompatible_result(
            baseline_id=baseline_id,
            candidate_id=candidate_id,
            baseline=baseline,
            candidate=candidate,
            reason=(
                "Cannot compare unnamed archive uploads without a shared project identity. "
                "Assign both snapshots to the same Cairn project or repository to enable revision comparison."
            ),
        )
    if b_key != c_key:
        return _incompatible_result(
            baseline_id=baseline_id,
            candidate_id=candidate_id,
            baseline=baseline,
            candidate=candidate,
            reason=(
                f"Cannot compare audits from different projects (`{b_label}` vs `{c_label}`). "
                "Supply a matching repository or named Cairn project."
            ),
        )

    b_src = baseline.get("source") or {}
    c_src = candidate.get("source") or {}
    b_digest_ver = b_src.get("digest_version")
    c_digest_ver = c_src.get("digest_version")
    if b_digest_ver != c_digest_ver:
        return _incompatible_result(
            baseline_id=baseline_id,
            candidate_id=candidate_id,
            baseline=baseline,
            candidate=candidate,
            reason=f"Source digest versions differ ({b_digest_ver} vs {c_digest_ver}); comparison is disabled.",
        )

    b_prof = (baseline.get("analyzer") or {}).get("rule_profile_version")
    c_prof = (candidate.get("analyzer") or {}).get("rule_profile_version")
    if b_prof != c_prof:
        return _incompatible_result(
            baseline_id=baseline_id,
            candidate_id=candidate_id,
            baseline=baseline,
            candidate=candidate,
            reason=f"Rule profile versions differ ({b_prof} vs {c_prof}); comparison is disabled.",
        )

    b_checks = {c["rule_id"]: c for c in (baseline.get("checks") or []) if isinstance(c, dict) and c.get("rule_id")}
    c_checks = {c["rule_id"]: c for c in (candidate.get("checks") or []) if isinstance(c, dict) and c.get("rule_id")}
    all_rules = sorted(set(b_checks) | set(c_checks))

    coverage_changes: list[dict[str, Any]] = []
    has_regression = False
    for rid in all_rules:
        b_chk = b_checks.get(rid) or {}
        c_chk = c_checks.get(rid) or {}
        bs = b_chk.get("status", "missing")
        cs = c_chk.get("status", "missing")
        bf = b_chk.get("files_examined", 0)
        cf = c_chk.get("files_examined", 0)
        bv = b_chk.get("rule_version")
        cv = c_chk.get("rule_version")
        version_changed = bool(bv and cv and bv != cv)
        regression = (
            (bs in ("assessed", "partial") and cs in ("failed", "skipped", "missing"))
            or (bs == "assessed" and cs == "partial")
            or version_changed
        )
        if regression:
            has_regression = True
        if bs != cs or bf != cf or version_changed:
            coverage_changes.append(
                {
                    "rule_id": rid,
                    "baseline_status": bs,
                    "candidate_status": cs,
                    "baseline_files_examined": bf,
                    "candidate_files_examined": cf,
                    "baseline_rule_version": bv,
                    "candidate_rule_version": cv,
                    "regression": regression,
                }
            )

    b_triage_map = {str(t["finding_id"]): t for t in (baseline_triage or []) if isinstance(t, dict)}
    c_triage_map = {str(t["finding_id"]): t for t in (candidate_triage or []) if isinstance(t, dict)}

    b_findings = [f for f in (baseline.get("findings") or []) if isinstance(f, dict)]
    c_findings = [f for f in (candidate.get("findings") or []) if isinstance(f, dict)]

    # Group findings by (fingerprint_version, fingerprint) in both revisions
    b_by_fp: dict[tuple[int, str], list[dict[str, Any]]] = {}
    for item in b_findings:
        key = (int(item.get("fingerprint_version") or 1), str(item.get("fingerprint") or ""))
        b_by_fp.setdefault(key, []).append(item)

    c_by_fp: dict[tuple[int, str], list[dict[str, Any]]] = {}
    for item in c_findings:
        key = (int(item.get("fingerprint_version") or 1), str(item.get("fingerprint") or ""))
        c_by_fp.setdefault(key, []).append(item)

    c_parser_failed_paths = {
        pf.get("path")
        for pf in ((candidate.get("coverage") or {}).get("parser_failures") or [])
        if isinstance(pf, dict)
    }
    c_inventory = candidate.get("inventory") or {}
    c_oversized_paths = {
        ov.get("path")
        for ov in (c_inventory.get("oversized_skipped_files") or [])
        if isinstance(ov, dict)
    }
    raw_included_paths = c_inventory.get("included_paths")
    c_has_included_inventory = isinstance(raw_included_paths, list)
    c_included_paths = {str(p) for p in (raw_included_paths or []) if isinstance(p, str)}

    items: list[dict[str, Any]] = []

    # Process candidate findings -> new or still_observed
    for fp_key, c_list in sorted(c_by_fp.items(), key=lambda kv: (kv[1][0].get("id", ""), kv[0][1])):
        b_list = b_by_fp.get(fp_key, [])
        for idx, cf in enumerate(c_list):
            bf = b_list[idx] if idx < len(b_list) else None
            c_state = c_triage_map.get(str(cf.get("id")))
            b_state = b_triage_map.get(str(bf.get("id"))) if bf else None
            if bf is not None:
                items.append(
                    {
                        "category": "still_observed",
                        "fingerprint": fp_key[1],
                        "fingerprint_version": fp_key[0],
                        "rule_id": cf.get("rule_id"),
                        "severity": cf.get("severity"),
                        "title": cf.get("title"),
                        "path": cf.get("path"),
                        "baseline_finding_id": bf.get("id"),
                        "candidate_finding_id": cf.get("id"),
                        "baseline_line_start": bf.get("line_start"),
                        "candidate_line_start": cf.get("line_start"),
                        "triage_state": (c_state or {}).get("triage_state", "open"),
                        "baseline_triage_state": (b_state or {}).get("triage_state", "open"),
                        "reason": "Fingerprint matches an active finding from the baseline revision.",
                    }
                )
            else:
                items.append(
                    {
                        "category": "new",
                        "fingerprint": fp_key[1],
                        "fingerprint_version": fp_key[0],
                        "rule_id": cf.get("rule_id"),
                        "severity": cf.get("severity"),
                        "title": cf.get("title"),
                        "path": cf.get("path"),
                        "baseline_finding_id": None,
                        "candidate_finding_id": cf.get("id"),
                        "baseline_line_start": None,
                        "candidate_line_start": cf.get("line_start"),
                        "triage_state": (c_state or {}).get("triage_state", "open"),
                        "baseline_triage_state": None,
                        "reason": "Observed in candidate revision without a matching baseline finding.",
                    }
                )

    # Process remaining unmatched baseline findings -> no_longer_observed OR cannot_compare
    for fp_key, b_list in sorted(b_by_fp.items(), key=lambda kv: (kv[1][0].get("id", ""), kv[0][1])):
        c_list = c_by_fp.get(fp_key, [])
        if len(b_list) <= len(c_list):
            continue
        for bf in b_list[len(c_list) :]:
            rid = str(bf.get("rule_id") or "")
            path = str(bf.get("path") or "")
            base_chk = b_checks.get(rid) or {}
            cand_chk = c_checks.get(rid) or {}
            cand_status = cand_chk.get("status", "missing")
            base_ver = base_chk.get("rule_version") or bf.get("rule_version")
            cand_ver = cand_chk.get("rule_version")
            b_state = b_triage_map.get(str(bf.get("id")))
            if cand_status in ("failed", "skipped", "missing"):
                cat = "cannot_compare"
                reason = f"Rule `{rid}` was `{cand_status}` on the candidate revision, so absence cannot establish remediation."
            elif base_ver and cand_ver and base_ver != cand_ver:
                cat = "cannot_compare"
                reason = (
                    f"Rule `{rid}` version changed from `{base_ver}` to `{cand_ver}` between revisions, "
                    "so absence cannot be compared automatically."
                )
            elif path in c_parser_failed_paths or path in c_oversized_paths:
                cat = "cannot_compare"
                reason = f"File `{path}` had a parser failure or size skip in the candidate revision."
            elif cand_status == "partial":
                cat = "cannot_compare"
                reason = f"Rule `{rid}` finished with partial coverage on the candidate revision (`{cand_chk.get('reason', '')}`)."
            elif (
                rid not in _ARTIFACT_REMOVAL_RULES
                and path
                and c_has_included_inventory
                and path not in c_included_paths
            ):
                cat = "cannot_compare"
                reason = (
                    f"File `{path}` is not present in the candidate snapshot (renamed, moved, or omitted), "
                    "so absence of the finding cannot confirm remediation."
                )
            else:
                cat = "no_longer_observed"
                reason = f"Rule `{rid}` completed cleanly on the candidate snapshot and did not emit this finding."

            items.append(
                {
                    "category": cat,
                    "fingerprint": fp_key[1],
                    "fingerprint_version": fp_key[0],
                    "rule_id": rid,
                    "severity": bf.get("severity"),
                    "title": bf.get("title"),
                    "path": path,
                    "baseline_finding_id": bf.get("id"),
                    "candidate_finding_id": None,
                    "baseline_line_start": bf.get("line_start"),
                    "candidate_line_start": None,
                    "triage_state": None,
                    "baseline_triage_state": (b_state or {}).get("triage_state", "open"),
                    "reason": reason,
                }
            )

    counts = {
        "new": sum(1 for i in items if i["category"] == "new"),
        "still_observed": sum(1 for i in items if i["category"] == "still_observed"),
        "no_longer_observed": sum(1 for i in items if i["category"] == "no_longer_observed"),
        "cannot_compare": sum(1 for i in items if i["category"] == "cannot_compare"),
    }

    return {
        "algorithm_version": COMPARISON_ALGORITHM_VERSION,
        "comparable": True,
        "compatibility": {
            "comparable": True,
            "project_key": c_key,
            "display_name": c_label,
            "digest_version": c_digest_ver,
            "rule_profile_version": c_prof,
            "coverage_regression": has_regression,
            "reason": (
                "Snapshots are compatible; note rule coverage regressions reported separately below."
                if has_regression
                else "Both snapshots share project identity, digest framing, and rule profile."
            ),
        },
        "baseline": {
            "investigation_id": baseline_id,
            "content_digest": b_src.get("content_digest"),
            "resolved_sha": b_src.get("resolved_sha"),
            "findings_count": len(b_findings),
        },
        "candidate": {
            "investigation_id": candidate_id,
            "content_digest": c_src.get("content_digest"),
            "resolved_sha": c_src.get("resolved_sha"),
            "findings_count": len(c_findings),
        },
        "counts": counts,
        "coverage_changes": coverage_changes,
        "items": items,
    }


def _incompatible_result(
    *,
    baseline_id: str,
    candidate_id: str,
    baseline: dict[str, Any],
    candidate: dict[str, Any],
    reason: str,
) -> dict[str, Any]:
    b_src = baseline.get("source") or {}
    c_src = candidate.get("source") or {}
    return {
        "algorithm_version": COMPARISON_ALGORITHM_VERSION,
        "comparable": False,
        "compatibility": {
            "comparable": False,
            "coverage_regression": False,
            "reason": reason,
        },
        "baseline": {
            "investigation_id": baseline_id,
            "content_digest": b_src.get("content_digest"),
            "resolved_sha": b_src.get("resolved_sha"),
            "findings_count": len(baseline.get("findings") or []),
        },
        "candidate": {
            "investigation_id": candidate_id,
            "content_digest": c_src.get("content_digest"),
            "resolved_sha": c_src.get("resolved_sha"),
            "findings_count": len(candidate.get("findings") or []),
        },
        "counts": {
            "new": 0,
            "still_observed": 0,
            "no_longer_observed": 0,
            "cannot_compare": len(baseline.get("findings") or []) + len(candidate.get("findings") or []),
        },
        "coverage_changes": [],
        "items": [],
    }

