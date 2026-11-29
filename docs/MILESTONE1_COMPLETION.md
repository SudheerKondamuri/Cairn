# Cairn — Milestone 1 Completion Report, Verification Evidence & Master Roadmap Mapping

> **Status:** Milestone 1 **Complete** (awaiting explicit owner authorization to begin Milestone 2).
> **Scope Executed:** Milestone 1 only (first-session onboarding, honest audit intake/coverage/progress, provenance & manual CI honesty, canonical navigation & mobile nav, accessibility, visual cohesion across authenticated workspace and public evidence pages, root `package.json` verification, and master roadmap mapping). Zero database schema migrations or Milestone 2/3 changes were introduced.

---

## 1. Milestone 1 Implemented Changes

### 1.1 Honest Audit Coverage & Outcome Classification (Backend + Frontend)
- **`/core/static_analyzer.py`**: Added shared `summarize_audit_coverage(checks, findings)` returning `(headline, outcome)` with explicit distinction between:
  - `findings_present` (appending incomplete-check count when any check is `partial` or `failed`)
  - `checks_failed` (when applicable checks failed and none completed cleanly)
  - `no_findings_with_incomplete_coverage` (`"No findings in completed checks (incomplete coverage)"`)
  - `no_supported_checks_applied` (`"No supported checks applied"`)
  - `no_findings_in_assessed_checks` (only when applicable checks completed cleanly with zero partial/failed checks)
- **`/core/advisory.py`**: Reused `summarize_audit_coverage` in `_recompute_summary` so post-OSV summary recomputation preserves partial/failed coverage truthfulness.
- **`/frontend/src/lib/audit-coverage.ts`** *(new)*: Pure presentation model `summarizeAuditPresentation` deriving accurate assessed/partial/failed/skipped counts, semantic badge tone (`alert` / `warn` / `verified` / `neutral`), truthful empty-findings explanations, and incomplete-coverage warning notices.
- **`/frontend/src/lib/reports.ts`**: Added explicit verdict labels for `no_findings_with_incomplete_coverage` (`"Incomplete coverage"`) and `checks_failed` (`"Checks failed"`).
- **`/frontend/src/components/audit-report-view.tsx`** & **`/frontend/src/components/catalog.tsx`**: Replaced misleading clean-status rendering with `summarizeAuditPresentation`, semantic alert/warn/clean badges, an inline incomplete-coverage banner with direct jump to the `Coverage & gaps` tab, and honest check-row status badges.
- **`/tests/test_phase3_audit_slice.py`**: Updated expected outcome (`no_findings_with_incomplete_coverage`) and canonical `/workspace/audits/` `detail_url` assertions.

### 1.2 Honest Progress Indicators Reflecting Backend State
- **`/frontend/src/lib/job-progress.ts`** *(new)*: Pure workflow progress state machine `buildJobProgressModel` mapping:
  - `application_audit` → 4 static scanner stages (`Queued` → `Validating` → `Analyzing` → `Publishing`), accurate static-scanner log labels, waiting copy, and retry CTA (`/workspace/audits/new`).
  - `claim_review` → 4 claim-evaluation stages (`Queued` → `Validating` → `Analyzing` → `Evaluating`), accurate evidence-evaluation copy, and retry CTA (`/workspace/verifications/new`).
  - `legacy_verification` → 5 Firecracker microVM stages (`Queued` → `Provisioning` → `Running` → `Verifying` → `Finalizing`), preserving guest-telemetry progress solely for microVM runs.
- **`/frontend/src/components/verification-detail.tsx`**: Replaced hardcoded 5-stage Firecracker/guest-telemetry progress bar with `buildJobProgressModel`, dynamic `data-steps="4"` / `data-steps="5"` pipeline rendering, live stage chips, and workflow-accurate error, cancellation, and retry states.

### 1.3 First-Session Workspace, Workflow Clarity & Manual CI Provenance
- **`/frontend/src/components/workspace-dashboard.tsx`**: Promoted **Audit a repository** as the primary onboarding action and primary empty-workspace CTA, kept **Verify a finding** clearly distinct as the secondary workflow, hid empty search/filter/table clutter when no runs exist, and added a 3-step onboarding guide (`01 · Repository audit`, `02 · Claim verification`, `03 · Recorded proof`).
- **`/frontend/src/components/audit-intake.tsx`** & **`/frontend/src/components/activity-history.tsx`**: Standardized primary workflow wording to **Audit a repository** with **Verify a finding** as the distinct secondary path; styled gated scanner notices with `.inline-warning`.
- **`/frontend/src/components/claim-review-intake.tsx`**: Removed fictional production defaults (`acme/web-portal`, `"a".repeat(40)`, `ci / unit-tests`), added client validation (`owner/name`, 40-character hexadecimal SHA, non-empty check name), and added explicit provenance badges differentiating **Provider-fetched evidence** (GitHub API) vs. **User-supplied evidence · Not provider-authenticated**.
- **`/frontend/src/components/audit-report-view.tsx`**, **`/frontend/src/components/claim-review-view.tsx`**, **`/frontend/src/components/report-view.tsx`**, & **`/frontend/src/app/guide/page.tsx`**: Added explicit provenance chips distinguishing **Static analysis observation**, **Provider-fetched evidence**, **User-supplied evidence**, and **Historical recorded evidence**, and aligned `/guide` workflow terminology.

### 1.4 Canonical Navigation, Capability Parity, Mobile Nav & Visual Cohesion
- **`/api/workspace_api.py`**: Updated `detail_url` responses from legacy `/operator/audits/...` and `/operator/investigations/...` to canonical `/workspace/audits/...` and `/workspace/verifications/...` (existing `/operator/*` HTTP 308 compatibility redirects in `frontend/src/proxy.ts` remain intact).
- **`/api/app.py`**: Aligned `CAPABILITY_CLOUD_ISOLATION` (accepting `CELESTO_API_KEY` or `CELESTO_API_TOKEN`) and `CAPABILITY_GITHUB_APP` (accepting `GITHUB_APP_ID` or `GITHUB_APP_SLUG`) with `.env.example` and `docker-compose.yml`.
- **Landing page preserved & mobile nav added**: Kept approved desktop landing page (`/frontend/src/app/page.tsx`, CSS modules, branding, illustrations, copy) intact; added accessible mobile navigation menu (`<= 920px`, Escape and outside-click close) in `/frontend/src/components/landing/landing-mobile-nav.tsx` and added `priority` to LCP hero/sign-in illustrations (`/frontend/src/app/page.tsx`, `/frontend/src/app/sign-in/page.tsx`).
- **Workspace & public evidence visual cohesion**: Extended Cairn's cool-neutral/graphite/emerald palette (`#166e60`, `#102724`, `#e4eae9`, `#f4f7f6`, `#5bc7b2`) across `/frontend/src/app/globals.css`, `/frontend/src/app/workspace.css`, and `/frontend/src/app/icon.svg`, removing legacy warm-cream/terracotta accents (including `.catalog-feature` and `.feature-glyph`), improving dark-theme legibility, adding `+ Audit a repository` and `+ Verify a finding` links to the workspace mobile drawer (`/frontend/src/components/workspace-shell.tsx`), and eliminating mobile orphan metadata separators (`.hero-meta-dot`).
- **`/frontend/tests/milestone1.test.ts`** *(new)*: Unit test suite verifying `buildJobProgressModel` and `summarizeAuditPresentation`.

---

## 2. Root `package.json` Review & Canonical Commands

Root `/package.json` keeps `"workspaces"` removed (as approved) and delegates cleanly via `npm --prefix frontend run ...`:
- `npm --prefix frontend ci` — Canonical frontend dependency installation (populates `frontend/node_modules` reliably without root workspace hoisting).
- `npm run dev` (`npm --prefix frontend run dev`) — Start Next.js development server on port `3000`.
- `npm run build` (`npm --prefix frontend run build`) — Production Next.js build + standalone bundle preparation.
- `npm run lint` (`npm --prefix frontend run lint`) — ESLint verification across `frontend/`.
- `npm --prefix frontend run typecheck` — TypeScript `tsc --noEmit` check.
- `node --experimental-strip-types --test frontend/tests/milestone1.test.ts` — Pure-logic Milestone 1 unit tests.
- `python3 scripts/validate_reports.py --live` — Validate bundled submission report fixtures.

---

## 3. Verification Matrix & Evidence Boundary

| Category | Scope / Item | Status & Evidence |
| --- | --- | --- |
| **Independently verified (automated)** | Pure frontend logic (`buildJobProgressModel`, `summarizeAuditPresentation`) | **PASS** — `node --experimental-strip-types --test frontend/tests/milestone1.test.ts` (4/4 tests passed). |
| **Independently verified (automated)** | Python static coverage summarization & real fixtures (`audit_ambiguous_syntax`, `audit_vulnerable_flask`, `audit_clean_flask`, `audit_express_vulnerable`) | **PASS** — `analyze_source_tree` returns `no_findings_with_incomplete_coverage` for partial/incomplete fixtures (`audit_ambiguous_syntax`, `audit_express_vulnerable` without `tree_sitter`), `findings_present` for `audit_vulnerable_flask`, and `no_findings_in_assessed_checks` for `audit_clean_flask`. |
| **Independently verified (automated)** | Python syntax check & report fixture validation | **PASS** — `python3 -m py_compile core/static_analyzer.py core/advisory.py api/app.py api/workspace_api.py tests/test_phase3_audit_slice.py` and `python3 scripts/validate_reports.py --live`. |
| **Independently verified (automated)** | Next.js production build & ESLint | **PASS** — `npm run build` (`compile_applet`) and `npm run lint` (`lint_applet`) both exited `0` with zero errors. |
| **Independently verified (live Chromium browser)** | Desktop (`1440x900`) & Mobile (`390x844`) visual & interaction checks across `/`, `/examples`, `/examples/northstar-config-audit` (`Overview` + `Coverage & gaps`), `/examples/northstar-vulnerable`, `/sign-in`, `/guide` (light & dark themes) | **PASS** — Inspected rendered screenshots; 0 console errors, 0 console warnings (LCP warnings resolved), 0 page errors, `overflowX: false` on every viewport; landing mobile nav open/Escape-close verified; workspace mobile drawer verified; polish pass resolved `.catalog-feature` glyph color, mobile `.hero-meta-dot` wrapping, `/sign-in` LCP priority, and `/guide` terminology. |
| **Implemented (typechecked & linted, live DB flow unverified here)** | Authenticated workspace UI components (`WorkspaceDashboard`, `AuditIntake`, `ClaimReviewIntake`, `VerificationDetail`, `ClaimReviewView`, `ActivityHistory`), Flask `detail_url` & capability flag fixes | Implemented, compiled cleanly, and unit-tested where decoupled; live authenticated `/workspace/*` pages redirect to `/sign-in` here because PostgreSQL + Flask API are not running in this container. |
| **Covered by historical test evidence** | Backend `pytest` suite (`99` tests in `tests/test_*.py`) and Playwright E2E suite (`49` tests in `frontend/tests/e2e/*.spec.ts`) | Last run on host Docker Compose prior to commit `542c880` and Milestone 1 changes (`docs/WORKSPACE_RELEASE.md`); must be re-executed on a full-stack host in Milestone 4 (and updated for new `detail_url`/outcome assertions). |
| **Verification blocked by missing infrastructure** | PostgreSQL `WorkspaceStore` integration, Flask `/api/web/*` runtime, `audit_worker.py` lease loop, isolated `static-scanner` (`tree_sitter`), live authenticated browser sessions | Blocked in this container by absent PostgreSQL, Docker/Compose, and Python third-party packages (`flask`, `psycopg`, `pytest`, `tree_sitter`, `requests`). |
| **External integration acceptance pending** | Live GitHub App repo/ref fetch, GitHub & Google OAuth sign-in/linking, Celesto Firecracker microVM reproduction, live OSV.dev advisory egress, external LLM endpoint, outbound email provider | Credentials and external service sandboxes are unset in this container; honest unavailable states verified on `/sign-in` and `/api/session`. |

---

## 4. Master Product Roadmap Mapping & Dependencies

The 4 stabilization milestones establish the verified Release 1 foundation and map directly into the comprehensive Cairn Master Product Roadmap:

| Master Roadmap Area | Release 1 Foundation Milestone | Dependencies & Post-R1 Evolution |
| --- | --- | --- |
| **1. Complete design system & application shell** | **Milestone 1 (Complete)** | Approved emerald/graphite/cool-neutral tokens, landing preservation, mobile nav, canonical `/workspace/*` routes, and provenance chips now unified. Post-R1: shared design token package & expanded component library. |
| **2. Personal & organizational workspaces** | **Milestone 1** (personal workspace UX) → **Milestone 2** (project ownership model) | Milestone 2 designs `cairn_projects` with `owner_account_id` + extensible org-ready foreign-key/scoping conventions so post-R1 organizations (`cairn_organizations`, memberships, RBAC) layer additively without breaking personal workspaces. |
| **3. Persistent projects** | **Milestone 2 (Approved — Mandatory for R1)** | Additive migration (`008_projects.sql`) creating `cairn_projects` + nullable `project_id` on `cairn_source_revisions`/`cairn_web_jobs` backfilled from existing `project_key`; preserves existing `/workspace/audits/[id]` URLs, account ownership, and historical evidence; enables future org ownership, collaboration, revision history, and project-level settings. |
| **4. Defensive static analysis & dependency review** | **Milestone 1** (honest coverage outcomes) → **Milestone 4** (`static-scanner` + `tree_sitter` verification) | Depends on `Dockerfile.scanner` (`tree_sitter`) and optional OSV egress in full-stack verification. Post-R1: broader language/framework rulesets and SBOM/lockfile depth. |
| **5. Findings & remediation management** | **Milestone 1** (honest coverage/findings UI) → **Milestone 2** (grounded Q&A + claim binding) | Builds on existing immutable `cairn_findings` + append-only `cairn_triage_events`. Milestone 2 fixes deterministic Q&A (`"Why was this flagged?"`) and `saved_finding` claim binding. Post-R1: assignments, SLA tracking, remediation PR guidance. |
| **6. Revision-linked evidence comparison** | **Milestone 2 (Approved)** | Depends on Milestone 2 `cairn_projects` lineage (eliminating `"arc:default"` collisions), chronological baseline filtering, file-existence verification, and rule-version parity (`not_comparable` when uncertain). |
| **7. Configurable AI providers & local models** | **Milestone 2** (deterministic Q&A baseline) → **Milestone 4** (external endpoint verification) | Preserves offline deterministic lookup by default; supports admin-configured and user-supplied OpenAI-compatible/local endpoints. Post-R1: provider presets and per-project model policies. |
| **8. AI privacy & data-sharing controls** | **Milestone 1–2** (provenance & explicit opt-in) | Preserves zero-forwarding on destination switch and per-run OSV consent. Post-R1: organization-wide AI redaction policies and audit logs. |
| **9. Reports & governance** | **Milestone 1** (provenance & coverage honesty) → **Milestone 4** (export/share E2E) | Preserves JSON/Markdown/PDF exports, revocable share links, 30-day retention dates, and non-secret diagnostics. Post-R1: executive compliance packets and signed attestations. |
| **10. Team collaboration & integrations** | **Milestone 2** (project structure + GitHub CI provenance) → **Post-R1** | Milestone 2 establishes project entities and clean provider-fetched vs. user-supplied CI provenance. Post-R1: GitHub PR checks, webhooks, Slack/issue-tracker integrations, multi-member comments. |
| **11. Navigation & productivity utilities** | **Milestone 1** (canonical routes, breadcrumbs, mobile nav) | Post-R1: command palette, saved filters, keyboard shortcuts across finding lists. |
| **12. Complete account & organization settings** | **Milestone 3 (Approved — Full Account Lifecycle)** | Full email/password lifecycle alongside GitHub & Google OAuth: registration, email verification, password reset, password change, secure account linking, session management/revocation, account recovery, account export/deletion, optional 2FA, and a configurable email provider interface (with honest unconfigured states). Preserves existing accounts (`cairn_accounts`, `cairn_credentials`, `cairn_identities`). Post-R1: organization settings & SSO/SCIM. |
| **13. Billing & subscriptions** | **Post-R1** | Builds on existing quota/reservation foundation (`cairn_trial`, `cairn_reservations`, `cairn_allowance_requests`) and organization workspaces. |
| **14. Administration & support** | **Milestone 3–4** (admin audit/allowance verification) → **Post-R1** | Existing `/workspace/admin` and `cairn_admin_audit` verified under Milestone 3–4 RBAC checks; post-R1 support impersonation controls and operational dashboards. |
| **15. Production engineering & release verification** | **Milestone 4 (Approved)** | Full Docker Compose stack verification: fresh + upgrade DB migrations (`001`..latest), backup/restore drill, complete `pytest` + Playwright E2E suite, WCAG 2.2 AA audit, staging secrets checklist, and external-provider acceptance sign-off. |

---

## 5. Infrastructure-Dependent Release Checklist (Tracked for Milestone 4 / Host Verification)

- [ ] Run full Docker Compose stack (`db`, `api`, `audit-worker`, `static-scanner`, `frontend`) with PostgreSQL.
- [ ] Run complete `pytest` suite (`tests/test_*.py`), including `test_phase3_audit_slice.py` updated for `no_findings_with_incomplete_coverage` and canonical `/workspace/audits/` `detail_url`.
- [ ] Verify live authenticated browser flows (`/sign-in` → empty `/workspace` onboarding → `/workspace/audits/new` → live 4-stage static audit progress → `/workspace/audits/[id]` → `/workspace/verifications/new` manual CI validation & provenance).
- [ ] Verify `SRC-EXPRESS-COOKIE` AST rule inside isolated `static-scanner` container (`tree_sitter`).
- [ ] Run external-provider acceptance checks with real credentials: GitHub OAuth, Google OAuth, GitHub App repository/check-run fetch, Celesto Firecracker microVM reproduction, live OSV advisory query, and configured email provider (Milestone 3).

---

## 6. Resumption Checkpoint

- **Milestone 1:** Complete and verified within available environment constraints.
- **Temporary verification artifacts:** Cleaned up (`/.playwright-cli/m1-shots/` and `/tmp/m1-*.png` removed).
- **Next Authorized Step:** **None — waiting for explicit owner authorization to begin Milestone 2** (additive persistent projects `cairn_projects`, revision comparison safety, `saved_finding` claim-binding integrity, and deterministic `"Why was this flagged?"` Q&A fixes).
