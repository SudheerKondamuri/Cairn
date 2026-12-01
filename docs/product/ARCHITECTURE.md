# Cairn System Architecture

## 1. High-Level Topology

Cairn is a multi-service web application with strict separation between user-facing BFF rendering, authenticated state persistence, and isolated untrusted-code analysis:

```
Browser
  │
  ▼
Next.js 16 App Router BFF (`frontend/`, port 3000, standalone Node server)
  ├── Public routes (`/`, `/examples`, `/examples/[slug]`, `/guide`, `/privacy`)
  ├── Auth lifecycle (`/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email`)
  ├── Authenticated workspace (`/workspace`, `/workspace/projects`, `/workspace/projects/[id]`,
  │     `/workspace/audits`, `/workspace/audits/new`, `/workspace/audits/[id]`,
  │     `/workspace/verifications`, `/workspace/verifications/new`, `/workspace/verifications/[id]`,
  │     `/workspace/activity`, `/workspace/settings`, `/workspace/admin`)
  ├── Shared read-only reports (`/shared/[token]`, `/shared/[token]/download`)
  └── Server-side API proxy (`/api/session`, `/api/auth/*`, `/api/workspace/*`,
        `/api/workspace/audits/[id]/compare`, `/api/workspace/audits/[id]/findings/[findingId]`,
        `/api/workspace/account/[action]`, `/api/repositories/*`, `/api/health`)
        — attaches `CAIRN_API_KEY`, validates same-origin CSRF, manages HttpOnly cookies
  │
  ▼ (internal network, port 8080)
Flask API Gateway (`api/app.py`, `api/workspace_api.py`, `api/report_conversation.py`)
  ├── Server-side ownership & session enforcement (`api/workspace_store.py`)
  ├── Account security, RFC 6238 TOTP & recovery codes (`core/auth_security.py`)
  └── Configurable outbound email (`core/mailer.py`: `none` | `console` | `smtp`)
  │
  ├──► PostgreSQL 16 (`ledger`, migrations `001`..`009`)
  ├──► `audit-worker` (`scripts/audit_worker.py`) ──► Isolated `static-scanner` container
  │      (`Dockerfile.scanner`: `network_mode: none`, `read_only: true`, `cap_drop: ALL`,
  │       `no-new-privileges`, `pids_limit: 64`, `mem_limit: 512m`)
  ├──► `maintenance` (`api/maintenance.py`) — retention & cleanup loop
  └──► Optional `worker` profile (Celesto Firecracker microVM verification, disabled unless configured)
```

---

## 2. Core Pure-Python Domain Modules (`core/`)

All deterministic security analysis and cryptographic primitives live in pure-Python modules under `core/` so they can be verified independently of web/database runtimes:

- `core/static_analyzer.py` — Deterministic read-only static AST/config scanner (`cairn-static/1.1.0`, rule profile `1.0`). Evaluates `CFG-ENV-FILE`, `SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE`, `CFG-TLS-VERIFY`, `CFG-KEY-MATERIAL`, and pinned `DEP-ADVISORY`. Emits explicit coverage summaries (`no_findings_in_assessed_checks`, `partial_coverage`, `checks_failed`, `no_supported_checks_applied`).
- `core/comparison.py` — Revision comparison engine (`compare_audits`). Requires compatible project identity (rejecting legacy unscoped `arc:default` and `arc_unscoped:*` keys), matching digest framing (`sha256-framed-v2`), matching rule profile version, and candidate file presence so deleted/renamed files emit `cannot_compare` rather than false `no_longer_observed`.
- `core/claim_review.py` — Claim review engine (`evaluate_claim_from_audit`, `evaluate_github_checks_claim`). Enforces claim-to-finding binding (`check_claim_binding`) and explicit provenance (`static_analysis`, `provider_fetched_ci`, `user_supplied_ci`).
- `core/bundles.py` — Bounded source-archive validation (`validate_source_archive`, `framed_source_digest`) preventing path traversal, symlink escapes, and zip/tar bombs.
- `core/redaction.py` — Secret/token redaction (`redact_text`, `redact_structure`) applied to persisted excerpts, private reports, and exports.
- `core/auth_security.py` — Email normalization, password strength policy, URL-safe opaque token hashing (`SHA-256`), constant-time comparisons, RFC 6238 TOTP generation/verification with replay-step tracking, HMAC-authenticated secret encryption (`CAIRN_MFA_ENCRYPTION_KEY`), and 10 single-use `XXXX-XXXX` recovery codes.
- `core/mailer.py` — Transactional mailer abstraction (`none`, `console`, `smtp`) with CRLF header-injection rejection, strict origin validation (`CAIRN_APP_ORIGIN`), and honest `unavailable` status when unconfigured.

---

## 3. PostgreSQL Data Model (`migrations/001..009`)

All 9 SQL migrations are strictly ordered (`001_` through `009_`) and use idempotent `IF NOT EXISTS` DDL:

1. `001_accounts.sql` — Accounts, OAuth identities, web sessions, web jobs, allowances, reservations, and admin audit log.
2. `002_report_conversation.sql` — Evidence-scoped Q&A turns (`cairn_report_turns`) tied to investigations.
3. `003_guest_cleanup.sql` — Guest cleanup queue (`cairn_guest_cleanup`) and job cleanup tracking.
4. `004_worker_leases.sql` — Worker leasing columns, job event log (`cairn_job_events`), and lease recovery indexes.
5. `005_job_kind_and_sources.sql` — Job kinds (`application_audit`, `claim_review`, `legacy_verification`) and immutable `cairn_source_revisions`.
6. `006_findings_shares_and_cache.sql` — `cairn_findings`, separate `cairn_triage_events`, `cairn_comparisons`, revocable expiring `cairn_shares`, `cairn_deletion_receipts`, and 7-day per-account `cairn_advisory_cache`.
7. `007_workspace_credentials.sql` — `cairn_credentials` (`scrypt` email/password credentials).
8. `008_projects.sql` — Persistent `cairn_projects` entity (with nullable `organization_id` ready for future team phases) plus nullable `project_id` FKs on `cairn_source_revisions` and `cairn_web_jobs` backfilled safely while excluding `arc:default` and `arc_unscoped:*`.
9. `009_auth_lifecycle.sql` — `email_verified_at` and `password_updated_at` on `cairn_credentials`; `cairn_auth_tokens` (`email_verify`, `password_reset`, `mfa_challenge`); `cairn_account_mfa`; `cairn_mfa_recovery_codes`.

---

## 4. Security & Privacy Boundaries

- **Server-Side Ownership:** All project, audit, finding, comparison, claim-review, Q&A, share, export, and account mutations enforce session authentication and `account_id` ownership server-side inside `api/workspace_api.py` and `api/workspace_store.py`.
- **Browser Hardening (`frontend/next.config.ts`):** `poweredByHeader: false`, `output: "standalone"`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Content-Security-Policy`.
- **AI Independence:** Audits, claim review, revision comparisons, and deterministic Q&A (`api/report_conversation.py`) operate fully with AI disabled (`CAIRN_CHAT_BASE_URL` unset).
- **Backward Compatibility:** Legacy routes (`/operator/*`, `/investigations/[slug]`) permanently redirect (`308`) to `/workspace/*` and `/examples/[slug]`, and additive migrations `008`/`009` preserve all existing user accounts and historical evidence.
