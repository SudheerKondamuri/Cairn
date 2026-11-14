# Cairn fixture applications

## Live microVM CWE-78 fixtures
The four legacy CWE-78 applications are deliberately tiny, local-only standard-library HTTP fixtures (`Pattern A` uses `host` in `/diagnose`, and `Pattern B` uses `filename` in `/convert`), each with vulnerable and patched variants using zero guest dependencies so Celesto outbound networking stays off. They must run only inside a disposable Celesto sandbox or isolated test process.

## Static application audit and claim-review fixtures
- `audit_vulnerable_flask/`: Flask sample with operational `.env` artifact (`CFG-ENV-FILE`) and `SESSION_COOKIE_SECURE = False` (`SRC-FLASK-COOKIE`).
- `audit_clean_flask/`: Clean Flask opposite yielding zero findings across all assessed checks.
- `audit_ambiguous_syntax/`: Flask module with non-literal env lookup and a syntax error (`broken_module.py`) triggering `partial` coverage with zero false positives.
- `audit_express_vulnerable/`, `audit_express_clean/`, and `audit_express_spread/`: Express `express-session` JS/TS fixtures covering `SRC-EXPRESS-COOKIE` literals and dynamic spread ambiguities.
- `audit_tls_and_keys/`: `requests` (`verify=False`/`True`/dynamic) in application vs `tests/` paths (`CFG-TLS-VERIFY`), synthetic dummy PEM header only (`CFG-KEY-MATERIAL` with placeholder text), and `requirements.txt`/`package-lock.json` exact pins vs skipped unpinned/local specs (`DEP-ADVISORY`).
