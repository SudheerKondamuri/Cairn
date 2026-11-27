# Cairn Implementation Checkpoint

Last updated: 2026-11-27  
Active phase completed: **7 · Complete local release verified (hosted external provider acceptance pending)**  
Status: **Phases 0–7 implemented and verified against isolated local `cairn-next` (`127.0.0.1:3201`) and disposable PostgreSQL**

## 1. Phase Progress Log

- **Phase 0 · Baseline (Done)**: `cairn-next` stack healthy (`127.0.0.1:3201` web, `127.0.0.1:8282` api, `~/.local/state/cairn-next/next.env`, `~/.local/state/cairn-next/data`), `inv-legacy-baseline-0001` seeded and verified, `pg_dump`/`pg_restore` drill verified against `ledger_restore_check`, 12 baseline screenshots saved.
- **Phase 1 · Product shell (Done)**: Server capability reporting (`/api/web/capabilities`, `/api/web/me`), validated app-relative `returnTo` OAuth & credential redirects via Next `proxy.ts`, responsive horizontal navigation header (`Workspace`, `Audits`, `Verifications`, `Activity`, `Examples`, `+ New audit`, `Account` menu + phone disclosure), `/operator`, `/operator/audits`, `/operator/investigations`, `/operator/activity`, `/operator/settings`, `/operator/audits/new`, `/operator/audits/[id]`.
- **Phase 2 · Foundations (Done)**: Additive idempotent migrations (`005_job_kind_and_sources.sql`, `006_findings_shares_and_cache.sql`, `007_workspace_credentials.sql`), job-kind worker routing (`allowed_kinds`), bounded/framed archive ingestion (`sha256-framed-v2`, 10 MiB compressed), centralized redaction, `(kind, schema_version)` dispatch, session revocation, ownership isolation (`87 passed`).
- **Phase 3 · Real audit slice (Done)**:
  - Deterministic static analyzer (`core/static_analyzer.py`): inventory (languages/manifests/lockfiles/oversized/excluded paths), `CFG-ENV-FILE`, and AST-based `SRC-FLASK-COOKIE` (`SESSION_COOKIE_SECURE` / `SESSION_COOKIE_HTTPONLY`, parser failures + non-literal ambiguities -> `partial` coverage, redacted snippets, `application_audit` v1 schema, no aggregate security score).
  - Isolated local scanner (`Dockerfile.scanner`, `scripts/static_scanner_entrypoint.py`, `scripts/audit_worker.py`, `docker-compose.yml`): non-root UID `10001`, `network_mode: none`, `read_only: true`, `cap_drop: ["ALL"]`, `no-new-privileges`, `pids_limit: 64`, separate `scanner-input` (`:ro`) and `scanner-output` volumes, lease-token correlation & cleanup reconciliation.
  - Endpoints & UI: `POST /api/web/audits`, `GET /api/web/audits/<job_id>`, `/api/operator/audits`, `/api/repositories/audit`, `AuditIntake` (archive + GitHub App), `AuditReportView` (two-column findings desk, coverage gaps, Markdown/PDF/JSON export, share preview), fixtures (`audit_vulnerable_flask`, `audit_clean_flask`, `audit_ambiguous_syntax`).
- **Phase 4 · Claim verification and full audit (Done)**:
  - Delivered remaining v1 rules (`SRC-EXPRESS-COOKIE` via tree-sitter JS/TS, `CFG-TLS-VERIFY`, `CFG-KEY-MATERIAL`, coordinator `DEP-ADVISORY` via OSV + 7-day cache + offline catalog) with labeled fixtures (`audit_express_vulnerable`, `audit_express_clean`, `audit_express_spread`, `audit_tls_and_keys`).
  - Built `claim_review` v1 backend (`core/claim_review.py`, `POST /api/web/claim-reviews`, `/api/operator/claim-reviews`) and UI (`ClaimReviewIntake`, `ClaimReviewView`) supporting `source_check`, `saved_finding`, and `github_checks` modes (`Supported`, `Contradicted`, `Insufficient evidence`), plus finding-to-claim round-trip links.
- **Phase 5 · Revision review desk (Done)**:
  - Delivered relational finding triage (`PATCH /api/operator/audits/<id>/findings/<finding_id>`, mandatory dismissal reason, `409` optimistic concurrency recovery), deterministic comparison (`core/comparison.py`, `compare-v1`: `New`, `Still observed`, `No longer observed`, `Cannot compare`, coverage regressions), and destination-isolated scoped Q&A with clickable evidence citations and synthetic custom endpoint testing.
- **Phase 6 · Product operations & UX hardening (Done)**:
  - Built workspace email/password auth (`cairn_credentials` scrypt hashing, `/api/auth/credentials`, two-column `/operator/sign-in`), full-width two-column Settings & bottom Report Workbench layouts, `CodeProse` inline code rendering, session listing & revocation, immutable `cairn_shares` projection matching preview, owner export (`GET /api/web/account/export`), permanent deletion (`POST /api/web/account/delete` + fresh reauth check + `cairn_deletion_receipts`), admin operational telemetry, public `/investigations/northstar-config-audit`, and updated `/guide` & `/privacy`.
- **Phase 7 · Release verification (Done locally; hosted `AC-17` external providers pending)**:
  - `pytest -q tests` against disposable PostgreSQL 16: **99 passed** (`24.00s`, 0 failures, 0 skipped).
  - `scripts/validate_reports.py --live`: **VALID**.
  - Frontend `npm run lint`, `npx tsc --noEmit`, `npm run build -- --webpack`: 0 errors, 0 warnings.
  - Playwright + Axe WCAG 2.2 AA (`PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/google/chrome/chrome npm run test:e2e`): **49 passed, 3 skipped** (`2.7m`).
  - Live `cairn-next` (`http://127.0.0.1:3201`) benchmark & screenshots: API `p50=114ms`, `p95=138ms`, live Express audit `4014ms`, 0 overflow across `24` viewport checks (`320`/`390`/`768`/`1440`), `pg_dump`/`pg_restore` into `cairn_restore_check` recovered `13` jobs + double `001..007.sql` migration passed cleanly.

- **Repository commit at Phase 0 baseline**: `0d69f1bc6317244431a3a916e533ac068bfcbead`
- **Toolchain**: Node `v26.8.1`, Python `3.14.7` (`.venv`), Docker Compose `v5.5.1`
- **Isolated Compose project**: `cairn-next`
  - Env file: `~/.local/state/cairn-next/next.env` (mode `0600`, not tracked)
  - Volume/data root: `~/.local/state/cairn-next/data`
  - Services: `cairn-next-ledger-1` (`postgres:16-alpine`, internal `5432`), `cairn-next-api-1` (`127.0.0.1:8282->8080`), `cairn-next-web-1` (`127.0.0.1:3201->3000`), `cairn-next-maintenance-1`
  - Existing stacks left untouched: `cairn-*` (`3000`/`8080`) and `cairn-showcase-*` (`3101`/`8182`)
- **Pre-existing untracked files preserved**: `ANTIGRAVITY_BUILD_BRIEF.md`, `core/repository_audit.py`, `.visualizations/cairn-evidence.html`
- **Phase 0 baseline checks**:
  - `curl http://127.0.0.1:8282/api/runs` -> `401`; `/ready` -> `{"status":"ready"}`; `/api/health` -> `{"status":"ok"}`
  - Legacy report reopen: seeded `inv-legacy-baseline-0001` (`northstar-patched.json`, `acct-local`); `GET /api/operator/investigations/inv-legacy-baseline-0001` returned `completed` / `not_reproduced`
  - Backup & restore drill: `pg_dump -U ledger -d ledger -Fc` -> `pg_restore` into disposable `ledger_restore_check` recovered `inv-legacy-baseline-0001` (`completed`), then dropped `ledger_restore_check`
  - Disposable PostgreSQL backend tests: `CAIRN_TEST_DATABASE_URL=... PYTHONPATH=. .venv/bin/pytest -q` -> `81 passed` (0 skipped)
  - Submission validator: `python3 scripts/validate_reports.py --live` -> `VALID`
  - Frontend verification: `cd frontend && npm run lint && npx tsc --noEmit && npm run build -- --webpack` -> exit 0; Playwright `npm run test:e2e -- --reporter=line` -> `35 passed, 3 skipped` (3 desktop-only visual specs skipped on mobile)
  - Baseline screenshots captured at `390`, `768`, `1440` px for `/`, `/operator`, `/operator/investigations/inv-legacy-baseline-0001`, `/operator/investigations/new` (0 horizontal overflow across 12 captures)

## 2. Production Audit Baseline Summary & Phase 0 Gaps

- **Auth & Isolation**: Hosted API endpoints fail closed (`401`) when unauthenticated; loopback local mode uses explicit `CAIRN_ACCESS_MODE=local` (`acct-local`).
- **Database Schema**: `migrations/001_accounts.sql` through `004_worker_leases.sql` present across 13 tables. `cairn_web_jobs` currently lacks a `job_kind` column (`result->>'kind'` holds `revision_review` or omits it for legacy cases).
- **Phase 0 Gaps vs Build Brief (§3–5)**:
  - `WorkspaceShell` still uses a fixed 238 px sidebar rather than the top horizontal navigation bar, Account menu, `/operator/activity`, `/operator/settings`, and `/operator/audits/*` routes.
  - No server-reported feature capability flags yet to gate unbuilt workflows.
  - `/operator/sign-in` lacks app-relative `returnTo` preservation and distinct failure recovery messaging across denial, expired callback, closed invitations, unavailable provider, and session expiry.
  - Isolated static scanner container, versioned `kind: "application_audit"` / `kind: "claim_review"` schemas, triage relational rows, revision comparison, OSV exact-version cache, owner export, and deletion receipt flows are not yet built.

## 3. Live Provider Verification Status

- **Current status**: Local release verified across fixtures, disposable PostgreSQL, and live isolated Docker Compose (`cairn-next` at `http://127.0.0.1:3201`).
- **Unverified external providers (`AC-17` hosted-only)**: Real GitHub/Google OAuth callbacks, real GitHub App installation webhooks/permissions, live external BYO/configured LLMs, live Celesto Cloud worker execution/disposal (pending operator-approved staging credentials).

## 4. Component Inventory (Phase 1–7)

| Area | Status | Notes |
| --- | --- | --- |
| Landing, public examples, guide, privacy, typography/color tokens | Done | Preserved `/`; added sanitized `/investigations/northstar-config-audit`, updated `/guide` & `/privacy` |
| `WorkspaceShell`, header/nav, `CodeProse`, two-column Settings & Workbench | Done | Responsive top horizontal nav (`/operator/audits`, `/operator/investigations`, `/operator/activity`, `/investigations`), light & dark themes, 0 overflow at `320`–`1440` px |
| Auth (`auth.ts`, `proxy.ts`, `/api/auth/credentials`, `/operator/sign-in`, `web_store.py`) | Done | `cairn_credentials` scrypt auth + optional OAuth + explicit loopback local mode, `returnTo` preservation, session revocation |
| `github-connection.ts`, `/api/repositories/*`, `api/review.py` | Done (local mock-tested) | Authorized repo picker, immutable SHA pinning on audit/review, explicit reconnect recovery |
| `core/bundles.py`, `scripts/audit_worker.py`, `migrations/005..007` | Done | Kind-filtered leases (`allowed_kinds`), `sha256-framed-v2` digest, non-root zero-egress `static-scanner`, artifact purge & cleanup receipts |
| Static analyzer & OSV adapter (`core/static_analyzer.py`, `core/advisory.py`) | Done | All 6 rules (`CFG-ENV-FILE`, `SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE`, `CFG-TLS-VERIFY`, `CFG-KEY-MATERIAL`, `DEP-ADVISORY`) + OSV 7-day cache & offline catalog (`application_audit` v1) |
| One-claim verification workflow (`core/claim_review.py`, `ClaimReviewIntake`/`View`) | Done | `source_check`, `saved_finding`, `github_checks` modes, `Supported` / `Contradicted` / `Insufficient evidence`, finding round-trip links |
| Finding triage, revision diff & scoped report chat | Done | Optimistic concurrency (`409`), `compare-v1` diffing, destination-isolated Q&A, clickable citations, BYO endpoint SSRF validation & test probe |
| Account export, deletion receipts, sharing projection, admin telemetry | Done | `cairn_shares` redacted projection + preview, `Export my data`, `Sign out other sessions`, `Delete my workspace` + `cairn_deletion_receipts`, admin metrics & pause controls |

## 5. Acceptance Matrix Checklist (§7 `AC-01`..`AC-18`)

- [x] `AC-01` Cold start: verified cleanly on fresh local `cairn-next` deployment (`http://127.0.0.1:3201`), fixture audits + reload + local lookup chat without external keys
- [x] `AC-02` Identity: hosted anonymous `401`, expired session, OAuth replay/collision, scrypt email/password auth, no silent local fallback, immediate session revocation
- [x] `AC-03` Ownership: user B receives uniform `404` on A's detail, chat, share, exports, triage, compare, and source selectors
- [x] `AC-04` GitHub: SHA pinned on submission, revoked import fails cleanly, no duplicate quota charge on retry (verified with API/GitHub test doubles)
- [x] `AC-05` Archive boundary: 10 MiB / 250 MiB / 10,000 entries enforced; rejects traversal, links, duplicate/case collisions; zero residue; coverage tracks skipped/excluded items
- [x] `AC-06` Worker and quota: concurrent duplicate creates deduplicated (`409` on drift), queue/active cancel, stopped worker lease recovery & late-write fencing, cleanup receipts
- [x] `AC-07` Audit truth: all 6 rules + OSV adapter, opposite/benign/dynamic/syntax-error/unsupported fixtures verified; coverage separates examined/partial/skipped
- [x] `AC-08` Verification truth: Supported, Contradicted, Insufficient evidence verified across literal true/false, spread/mixed expressions, wrong revision, green CI alone
- [x] `AC-09` Revision diff: line movement preserves identity, observed fix vs missing coverage vs cross-account/unrelated baseline rejection verified
- [x] `AC-10` Triage: dismiss with mandatory reason, `409` optimistic concurrency conflict + reload recovery, prior disposition retained in triage events
- [x] `AC-11` AI and privacy: scoped turns, validated citations, invalid model output rejected, untrusted filenames isolated as data, destination-isolated history, local lookup without credentials
- [x] `AC-12` Distribution: redacted share preview matches token payload (`cairn_shares`), immediate revocation, JSON/Markdown/PDF owner exports omit private chat & secrets
- [x] `AC-13` Retention: expiry & workspace deletion immediately revoke reads/shares/credentials, cancel pending jobs, idempotently purge without harming other owners
- [x] `AC-14` Browser quality: 320, 390, 768, 1440 px (`0` overflow across `24` live checks); light/dark parity; keyboard navigation & Escape focus; `0` Axe WCAG 2.2 AA violations
- [x] `AC-15` Release recovery: migrated populated `cairn-next` dump (`001..007.sql`) twice, restored `cairn_restore_check` verified `13` jobs + preserved revocations/deletions
- [x] `AC-16` Degraded operation: paused admissions, missing model key, failed advisory lookup, disconnected GitHub, uncertain cloud cleanup show distinct states while reading/exporting continue
- [ ] `AC-17` Provider acceptance (**Hosted-only pending**): requires operator staging verification with live external Google/GitHub OAuth callbacks, GitHub App installation, external model endpoint, and Celesto Cloud disposal
- [x] `AC-18` Supportability: Guide documents cold-start workflows without shell; `Copy diagnostics` & admin request/job health inspect nonsecret failures without source/chat exposure

