"""Revision-bound evidence imported from the authenticated web gateway."""
import re


def revision_report(data):
    if not isinstance(data, dict):
        raise ValueError("Expected a review object.")
    claim = data.get("claim")
    repo, commit = data.get("repository"), data.get("commit")
    if not isinstance(claim, str) or not 1 <= len(claim.strip()) <= 20000:
        raise ValueError("Enter a claim of up to 20,000 characters.")
    if not isinstance(repo, str) or not re.fullmatch(r"[\w.-]+/[\w.-]+", repo) or len(repo) > 200:
        raise ValueError("Invalid repository.")
    if not isinstance(commit, str) or not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Invalid commit.")
    checks = data.get("checks")
    total = data.get("total_checks")
    if not isinstance(checks, list) or len(checks) > 100 or type(total) is not int or total < len(checks):
        raise ValueError("Invalid check results.")
    records = []
    for check in checks:
        if (not isinstance(check, dict) or type(check.get("id")) is not int or
            not isinstance(check.get("name"), str) or len(check["name"]) > 160 or
            not isinstance(check.get("outcome"), str) or len(check["outcome"]) > 40):
            raise ValueError("Invalid check record.")
        records.append({k:check[k] for k in ("id","name","outcome")})
    return {"schema_version":2, "kind":"revision_review", "verdict":"inconclusive",
            "claim":claim.strip(), "repository":repo, "commit":commit, "checks":records,
            "total_checks":total, "summary":"Review whether the recorded checks cover the reported conditions."}
