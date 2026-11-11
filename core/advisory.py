"""Bounded exact-version dependency advisory adapter (offline catalog, cache, optional OSV)."""

from __future__ import annotations

import copy
import json
import os
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from core.static_analyzer import CONFIDENCE_ORDER, MAX_PERSISTED_FINDINGS, SEVERITY_ORDER, compute_finding_fingerprint

OSV_QUERY_URL = "https://api.osv.dev/v1/query"
DEFAULT_FRESHNESS_DAYS = 7
MAX_OSV_RESPONSE_BYTES = 512 * 1024


class AdvisoryLookupError(RuntimeError):
    """Raised when live OSV query fails safely without erasing static findings."""


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args):
        return None


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts or not isinstance(ts, str):
        return None
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _is_fresh(retrieved_at: datetime | None, *, freshness_days: int, now: datetime) -> bool:
    if retrieved_at is None:
        return False
    if retrieved_at.tzinfo is None:
        retrieved_at = retrieved_at.replace(tzinfo=timezone.utc)
    return (now - retrieved_at) <= timedelta(days=freshness_days)


def load_operator_catalog(
    catalog_path: str | Path | None,
    *,
    freshness_days: int = DEFAULT_FRESHNESS_DAYS,
    now: datetime | None = None,
) -> tuple[dict[tuple[str, str, str], list[dict[str, Any]]], datetime | None, bool]:
    """Load an operator-provisioned exact-version JSON catalog if present and valid."""
    if not catalog_path:
        return {}, None, False
    path = Path(catalog_path)
    if not path.is_file():
        return {}, None, False
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}, None, False
    generated_at = _parse_iso(doc.get("generated_at"))
    now_dt = now or _utcnow()
    if not _is_fresh(generated_at, freshness_days=freshness_days, now=now_dt):
        return {}, generated_at, False

    entries: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for item in doc.get("entries") or []:
        if not isinstance(item, dict):
            continue
        eco = str(item.get("ecosystem") or "")
        name = str(item.get("name") or "")
        ver = str(item.get("version") or "")
        advs = [a for a in (item.get("advisories") or []) if isinstance(a, dict) and a.get("id")]
        if eco in ("npm", "PyPI") and name and ver:
            entries[(eco, name, ver)] = advs
    return entries, generated_at, True


def query_osv_single(
    ecosystem: str,
    package_name: str,
    version: str,
    *,
    timeout_s: float = 8.0,
) -> list[dict[str, Any]]:
    """Query OSV for one exact (ecosystem, package, version) tuple over HTTPS."""
    payload = json.dumps(
        {
            "package": {"ecosystem": ecosystem, "name": package_name},
            "version": version,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        OSV_QUERY_URL,
        data=payload,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Cairn-Advisory-Adapter/1.0",
        },
    )
    opener = urllib.request.build_opener(_NoRedirect)
    try:
        with opener.open(req, timeout=timeout_s) as resp:
            if getattr(resp, "status", 200) != 200:
                raise AdvisoryLookupError(f"OSV HTTP {getattr(resp, 'status', 0)}")
            raw = resp.read(MAX_OSV_RESPONSE_BYTES + 1)
            if len(raw) > MAX_OSV_RESPONSE_BYTES:
                raise AdvisoryLookupError("OSV response exceeded bounded byte limit.")
            body = json.loads(raw.decode("utf-8"))
    except (OSError, TimeoutError, urllib.error.URLError, json.JSONDecodeError) as exc:
        raise AdvisoryLookupError(f"OSV request failed ({type(exc).__name__}).") from exc

    normalized: list[dict[str, Any]] = []
    for vuln in body.get("vulns") or []:
        if not isinstance(vuln, dict) or not vuln.get("id"):
            continue
        fixed_versions: list[str] = []
        for aff in vuln.get("affected") or []:
            if not isinstance(aff, dict):
                continue
            for rng in aff.get("ranges") or []:
                for evt in (rng.get("events") or []) if isinstance(rng, dict) else []:
                    if isinstance(evt, dict) and isinstance(evt.get("fixed"), str):
                        fixed_versions.append(evt["fixed"])
        normalized.append(
            {
                "id": str(vuln["id"]),
                "summary": str(vuln.get("summary") or vuln.get("details") or "Published package vulnerability advisory.")[:280],
                "severity": _map_osv_severity(vuln),
                "fixed_versions": sorted(set(fixed_versions)),
            }
        )
    return normalized


def _map_osv_severity(vuln: dict[str, Any]) -> str:
    db_spec = vuln.get("database_specific")
    if isinstance(db_spec, dict):
        sev = str(db_spec.get("severity") or "").lower()
        if sev in ("critical", "high"):
            return "high"
        if sev in ("moderate", "medium"):
            return "medium"
        if sev == "low":
            return "low"
    return "medium"


def enrich_audit_with_advisories(
    report: dict[str, Any],
    *,
    store: Any | None = None,
    account_id: str = "acct-local",
    osv_consent: bool = False,
    catalog_path: str | Path | None = None,
    freshness_days: int | None = None,
    fetcher: Callable[[str, str, str], list[dict[str, Any]]] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Run DEP-ADVISORY enrichment on the coordinator after isolated static analysis.

    Failures or missing caches never discard static source findings; DEP-ADVISORY
    coverage accurately records assessed, partial, or skipped state.
    """
    out = copy.deepcopy(report)
    now_dt = now or _utcnow()
    fresh_days = freshness_days if freshness_days is not None else max(
        1, int(os.getenv("CAIRN_ADVISORY_FRESHNESS_DAYS", str(DEFAULT_FRESHNESS_DAYS)))
    )
    cat_path = catalog_path if catalog_path is not None else os.getenv("CAIRN_ADVISORY_CATALOG_PATH", "")
    catalog, cat_ts, cat_fresh = load_operator_catalog(cat_path, freshness_days=fresh_days, now=now_dt)

    pinned: list[dict[str, Any]] = list((out.get("inventory") or {}).get("pinned_dependencies") or [])
    skipped_deps: list[dict[str, Any]] = list((out.get("inventory") or {}).get("skipped_dependencies") or [])
    findings: list[dict[str, Any]] = list(out.get("findings") or [])
    evidence: list[dict[str, Any]] = list(out.get("evidence_catalog") or [])
    project_key = str((out.get("source") or {}).get("project_key") or "default")
    query_fn = fetcher or query_osv_single

    if not pinned:
        _set_dep_check(
            out,
            status="skipped",
            reason=(
                "No supported exact npm package-lock v2/v3 or PyPI == pins found"
                + (f" ({len(skipped_deps)} unpinned/local entries skipped)." if skipped_deps else ".")
            ),
            examined=0,
            skipped=len(skipped_deps),
        )
        out["coverage"]["advisory_freshness"] = {
            "status": "not_applicable",
            "reason": "No exact-version pins present to consult.",
            "freshness_days": fresh_days,
        }
        return _recompute_summary(out)

    assessed_count = 0
    unassessed_count = 0
    lookup_errors = 0
    latest_consulted: datetime | None = cat_ts if cat_fresh else None
    sources_used: set[str] = set()

    for dep in pinned:
        eco = str(dep["ecosystem"])
        name = str(dep["name"])
        ver = str(dep["version"])
        manifest = str(dep["manifest"])
        advisories: list[dict[str, Any]] | None = None
        consulted_at: datetime | None = None
        source_kind = ""

        # 1. Check account-scoped dated cache
        if store is not None and hasattr(store, "get_advisory_cache"):
            cached = store.get_advisory_cache(account_id, eco, name, ver)
            if cached and _is_fresh(cached.get("retrieved_at"), freshness_days=fresh_days, now=now_dt):
                advisories = list(cached.get("advisories") or [])
                consulted_at = cached.get("retrieved_at")
                source_kind = str(cached.get("source_kind") or "osv_live")

        # 2. Check operator offline catalog
        if advisories is None and cat_fresh and (eco, name, ver) in catalog:
            advisories = list(catalog[(eco, name, ver)])
            consulted_at = cat_ts
            source_kind = "operator_catalog"

        # 3. Optional per-run consented live OSV query
        if advisories is None and osv_consent:
            try:
                advisories = query_fn(eco, name, ver)
                consulted_at = now_dt
                source_kind = "osv_live"
                if store is not None and hasattr(store, "upsert_advisory_cache"):
                    try:
                        store.upsert_advisory_cache(
                            account_id,
                            eco,
                            name,
                            ver,
                            "osv_live",
                            advisories,
                            retrieved_at=now_dt,
                        )
                    except TypeError:
                        store.upsert_advisory_cache(account_id, eco, name, ver, "osv_live", advisories)
            except Exception:
                lookup_errors += 1
                unassessed_count += 1
                continue

        if advisories is None:
            unassessed_count += 1
            continue

        assessed_count += 1
        sources_used.add(source_kind)
        if consulted_at and (latest_consulted is None or consulted_at > latest_consulted):
            latest_consulted = consulted_at

        for adv in advisories:
            adv_id = str(adv["id"])
            fixed = list(adv.get("fixed_versions") or [])
            sev = str(adv.get("severity") or "medium")
            if sev not in SEVERITY_ORDER:
                sev = "medium"
            ev_id = f"e-{len(evidence) + 1:02d}"
            consult_date = consulted_at.date().isoformat() if consulted_at else now_dt.date().isoformat()
            fix_text = f" Published fix versions: {', '.join(fixed[:4])}." if fixed else ""
            _, fp = compute_finding_fingerprint(
                rule_id="DEP-ADVISORY",
                rule_version="1.0",
                project_key=project_key,
                path=manifest,
                symbol=f"{eco}:{name}=={ver}",
                discriminator=adv_id,
            )
            evidence.append(
                {
                    "id": ev_id,
                    "type": "dependency_advisory",
                    "rule_id": "DEP-ADVISORY",
                    "ecosystem": eco,
                    "package": name,
                    "version": ver,
                    "advisory_id": adv_id,
                    "consulted_date": consult_date,
                    "source_kind": source_kind,
                    "fixed_versions": fixed,
                    "path": manifest,
                    "line_start": None,
                    "line_end": None,
                    "observation": f"{eco} package `{name}` pinned at `{ver}` matches advisory `{adv_id}` (consulted {consult_date}).",
                    "excerpt": None,
                    "redacted": True,
                    "shareable": True,
                }
            )
            findings.append(
                {
                    "id": f"f-{len(findings) + 1:02d}",
                    "fingerprint": fp,
                    "fingerprint_version": 1,
                    "rule_id": "DEP-ADVISORY",
                    "rule_version": "1.0",
                    "title": f"Known advisory {adv_id} for {name} ({ver})",
                    "severity": sev,
                    "confidence": "high",
                    "path": manifest,
                    "line_start": None,
                    "line_end": None,
                    "evidence_ids": [ev_id],
                    "observation": f"{manifest} pins `{name}` to `{ver}` ({eco}), matching `{adv_id}` (consulted {consult_date} via {source_kind}). {adv.get('summary', '')}".strip(),
                    "impact": "Using a dependency release with a known vulnerability advisory can expose the application if reachable.",
                    "limitation": "Exact lockfile/pin match establishes presence of the dependency version, not runtime reachability of the vulnerable code path.",
                    "remediation": f"Upgrade `{name}` away from `{ver}` and regenerate the lockfile.{fix_text}",
                }
            )

    findings.sort(
        key=lambda f: (
            SEVERITY_ORDER.get(f["severity"], 9),
            CONFIDENCE_ORDER.get(f["confidence"], 9),
            f["rule_id"],
            f["path"],
            f["line_start"] or 0,
        )
    )
    if len(findings) > MAX_PERSISTED_FINDINGS:
        omitted = len(findings) - MAX_PERSISTED_FINDINGS
        findings = findings[:MAX_PERSISTED_FINDINGS]
        out["coverage"]["limits"]["omitted_findings_count"] = omitted
        out["coverage"]["limits"]["truncated"] = True
    for idx, item in enumerate(findings, 1):
        item["id"] = f"f-{idx:02d}"

    out["findings"] = findings
    out["evidence_catalog"] = evidence

    if assessed_count == 0 and lookup_errors > 0:
        status = "failed"
        reason = f"OSV advisory lookup failed on {lookup_errors} pinned package(s); static findings retained."
        fresh_status = "lookup_failed"
    elif assessed_count == 0:
        status = "skipped"
        reason = f"{unassessed_count} pinned package(s) left unassessed (no fresh cache/catalog within {fresh_days}d and per-run OSV consent off)."
        fresh_status = "unassessed"
    elif unassessed_count > 0 or skipped_deps or lookup_errors > 0:
        status = "partial"
        reason = f"Checked {assessed_count} pinned package(s); {unassessed_count} pin(s) unavailable/failed and {len(skipped_deps)} non-exact entries skipped."
        fresh_status = "partial"
    else:
        status = "assessed"
        reason = f"Checked all {assessed_count} exact dependency pin(s) against {' + '.join(sorted(sources_used))}."
        fresh_status = "fresh"

    _set_dep_check(out, status=status, reason=reason, examined=assessed_count, skipped=unassessed_count + len(skipped_deps))
    out["coverage"]["advisory_freshness"] = {
        "status": fresh_status,
        "consulted_at": latest_consulted.isoformat() if latest_consulted else None,
        "freshness_days": fresh_days,
        "assessed_pins": assessed_count,
        "unassessed_pins": unassessed_count,
        "skipped_non_exact": len(skipped_deps),
        "sources": sorted(sources_used),
    }
    return _recompute_summary(out)


def _set_dep_check(out: dict[str, Any], *, status: str, reason: str, examined: int, skipped: int) -> None:
    checks = list(out.get("checks") or [])
    for chk in checks:
        if chk.get("rule_id") == "DEP-ADVISORY":
            chk.update(
                {
                    "status": status,
                    "reason": reason,
                    "files_examined": examined,
                    "files_skipped": skipped,
                }
            )
            return
    checks.append(
        {
            "rule_id": "DEP-ADVISORY",
            "rule_version": "1.0",
            "status": status,
            "reason": reason,
            "files_examined": examined,
            "files_skipped": skipped,
        }
    )
    out["checks"] = checks


def _recompute_summary(out: dict[str, Any]) -> dict[str, Any]:
    checks = list(out.get("checks") or [])
    findings = list(out.get("findings") or [])
    applicable = [c for c in checks if c.get("status") in ("assessed", "partial")]
    if findings:
        f_word = "finding" if len(findings) == 1 else "findings"
        c_word = "check" if len(applicable) == 1 else "checks"
        out["coverage"]["headline"] = f"{len(findings)} {f_word} in {len(applicable)} assessed {c_word}"
        out["coverage"]["outcome"] = "findings_present"
    elif applicable:
        out["coverage"]["headline"] = "No findings in the assessed checks"
        out["coverage"]["outcome"] = "no_findings_in_assessed_checks"
    else:
        out["coverage"]["headline"] = "No supported checks applied"
        out["coverage"]["outcome"] = "no_supported_checks_applied"
    return out

