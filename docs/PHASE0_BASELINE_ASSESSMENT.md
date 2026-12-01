# Cairn — Phase 0 Baseline Assessment & Proposed First-Release Plan

> **Authorization Status:** Phase 0 only (read-only inspection, local verification, and planning). No application code, styles, database schemas, migrations, or infrastructure files were modified during this assessment. All subsequent implementation milestones wait for explicit owner approval.

---

## 1. Checkout Provenance & Local State

| Field | Observed Value |
| --- | --- |
| Upstream repository | `https://github.com/SudheerKondamuri/Cairn` |
| Upstream `HEAD` (`refs/heads/main`) | `542c880c149a4b3ff7a7c87af9249bde37f6194c` (`Refactor: Replace WebStore with WorkspaceStore across the codebase`), verified via `git ls-remote` |
| Local `.git` metadata | Absent in `/app/applet` (snapshot checkout without `.git` history) |
| Preserved owner edits in checkout | `/package.json` (`"workspaces": ["frontend"]` removed); `/metadata.json` (deleted) — both preserved untouched |
| Prior dev-server fixes already present in checkout | `/frontend/next.config.ts` (dynamic `workspaceRoot` resolution for Turbopack + CSP frame-ancestors adjustment for preview iframe); `/frontend/scripts/prepare-standalone.mjs` (workspace-nested `frontend/server.js` standalone shim) |
| Local work that could not be inspected | Uncommitted host-machine files, local `.env` secrets, and Docker Compose volumes (`cairn-next`, `cairn-showcase`, `~/.local/state/cairn-next`) outside this container |

---

## 2. Stack, Route, Schema, Worker & Test Inventory

### 2.1 Frontend (`frontend/`, Next.js `16.4.5`, React `19`, TypeScript, Tailwind CSS `4`)

- **Public routes:**
  - `/` (`frontend/src/app/page.tsx`) — Approved industrial containment landing page (`containment-theme.css`).
  - `/sign-in` (`frontend/src/app/sign-in/page.tsx`, `components/sign-in-form.tsx`) — Email/password + conditional GitHub/Google OAuth sign-in and account registration (`containment-theme.css`).
  - `/examples`, `/examples/[id]` (`frontend/src/app/examples/...`) — Recorded fixture reports (`northstar-vulnerable`, `northstar-patched`, `northstar-config-audit`).
  - `/guide`, `/privacy`, `/s/[token]` — Reference guide, data-use policy, and revocable shared report viewer.
- **Authenticated workspace routes (gated in `frontend/src/proxy.ts` + `app/workspace/layout.tsx`):**
  - `/workspace` (`components/workspace-dashboard.tsx`) — History list, workflow CTAs, search/filter bar.
  - `/workspace/audits/new` (`components/audit-intake.tsx`) — Archive upload or GitHub repo/ref static audit intake.
  - `/workspace/audits/[id]` (`components/audit-report-view.tsx`) — Audit report, findings, coverage & gaps, triage, comparison, exports, share, grounded Q&A (`components/report-conversation.tsx`).
  - `/workspace/verifications/new` (`components/claim-review-intake.tsx` / legacy microVM intake) — Claim review and legacy Firecracker reproduction intake.
  - `/workspace/verifications/[id]` (`components/verification-detail.tsx`, `components/claim-review-view.tsx`) — Job progress / verification or claim review result.
  - `/workspace/activity`, `/workspace/settings` (`components/settings-view.tsx`), `/workspace/admin`.
- **Legacy compatibility redirects (`frontend/src/proxy.ts`):**
  - `/operator` → `/workspace`, `/operator/sign-in` → `/sign-in`, `/investigations/:id` → `/examples/:id`, `/audits/:id` → `/workspace/audits/:id` (HTTP `308`).
- **Next.js BFF API routes (`frontend/src/app/api/`):**
  - `/api/health`, `/api/session`
  - `/api/auth/[provider]`, `/api/auth/[provider]/callback`, `/api/auth/credentials`, `/api/auth/signout`
  - `/api/workspace/[...path]` (authenticated proxy to Flask `/api/web/*`), `/api/workspace/account/[action]` (`export`, `delete`, `sessions`), `/api/workspace/github/*`, `/api/share/[token]`.

### 2.2 Backend (`api/` & `core/`, Flask, Gunicorn, psycopg3, Python `3.11`)

- `api/app.py` — Flask app factory, deployment mode & capability flags (`CAIRN_DEPLOYMENT_MODE`, `CAIRN_FEATURE_*`), rate limits, legacy showcase routes.
- `api/workspace_api.py` (923 lines) — Workspace REST API under `/api/web/*`: credentials (`register`, `login`), OAuth sessions & identity linking (`/api/web/sessions`, `/api/web/identities`), active session listing/revocation, account export (`/api/web/account/export`), re-authenticated workspace deletion (`/api/web/account/delete`), audit submission & polling (`/api/web/audits`), claim reviews (`/api/web/claim-reviews`), legacy microVM investigations (`/api/web/investigations`), finding triage (`/api/web/audits/<id>/findings/<fid>/triage`), revision comparison (`/api/web/audits/<id>/compare`), share links, and report Q&A.
- `api/workspace_store.py` (1,350 lines) — PostgreSQL persistence layer (`WorkspaceStore`, renamed from `WebStore` in `542c880`): transactional quotas/reservations, worker leases & stale-job recovery, findings & triage events, revision comparisons, shares, deletion receipts, and purge.
- `api/report_conversation.py` (499 lines) — Deterministic evidence-grounded Q&A (`answer_question`) plus optional external model fallback.
- `core/static_analyzer.py` (1,624 lines) — Framed digest (`sha256-framed-v2`), safe archive extraction/inventory, and 6 deterministic static rules: `SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE` (requires `tree_sitter`), `CFG-TLS-VERIFY`, `CFG-CORS-WILDCARD`, `CFG-HARDCODED-SECRET`, `DEP-OSV-ADVISORY`.
- `core/claim_review.py` (347 lines) — Evaluates claims against a saved audit finding or submitted GitHub CI check-run JSON.
- `core/comparison.py` (315 lines) — Compares two completed audits (`still_present`, `newly_observed`, `no_longer_observed`, `not_comparable`).

### 2.3 PostgreSQL Schema & Migrations (`migrations/001..007.sql`, `seeds/01_runs.sql`)

All 7 migrations are additive SQL files establishing:
- Identity & auth: `cairn_accounts`, `cairn_identities`, `cairn_credentials` (`007`), `cairn_sessions` (with `session_id`, `last_active_at`, `expires_at`, `revoked_at`).
- Quotas & governance: `cairn_trial`, `cairn_reservations`, `cairn_allowance_requests`, `cairn_admin_audit`, `cairn_deletion_receipts`.
- Jobs & isolation: `cairn_web_jobs` (with `job_kind`, `workflow`, `lease_token`, `lease_expires_at`, `cancel_requested`, `source_path`, `result`, `report`, `expires_at`, `deleted`), `cairn_job_events`, `cairn_guest_cleanup`.
- Audit evidence & review: `cairn_source_revisions`, `cairn_findings`, `cairn_triage_events`, `cairn_comparisons`, `cairn_shares`, `cairn_report_turns`, `cairn_advisory_cache`.
- Note: There is currently **no dedicated `cairn_projects` table**; projects are represented implicitly by string `project_key` values (e.g., `gh:<owner>/<repo>` or `arc:<slug>`).

### 2.4 Workers & Containers (`docker-compose.yml`, `scripts/`)

- `scripts/audit_worker.py` — Claims `application_audit` and `claim_review` jobs with leases; calls isolated `static-scanner` HTTP service (or local `core.static_analyzer` when permitted by policy).
- `scripts/worker.py` — Claims legacy Firecracker verification jobs; runs Celesto microVM verification and guest cleanup (`cairn_guest_cleanup`).
- `Dockerfile.scanner` (`requirements-scanner.txt`) — Isolated scanner container with `tree_sitter` installed (no outbound network in Compose).

### 2.5 Test Entry Points

- Backend (`pytest`): `tests/test_local_access.py`, `test_phase2_foundations.py`, `test_phase3_audit_slice.py`, `test_phase4_rules_and_claims.py`, `test_phase5_triage_compare_chat.py`, `test_phase6_operations.py`, `test_web_accounts.py` (99 tests historically passing on host Docker Compose per `docs/WORKSPACE_RELEASE.md` before `542c880`).
- Report fixture validator: `python3 scripts/validate_reports.py --live`.
- Frontend static gates: `npm --prefix frontend run typecheck`, `npm --prefix frontend run lint`, `npm --prefix frontend run build`.
- Frontend Playwright E2E: `frontend/tests/e2e/*.spec.ts` (uses `frontend/tests/support/api_fixture.py` + `start-stack.mjs`, 49 tests historically passing per `docs/WORKSPACE_RELEASE.md`).

---

## 3. Local Environment, Startup Blockers & Observed Checks

### 3.1 Container Environment & Blockers

| Dependency | Status in This Environment | Impact |
| --- | --- | --- |
| Node `v22.23.5`, npm `10.9.9`, Next.js `16.4.5` | Available | Frontend dev server (`http://localhost:3000`), `tsc`, `eslint`, and Chromium browser inspection run live. |
| Python `3.11.2` (stdlib only) | Available (no `pip`/`.venv`) | `validate_reports.py` and pure-Python `core/` + `api/report_conversation.py` logic execute directly. |
| `flask`, `psycopg`, `pytest`, `gunicorn`, `requests`, `tree_sitter` | **Missing** | Flask API, PostgreSQL `WorkspaceStore` tests, `pytest` suite, `audit_worker.py`, and `SRC-EXPRESS-COOKIE` AST checks cannot run live here. |
| Docker / Docker Compose / PostgreSQL | **Unavailable** | Full multi-container stack (`db`, `api`, `audit-worker`, `static-scanner`, `frontend`) cannot be started here. |
| Environment variables (`CAIRN_API_URL`, `CAIRN_API_KEY`, `DATABASE_URL`, `GOOGLE_CLIENT_*`, `GITHUB_CLIENT_*`, `GITHUB_APP_*`, `CELESTO_*`, `LLM_*`) | **Unset** | Frontend runs in unconfigured/standalone mode (`/api/session` returns unauthenticated + unavailable providers; credential submit returns HTTP `503`). |

**Startup blocker observed and workaround:** Removing `"workspaces": ["frontend"]` from root `/package.json` pruned hoisted root `node_modules`, causing `next`, `tsc`, and `eslint` to fail on startup. Without modifying any tracked file, `npm --prefix frontend ci` populated the gitignored `frontend/node_modules` directory (379 packages) and `restart_dev_server` restored `http://localhost:3000` cleanly.

### 3.2 Commands Executed & Live Results

| Command / Probe | Outcome | Evidence |
| --- | --- | --- |
| `python3 scripts/validate_reports.py --live` | **PASS** | `VALID: Cairn submission reports under /app/applet` |
| `npm --prefix frontend run typecheck` | **PASS (exit 0)** | Clean `tsc --noEmit` |
| `npm --prefix frontend run lint` | **PASS (exit 0)** | Clean `eslint .` |
| Direct Python check of `core.static_analyzer`, `core.comparison`, `core.claim_review`, `api.report_conversation` against all 7 `fixtures/audit_*` directories | **Reproduced 5 defects** | Verified partial/failed rules reported as `"No findings in the assessed checks"`, unrelated archives compared as `no_longer_observed`, arbitrary claim text marked `supported`, and `"Why was this flagged?"` returning 0 citations. |
| Live HTTP route probes (`http://localhost:3000`) | **PASS** | `200` on `/`, `/api/health`, `/api/session`, `/sign-in`, `/examples`, `/examples/northstar-*`, `/guide`, `/privacy`; `307` auth redirect on `/workspace`, `/workspace/audits/new`, `/workspace/verifications/new`; `308` legacy redirect on `/operator`, `/operator/sign-in`, `/investigations/northstar-vulnerable`. |
| Chromium Playwright audit (`1440x900` & `390x844`) | **Observed & screenshotted** | `overflowX = 0` on all checked pages (`/`, `/sign-in`, `/examples`, `/examples/northstar-config-audit`). Visible `2px solid` keyboard focus outline verified on `/sign-in`. Submitting credentials without backend returns HTTP `503` with inline alert `"Authentication service is not configured yet."`. Screenshots saved: `.playwright-cli/p0-landing-desktop.png`, `p0-landing-mobile.png`, `p0-signin-desktop.png`, `p0-signin-mobile.png`, `p0-audit-example-desktop.png`, `p0-audit-example-mobile.png`. |

### 3.3 Observed UI & Accessibility Findings from Live Browser Inspection

- **Landing (`1440x900` & `390x844`):** Clean cool-neutral + emerald-graphite visual identity (`containment-theme.css`), zero horizontal overflow, zero console errors. Two minor issues: (a) mobile header (`390x844`) hides primary nav links (`Verify`, `Audit`, `Examples`, `Guide`) with no mobile menu toggle (only `cairn` + `Open workspace` remain in the header; links remain in page body/footer); (b) Next.js console warning that `/art/cairn-isolation-stack.png` is LCP and lacks `loading="eager"` / `priority`.
- **Sign-in (`1440x900` & `390x844`):** Contextual `returnTo` copy (`"Sign in to audit a repository."`), skip link (`"Skip to sign in"`), visible `2px solid` focus ring, honest OAuth unavailable copy (`"GitHub and Google sign-in is unavailable on this deployment."`), and clear `503` alert when backend is unconfigured.
- **Examples / Workspace visual split (`1440x900` & `390x844`):** `/examples/northstar-config-audit` (`p0-audit-example-desktop.png`, `p0-audit-example-mobile.png`) renders cleanly with zero overflow and a mobile drawer button, **but uses the older warm-paper + terracotta/red border stylesheet (`workspace.css` / `desk.css`)** rather than the approved cool-neutral + emerald-graphite palette used on `/` and `/sign-in`.

---

## 4. End-to-End Workflow Traces (Persisted State vs. Fixtures/Unavailable)

### 4.1 Workflow A — Audit a Repository

1. **Browser (`/workspace/audits/new`, `components/audit-intake.tsx`)**: User uploads a `.zip`/`.tar.gz` archive (with optional project label) or selects a connected GitHub repo + pinned ref.
2. **Next.js BFF (`/api/workspace/[...path]/route.ts`)**: Validates session cookie (`cairn_session`) and forwards request + `X-Cairn-Session` + `X-Cairn-API-Key` to Flask `/api/web/audits`.
3. **Flask API (`api/workspace_api.py:428-540`)**: Validates capability flag `CAIRN_FEATURE_APPLICATION_AUDIT` (note: defaults `false` in `api/app.py:43`, enabled via `docker-compose.yml`), stores archive under `CAIRN_UPLOAD_ROOT`, assigns `project_key` (**bug:** empty archive label collapses to `"arc:default"` at line `451-455`), reserves quota, and inserts `cairn_web_jobs` (`job_kind='application_audit'`, `status='queued'`) + `cairn_source_revisions`. Returns JSON (**minor bug:** `detail_url` still uses legacy `"/operator/..."` at lines `514, 538`).
4. **Worker (`scripts/audit_worker.py`) + Scanner (`Dockerfile.scanner` / `core/static_analyzer.py`)**: Leases queued job, runs static rules (`SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE`, `CFG-TLS-VERIFY`, `CFG-CORS-WILDCARD`, `CFG-HARDCODED-SECRET`, `DEP-OSV-ADVISORY`), writes `result` JSON + `cairn_findings` rows into PostgreSQL, removes uploaded archive on completion/purge.
5. **Result & Follow-up (`/workspace/audits/[id]`, `components/audit-report-view.tsx`)**: Reads persisted job/findings/triage/comparisons/turns; supports triage status updates (`cairn_findings` + `cairn_triage_events` keep observation immutable), revision comparison (`cairn_comparisons`), revocable share links (`cairn_shares`), JSON/Markdown/PDF export, and report Q&A (`cairn_report_turns`).

### 4.2 Workflow B — Verify a Finding

There are **two distinct backend flows** behind "Verify a finding":
1. **Evidence-backed Claim Review (`job_kind='claim_review'`, `components/claim-review-intake.tsx` → `POST /api/workspace/claim-reviews` → `api/workspace_api.py:613-710` → `core/claim_review.py`)**:
   - *Mode 1 (`saved_finding`):* Evaluates a saved audit finding against its audit result and persists a `claim_review` job. **Bug:** accepts arbitrary user-edited `claim` text while still evaluating only the original finding ID, stamping unrelated claims as `supported`.
   - *Mode 2 (`github_check_runs`):* Persists user-submitted JSON check runs. **Bug:** `claim-review-intake.tsx:103-106` pre-fills fictitious `acme/web-portal` / `40 × 'a'` / `ci / unit-tests: success`, and `core/claim_review.py:272` stores it as `"Recorded 1 of 1 GitHub check run(s)"` with no provenance flag separating user-entered text from live GitHub API data.
2. **Legacy Firecracker MicroVM Verification (`job_kind='legacy_verification'`, `POST /api/workspace/investigations` → `scripts/worker.py` → Celesto Firecracker)**:
   - Persists job + guest cleanup row (`cairn_guest_cleanup`) when Celesto is configured; unavailable without Celesto credentials (`api/app.py:45` also checks `CELESTO_API_TOKEN` whereas `.env.example` / `docker-compose.yml` declare `CELESTO_API_KEY`).

### 4.3 Persistence vs. Fixtures / Hardcoded / Unavailable Boundary

| Surface / Data | Actual Source |
| --- | --- |
| `/examples` & `/examples/[id]` | Static recorded fixtures (`seeds/01_runs.sql` / bundled JSON), clearly labeled as recorded examples. |
| Landing page workspace preview (`Inside the workspace.`) | Static illustrative HTML preview (`aria-hidden`) representing sample runs. |
| Workspace jobs, source revisions, findings, triage events, comparisons, shares, Q&A turns, sessions, deletion receipts | Real PostgreSQL tables via `WorkspaceStore` (when `api` + `db` are running). |
| Claim review GitHub CI intake default payload (`acme/web-portal`, `"a".repeat(40)`) | **Hardcoded fictional client defaults** (`claim-review-intake.tsx:103-106`) accepted verbatim by Flask API. |
| Live GitHub/Google OAuth, GitHub App repo fetch, Celesto microVM sandboxes, external LLM Q&A, live OSV lookup | **Unavailable / unconfigured** in this container; require real external credentials and network egress. |

---

## 5. Capability Classification Matrix

| Capability | Classification | Evidence (Routes, Code Paths, Commands, Screenshots) |
| --- | --- | --- |
| Public landing, `/examples`, `/guide`, `/privacy`, legacy redirects | **Observed working** | HTTP `200` / `308` live; `overflowX=0` at `1440x900` & `390x844` (`p0-landing-desktop.png`, `p0-landing-mobile.png`, `p0-audit-example-desktop.png`, `p0-audit-example-mobile.png`); `validate_reports.py --live` PASS. |
| Frontend static quality (`typecheck`, `lint`) & `/sign-in` unconfigured error handling | **Observed working** | `npm --prefix frontend run typecheck` & `lint` exit `0`; `/sign-in` submit returns HTTP `503` + `"Authentication service is not configured yet."` (`p0-signin-desktop.png`, `p0-signin-mobile.png`); `2px solid` focus ring verified. |
| Auth gate redirects (`/workspace*` → `/sign-in?returnTo=...`) | **Observed working** | Live HTTP `307` on `/workspace`, `/workspace/audits/new`, `/workspace/verifications/new` (`frontend/src/proxy.ts`). |
| Audit summary honesty when checks are `partial` or `failed` | **Observed broken** | Direct Python run on `fixtures/audit_ambiguous_syntax` & `fixtures/audit_express_*`: `core/static_analyzer.py:1547-1558` emits `outcome="no_findings_in_assessed_checks"` / `"No findings in the assessed checks"`; `audit-report-view.tsx:388` prints *"All assessed static rules completed cleanly"*. |
| Revision comparison safety & baseline selection | **Observed broken** | Direct Python run comparing `audit_vulnerable_flask` vs. unrelated `audit_tls_and_keys`: `api/workspace_api.py:451-455` collapses blank labels to `"arc:default"`; `api/workspace_store.py:1062-1088` allows future audits as baselines; `core/comparison.py:195-214` omits path existence checks and marks missing `app/config.py` as `no_longer_observed` instead of `not_comparable`. |
| Claim review (`saved_finding` integrity & manual CI defaults) | **Observed broken** | Direct Python run: arbitrary text `"The README declares an MIT license."` returns `verdict: "supported"` against `SRC-FLASK-COOKIE` (`api/workspace_api.py:669-706`). `claim-review-intake.tsx:103-106` pre-fills fictional `acme/web-portal` CI success accepted as recorded GitHub check runs (`core/claim_review.py:272`). |
| Grounded report Q&A suggested prompt `"Why was this flagged?"` | **Observed broken** | `report-conversation.tsx:210` offers `"Why was this flagged?"`, but `api/report_conversation.py:57-96,342-348` returns `"The saved evidence does not answer this question."` with `0` citations (reproduced in Python). |
| Static audit progress UI & empty workspace CTA hierarchy | **Observed broken** | `verification-detail.tsx:276-356` hardcodes 5-phase Firecracker/Celesto guest-telemetry bar for `application_audit` jobs; `workspace-dashboard.tsx:114-153` makes `Verify a report` primary over `Audit an application` and shows search/table chrome when empty. |
| Capability env var checks & legacy `/operator/...` API `detail_url` | **Observed broken** | `api/app.py:45-47` checks `CELESTO_API_TOKEN` & `GITHUB_APP_ID` while `.env.example`/`docker-compose.yml` use `CELESTO_API_KEY` & `GITHUB_APP_SLUG`; `api/workspace_api.py:514,538,667,706,771` still emit `/operator/...` URLs. |
| Visual cohesion between public site and workspace/examples + mobile landing nav | **Observed broken** | `p0-audit-example-desktop.png` / `p0-audit-example-mobile.png` use warm cream + red borders (`workspace.css`/`desk.css`) vs. cool-neutral + emerald (`containment-theme.css`); mobile `/` hides nav links (`Verify`, `Audit`, `Examples`, `Guide`). |
| Email/password register/login (`scrypt`), session revocation, OAuth linking, account export, re-auth account deletion + receipt | **Present in code only** (live verification blocked by missing Flask/PostgreSQL here) | Implemented in `api/workspace_api.py`, `api/workspace_store.py:1173-1308`, `migrations/007_email_password_auth.sql`, `frontend/src/components/settings-view.tsx`, `frontend/src/app/api/auth/[provider]/callback/route.ts`. |
| Audit worker lease loop, finding triage persistence, share links, exports, purge | **Present in code only** (live verification blocked here) | Implemented in `scripts/audit_worker.py`, `api/workspace_store.py`, `migrations/001..006.sql`; covered by `tests/test_phase2..6*.py` (last run on host Compose prior to `542c880`). |
| Full-stack Flask + PostgreSQL + `audit_worker` + `static-scanner` (`tree_sitter`) + Playwright E2E | **Blocked by configuration / environment** | No Docker, PostgreSQL, `pip`, `flask`, `psycopg`, `pytest`, or `tree_sitter` in this container; env vars unset. |
| Live GitHub/Google OAuth, GitHub App repo browsing, Celesto Firecracker sandboxes, live OSV / LLM Q&A | **Blocked by configuration** | OAuth/App/Celesto/LLM secrets unset; `/api/session` accurately reports providers `false` and dependencies `unavailable`. |
| Email address verification, password reset/recovery, password change, MFA/2FA | **Missing** | Not present in `migrations/007_email_password_auth.sql`, `api/workspace_api.py`, or `settings-view.tsx`. |
| Persistent personal projects entity (`cairn_projects` table & project pages) | **Missing** | Only implicit string `project_key` exists on `cairn_source_revisions` / `cairn_web_jobs`. |

---

## 6. Top 3 Issues Undermining the First User Journey

1. **False Clean Audit & False Fix Comparison Signals (Evidence Credibility):**
   Partial or failed static checks still produce `"No findings in the assessed checks"` and UI text claiming all rules completed cleanly (`core/static_analyzer.py:1547-1558`, `audit-report-view.tsx:388`). Worse, default archive keys (`"arc:default"`), missing chronological baseline filtering, and unchecked file removals let unrelated archives compare as `comparable: true` and falsely label missing files as `no_longer_observed` (`api/workspace_api.py:451-455`, `api/workspace_store.py:1062-1088`, `core/comparison.py:195-214`).
2. **Claim Verification Integrity & Fictional CI Defaults:**
   `saved_finding` claim review rubber-stamps arbitrary user-edited text as `supported` (`api/workspace_api.py:669-706`), while `claim-review-intake.tsx:103-106` pre-fills fictional `acme/web-portal` GitHub check runs that the backend stores as recorded GitHub check evidence (`core/claim_review.py:272`). This directly contradicts Cairn's evidence-first promise.
3. **First-Session Workspace Friction, Misleading Progress/Q&A & Visual Split:**
   A new user landing in `/workspace` sees `Verify a report` styled above `Audit an application` plus empty filter/table chrome (`workspace-dashboard.tsx:114-153`), sees a hardcoded Firecracker/Celesto microVM guest-telemetry screen while waiting for a static audit (`verification-detail.tsx:276-356`), clicks the suggested Q&A chip `"Why was this flagged?"` and gets `"The saved evidence does not answer this question."` (`report-conversation.tsx:210`, `api/report_conversation.py:342-348`), and crosses an abrupt visual discontinuity from cool-neutral/emerald (`/`, `/sign-in`) to warm-paper/terracotta (`/examples/*`, `/workspace/*`).

---

## 7. Keep vs. Change Recommendations

- **Keep:**
  - Public landing page (`/`), wordmark, isometric artwork, `/sign-in` layout and honest unavailable-provider states, and the cool-neutral + emerald-graphite visual direction (`containment-theme.css`).
  - Existing PostgreSQL schema (`migrations/001..007.sql`), `WorkspaceStore` separation of `cairn_findings` observations from `cairn_triage_events` workflow state, revocable `cairn_shares`, account export/deletion with receipts, framed `sha256-framed-v2` source digests, and `/operator/*` → `/workspace/*` compatibility redirects.
  - Deterministic static analysis usable with AI completely disabled.
- **Change:**
  - Fix audit outcome classification (`no_findings_in_assessed_checks` vs. `incomplete_coverage` / `partial` / `failed`), comparison comparability rules (require same project/revision lineage + file existence + rule version check; emit `Cannot compare` when uncertain), and claim-review provenance/binding.
  - Unify workspace & example screens onto the approved cool-neutral + emerald-graphite design tokens; make **Audit a repository** the clear empty-workspace primary action with **Verify a finding** separately accessible; replace the Firecracker progress stepper on static audits with real `application_audit` stages (`validating` → `analyzing` → `publishing`); fix `"Why was this flagged?"` deterministic Q&A; update legacy `/operator/...` API `detail_url` values and fix the `CELESTO_API_KEY`/`GITHUB_APP_SLUG` capability env checks; add mobile nav access on `/`.

---

## 8. Proposed First-Release Milestones (Pending Owner Approval)

### Milestone 1 — First Session, Honest Audit Intake/Progress & Visual Cohesion (Proposed Next Step)
- **Scope:** Unblock and polish the path from `/sign-in` → empty `/workspace` → `/workspace/audits/new` → live audit progress/failure/cancel → `/workspace/audits/[id]` using the approved cool-neutral + emerald-graphite palette.
- **Numbered Acceptance Criteria:**
  1. Empty `/workspace` leads with one clear primary action (**Audit a repository**), keeps **Verify a finding** separately accessible, hides empty filter/table clutter, and derives counts from persisted jobs only.
  2. `verification-detail.tsx` renders job-kind-appropriate progress stages (`validating`/`analyzing`/`publishing` for `application_audit`, Firecracker stages only for `legacy_verification`) plus clear failure, cancellation, and retry states.
  3. `core/static_analyzer.py` and `audit-report-view.tsx` never label partial or failed check runs as clean (`"No findings in the assessed checks"` only when all applicable checks completed cleanly; explicit partial/failed coverage banner otherwise).
  4. `api/workspace_api.py` returns `/workspace/...` `detail_url` paths (preserving `/operator/*` redirects) and `api/app.py` aligns capability checks with `.env.example`/`docker-compose.yml` (`CELESTO_API_KEY`, `GITHUB_APP_SLUG`).
  5. Workspace and `/examples/*` views adopt the approved emerald/graphite/cool-neutral tokens, landing mobile header provides accessible navigation to `Verify`, `Audit`, `Examples`, and `Guide`, and hero LCP image sets `priority`/`loading="eager"`.
- **Prerequisites:** Owner approval of Milestone 1; confirm whether full-stack verification will run in an environment with Docker + PostgreSQL + Python venv (or if this container will verify frontend/pure-Python + unit tests while host runs Compose `pytest`/E2E).
- **Migration / Rollback Implications:** None (zero schema changes in Milestone 1).

### Milestone 2 — Finding Review, Claim Verification Integrity, Comparison Safety & Optional Projects
- **Scope:** Make finding inspection, claim verification, deterministic Q&A, and revision comparison trustworthy; optionally introduce persistent personal projects (`cairn_projects`) if approved.
- **Numbered Acceptance Criteria:**
  1. Comparing audits requires compatible project/source lineage (no implicit `"arc:default"` collision), excludes later audits as baselines, checks file presence in candidate inventory + rule version parity, and classifies unverified disappearances as **Cannot compare** rather than **No longer observed**.
  2. `saved_finding` claim review binds the claim statement to the cited finding (or marks custom assertions as unverified/requires evidence rather than stamping `supported`); manual CI intake removes fictional `acme/web-portal` defaults and explicitly tags user-submitted check JSON as *user-supplied (unverified by GitHub)* unless fetched via authenticated provider API.
  3. Suggested Q&A prompt `"Why was this flagged?"` (and all visible prompt chips) resolves deterministically from saved finding evidence with explicit file/line citations and works with AI disabled.
  4. *(Conditional on owner approval)* Persistent personal projects (`008_projects.sql`): additive `cairn_projects` table + nullable `project_id` FK on `cairn_source_revisions`/`cairn_web_jobs` backfilled from existing `project_key`, keeping all existing `/workspace/audits/[id]` URLs, `project_key` reads, and account ownership intact; reversible by dropping the nullable column/table without deleting audit records.
- **Prerequisites:** Milestone 1 merged and verified; owner decision on whether `cairn_projects` belongs in Release 1.

### Milestone 3 — Account & Data Lifecycle Hardening
- **Scope:** Close approved auth gaps and verify full account lifecycle (session expiry, revocation, OAuth linking, export, deletion, cross-account isolation, and historical record preservation).
- **Numbered Acceptance Criteria:**
  1. Server-side ownership checks verified across audits, findings, comparisons, exports, shares, and Q&A turns (cross-account requests denied with `404`/`403`; expired/revoked sessions rejected).
  2. Approved password lifecycle gaps implemented: password change (in `/workspace/settings`) and, if approved for public password launch, email verification & password reset tokens (`009_auth_tokens.sql` with hashed single-use expiring tokens, additive & safely rollbackable) with honest unconfigured-mailer state when SMTP is absent.
  3. Existing accounts (`cairn_accounts`, `cairn_credentials`, `cairn_identities`) retain full access to historical audits/findings through migration without forced re-registration.
- **Prerequisites:** Owner decision on public password-launch requirements (email verification + password recovery + outbound email provider) vs. invite/local-only password mode for Release 1.

### Milestone 4 — Full-Stack Release Verification & Staging Handoff
- **Scope:** Run the full Docker Compose stack (`db`, `api`, `audit-worker`, `static-scanner`, `frontend`) against isolated test data, run `pytest`, Playwright E2E, migration forward + restore/rollback drill, production Next.js standalone build, WCAG 2.2 AA accessibility check, and write staging prerequisites + operator handoff.
- **Numbered Acceptance Criteria:**
  1. Fresh database migration (`001`..latest) + backup/restore drill verified on PostgreSQL.
  2. Complete `pytest` suite (including `WorkspaceStore` tests and new regression tests for Milestones 1–3) passes with zero unrecorded skips.
  3. Playwright E2E covers fresh account → empty workspace → archive audit → findings/coverage → triage → comparable & incomparable comparison → claim review → sign-out & sign-in reopen → export & deletion.
  4. Desktop (`1440x900`) and mobile (`390x844`) screenshots, keyboard/focus/contrast/reduced-motion checks, and staging secrets checklist documented with any remaining external-provider verification gaps explicitly stated.

---

## 9. Decisions Requiring Owner Input Before Implementation

1. **Approve Milestone 1 scope?** Confirm we should start with Milestone 1 (first-session workspace/intake/progress UX, honest partial/failed audit coverage, capability/URL bug fixes, and visual cohesion on `/workspace` + `/examples`).
2. **Persistent personal projects (`cairn_projects`) in Release 1?** Should Milestone 2 include the additive `cairn_projects` schema + project history views, or defer persistent projects until after Release 1 and use explicit archive project labels first?
3. **Manual CI check-run submission in `Verify a finding`:** Should Release 1 keep user-supplied CI JSON with an explicit *"User-supplied assertion (not provider-verified)"* provenance badge (and remove the fictional `acme/web-portal` default), or hide/disable GitHub CI claim submission until live GitHub App / OAuth check-run fetch is configured?
4. **Password authentication scope for Release 1:** Will Release 1 ship public self-signup with email/password (requiring email verification + password reset + an outbound email provider in Milestone 3), or remain OAuth + invite/local password first while adding password change only?
5. **Root `/package.json` workspaces:** You intentionally removed `"workspaces": ["frontend"]` from `/package.json`. Should we keep it removed (requiring `npm --prefix frontend ci` for frontend installs) or document/adjust the root dev script in Milestone 1?

---

## 10. Resumption Checkpoint

- **Reviewed upstream commit:** `542c880c149a4b3ff7a7c87af9249bde37f6194c` (`refs/heads/main`, no `.git` in workspace).
- **Phase 0 status:** Approved by owner (along with Milestone 1 execution, mandatory persistent projects in Milestone 2, manual CI retention with explicit provenance, full email/password + OAuth lifecycle in Milestone 3, and root `/package.json` compatibility).
- **Milestone 1 status:** **Completed** — see `/docs/MILESTONE1_COMPLETION.md` for implemented changes, independent verification evidence vs. infrastructure-blocked checks, canonical commands, and Master Product Roadmap mapping.
- **Milestone 2 status:** **Completed** — see `/docs/MILESTONE2_COMPLETION.md` for additive `008_projects.sql` persistent projects, revision comparison safety, claim binding + explicit CI provenance, grounded Q&A fixes, and honest verification matrix.
- **Milestone 3 status:** **Completed** — see `/docs/MILESTONE3_COMPLETION.md` for additive `009_auth_lifecycle.sql`, pure-Python RFC 6238 TOTP & recovery codes (`core/auth_security.py`), configurable email provider (`core/mailer.py`), full email/password + 2FA endpoints, `/forgot-password`, `/reset-password`, `/verify-email`, `/workspace/settings` Account Security panel, and honest verification boundaries.
- **Milestone 4 status:** **Completed** — see `/docs/MILESTONE4_RELEASE_HANDOFF.md` and `/docs/product/PROGRESS.md` for `docker-compose.yml`/`api/app.py` release alignment fixes, `scripts/verify_release.sh`, cross-milestone regression tests, multi-viewport WCAG 2.2 AA audit, PostgreSQL migration/backup/restore/rollback runbook, and persistent `docs/product/*` documentation.
- **Preserved local files:** `/package.json` (kept `"workspaces"` removed; root scripts self-heal `frontend/node_modules` via `npm --prefix frontend ci`), `/docs/product/PRODUCT_SPEC.md` (user-created), `/frontend/next.config.ts`, `/frontend/scripts/prepare-standalone.mjs`.
- **Next authorized step:** **Release 1 (Milestones 1–4) is complete up to the container infrastructure boundary. Waiting for owner staging acceptance and explicit authorization before starting any post-Release-1 roadmap phase.**
