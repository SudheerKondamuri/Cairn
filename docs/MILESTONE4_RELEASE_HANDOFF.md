# Cairn Release 1 — Milestone 4 Verification & Staging Handoff

This runbook documents the verified state of Cairn Release 1 (Milestones 1–4), exact reproducible verification commands, PostgreSQL migration/backup/restore/rollback procedures, staging secret requirements, and the honest verification boundary between what ran locally in this container versus what must run on a PostgreSQL/Docker staging host.

---

## 1. Verification Boundary Matrix

| Verification Layer | Status | Scope & Evidence |
| --- | --- | --- |
| **Pure-Python Domain & Release Integrity Tests** | **Independently Verified** | `python3 -m compileall -q core api scripts tests` (`exit 0`); `15/15` unit tests PASS (`tests/test_milestone3_auth_lifecycle.py` + `tests/test_milestone4_release_integrity.py`) covering static analysis, `cannot_compare` deleted-file safety, claim provenance/binding, archive traversal rejection, secret redaction, RFC 6238 TOTP/recovery crypto, mailer validation, migration ordering/idempotency, and `.env.example`/`docker-compose.yml` alignment. |
| **Frontend Static Quality, Unit Tests, Production Build & Dependency Audit** | **Independently Verified** | `npm --prefix frontend run typecheck` (`0` errors); `20/20` Node unit tests PASS (`frontend/tests/milestone1..4.test.ts`); `npm run lint` (`0` errors); `npm run build` standalone output (`frontend/.next/standalone/server.js`) builds cleanly; `npm --prefix frontend audit --omit=dev` reports `0` vulnerabilities. |
| **HTTP Security Headers & Legacy Redirects** | **Independently Verified** | Live `http://localhost:3000/api/health` returns `200 OK` with `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Content-Security-Policy`, and no `X-Powered-By`. `/operator/sign-in` → `/sign-in` and `/investigations/northstar-vulnerable` → `/examples/northstar-vulnerable` return `308 Permanent Redirect`. |
| **Browser Visual, Responsive & WCAG 2.2 AA Audit** | **Independently Verified** | Headless Chromium (`playwright-cli`) audited 9 routes (`/`, `/examples`, `/examples/northstar-vulnerable`, `/guide`, `/privacy`, `/sign-in`, `/forgot-password`, `/reset-password?token=...`, `/verify-email?token=...`) at `1440x900` and `390x844`: `18/18` HTTP `200`, `h1=1`, `skip=1`, `imgsNoAlt=0`, `unlabeledInputs=0`, `unnamedControls=0`, `overflow=0px`, `consoleErrors=0`, `failedRequests=0`, keyboard `Tab` focus order, mobile drawer `aria-expanded=true`, and `prefers-reduced-motion: reduce` verified. |
| **Historical Backend Test Suite (`tests/test_phase2..6*.py`)** | **Historical Evidence Only** | Passed on host Docker Compose prior to upstream commit `542c880`; not re-executed inside this container due to missing PostgreSQL/`flask`/`psycopg`/`pytest`. |
| **PostgreSQL Migrations (`001..009`), Backup/Restore, Rollback & Full `pytest` + Docker Compose Stack** | **Blocked by Container Infrastructure** | This container lacks Docker Engine, PostgreSQL, `pytest`, `flask`, `psycopg`, and `tree_sitter`. Must be executed on the staging/host machine using Section 2 & Section 3 below. |
| **Live External Providers (SMTP, GitHub/Google OAuth, GitHub App, Celesto Firecracker, LLM Q&A)** | **External Acceptance Pending** | Honest `unavailable` states verified locally; live credentials and end-to-end provider flows must be validated on staging with real secrets (Section 4). |

---

## 2. Reproducible Verification Commands

### A. Automated Release Harness (Works Anywhere; Expands Automatically on Staging)
```bash
bash scripts/verify_release.sh
```
This script runs:
1. `python3 -m compileall -q core api scripts tests`
2. `python3 -m unittest -v tests/test_milestone3_auth_lifecycle.py tests/test_milestone4_release_integrity.py`
3. `npm --prefix frontend run typecheck`
4. `npx --yes tsx --test frontend/tests/milestone1.test.ts frontend/tests/milestone2.test.ts frontend/tests/milestone3.test.ts frontend/tests/milestone4.test.ts`
5. `npm --prefix frontend run lint`
6. `NODE_ENV=production npm --prefix frontend run build` (verifying `frontend/.next/standalone/server.js`)
7. `npm --prefix frontend audit --omit=dev --audit-level=high` (read-only vulnerability check)
8. Conditionally runs `pytest -q` when `pytest` and `CAIRN_TEST_DATABASE_URL` (or `DATABASE_URL`) are present, and `docker compose config -q` when Docker is available.

### B. Full-Stack Staging Smoke Verification (Host with Docker & PostgreSQL)
```bash
# 1. Validate compose interpolation with your private .env
docker compose config -q

# 2. Boot core stack (ledger + api + web + maintenance + static-scanner + audit-worker)
docker compose up -d --build

# 3. Verify health endpoints
curl -fsS http://127.0.0.1:8080/health
curl -fsS http://127.0.0.1:3000/api/health

# 4. Run full backend pytest suite against an isolated test database
CAIRN_TEST_DATABASE_URL="postgresql://ledger:${POSTGRES_PASSWORD}@127.0.0.1:5432/ledger_test" \
  pytest -v

# 5. Optional: run Playwright E2E against staging/local stack
npm --prefix frontend run test:e2e
```

---

## 3. PostgreSQL Migration, Backup/Restore & Rollback Drill

All migrations (`migrations/001_accounts.sql` through `migrations/009_auth_lifecycle.sql`) are strictly ordered and idempotent (`CREATE TABLE/INDEX IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`).

### Forward Migration Drill (Isolated Database)
```bash
export DRILL_DB_URL="postgresql://ledger:${POSTGRES_PASSWORD}@127.0.0.1:5432/cairn_drill"
createdb -h 127.0.0.1 -U ledger cairn_drill

# Apply all migrations in sequence
for f in migrations/[0-9][0-9][0-9]_*.sql; do
  echo "Applying $f ..."
  psql "$DRILL_DB_URL" -v ON_ERROR_STOP=1 -f "$f"
done

# Re-apply 008 and 009 to confirm idempotency
psql "$DRILL_DB_URL" -v ON_ERROR_STOP=1 -f migrations/008_projects.sql
psql "$DRILL_DB_URL" -v ON_ERROR_STOP=1 -f migrations/009_auth_lifecycle.sql
```

### Backup & Restore Verification
```bash
pg_dump --format=custom --file=/tmp/cairn_pre_release.dump "$DRILL_DB_URL"
createdb -h 127.0.0.1 -U ledger cairn_drill_restore
pg_restore --clean --if-exists --no-owner --dbname="postgresql://ledger:${POSTGRES_PASSWORD}@127.0.0.1:5432/cairn_drill_restore" /tmp/cairn_pre_release.dump

# Spot-check row counts and key tables
psql "postgresql://ledger:${POSTGRES_PASSWORD}@127.0.0.1:5432/cairn_drill_restore" -c "\dt cairn_*"
```

### Additive Rollback Procedures (`009` and `008`)
Always take a `pg_dump` snapshot before running any rollback. Both Milestone 2 (`008`) and Milestone 3 (`009`) are purely additive and can be rolled back without deleting historical accounts, audits, source revisions, findings, or triage events:

```sql
-- Rollback 009_auth_lifecycle.sql (preserves cairn_accounts, cairn_credentials, cairn_identities)
BEGIN;
DROP TABLE IF EXISTS cairn_mfa_recovery_codes;
DROP TABLE IF EXISTS cairn_account_mfa;
DROP TABLE IF EXISTS cairn_auth_tokens;
ALTER TABLE cairn_credentials
  DROP COLUMN IF EXISTS password_updated_at,
  DROP COLUMN IF EXISTS email_verified_at;
COMMIT;

-- Rollback 008_projects.sql (preserves cairn_source_revisions, cairn_web_jobs, cairn_findings)
BEGIN;
DROP INDEX IF EXISTS cairn_web_jobs_project_id;
DROP INDEX IF EXISTS cairn_source_revisions_project_id;
ALTER TABLE cairn_web_jobs DROP COLUMN IF EXISTS project_id;
ALTER TABLE cairn_source_revisions DROP COLUMN IF EXISTS project_id;
DROP TABLE IF EXISTS cairn_projects;
COMMIT;
```

---

## 4. Staging Secrets & External Provider Checklist

Use `.env.example` as the template and inject secrets exclusively via the host/deployment secret store (never commit `.env`):

### Required for Core Hosted Release 1
- `POSTGRES_PASSWORD` & matching `DATABASE_URL` (use strong random password; TLS `sslmode=require` in managed PostgreSQL).
- `CAIRN_API_KEY` (high-entropy shared secret between Next.js BFF and Flask API; `>= 32` random bytes).
- `CAIRN_APP_ORIGIN` (exact public HTTPS origin, e.g. `https://staging.cairn.example`, used for verification/reset links and origin checks).
- `CAIRN_MFA_ENCRYPTION_KEY` (dedicated high-entropy key for encrypting stored TOTP secrets at rest).
- `CAIRN_ACCESS_MODE=hosted` and `CAIRN_PASSWORD_AUTH=true`.

### Required for Public Email/Password Launch
- `CAIRN_EMAIL_PROVIDER=smtp` (use `console` for non-public staging log inspection, `none` to explicitly disable outbound delivery).
- `CAIRN_EMAIL_FROM`, `CAIRN_SMTP_HOST`, `CAIRN_SMTP_PORT` (`587` with `CAIRN_SMTP_STARTTLS=true` or `465` with `CAIRN_SMTP_SSL=true`), `CAIRN_SMTP_USER`, `CAIRN_SMTP_PASSWORD`.
- `CAIRN_REQUIRE_EMAIL_VERIFICATION=true` once SMTP delivery is confirmed on staging.

### Optional External Providers (Remain Honestly `unavailable` Until Configured)
- **GitHub OAuth / App:** `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_SLUG`.
- **Google OAuth:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Optional Grounded AI Q&A:** `CAIRN_CHAT_BASE_URL`, `CAIRN_CHAT_MODEL`, `CAIRN_CHAT_API_KEY` (all core audit/claim/comparison workflows function cleanly when omitted).
- **Optional Firecracker Verification Worker (`--profile worker`):** `CELESTO_API_KEY`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`.

---

## 5. Staging Acceptance Sign-Off Checklist (Owner / Operator)

- [ ] `./scripts/verify_release.sh` exits `0` on staging/CI host with `CAIRN_TEST_DATABASE_URL` set.
- [ ] Forward migration (`001..009`), re-run idempotency, and `pg_dump`/`pg_restore` drill succeed on PostgreSQL 16.
- [ ] E2E user journey passes on live stack: register → verify email → empty workspace → **Audit a repository** (archive) → inspect findings & coverage → triage → compare second revision (comparable & `cannot_compare`) → **Verify a finding** → enable 2FA & save recovery codes → password reset → sign-out & sign-in reopen → account export & re-auth deletion.
- [ ] Cross-account authorization check confirms Account B receives `403`/`404` on Account A's projects, audits, findings, exports, and shares.
- [ ] Live SMTP, GitHub OAuth, and Google OAuth callbacks verified on staging HTTPS domain.

---

## 6. Recommended Next Step (Requires Owner Approval)

Release 1 (Milestones 1–4) is code-complete and verified up to the container's infrastructure boundary. Recommended sequence:

1. **Run the Staging Acceptance Checklist (Section 5)** on a host with Docker + PostgreSQL + staging secrets.
2. **Choose the next authorized roadmap phase** from `docs/product/IMPLEMENTATION_PLAN.md` (recommended: **Phase 3 — Organizations, Teams & Shared Permissions**, or **Phase 4/5 — Global Findings Board & Dependency Inventory**).
