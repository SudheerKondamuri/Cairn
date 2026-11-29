# Cairn — Milestone 2 Completion Report

**Date:** 2026-11-29  
**Milestone:** Milestone 2 — Persistent Projects, Revision Comparison Safety, Claim Verification Integrity & Grounded Q&A  
**Status:** Completed (awaiting owner authorization to begin Milestone 3)

---

## 1. Summary of Implemented Deliverables

### 1.1 Mandatory Persistent Projects (Additive & Backward-Compatible)
- **Database Migration (`/migrations/008_projects.sql`):**
  - Additive, idempotent `cairn_projects` table supporting personal ownership (`owner_account_id`), future organization ownership (nullable `organization_id`), unique per-owner `project_key`, `slug`, `name`, `description`, `source_kind` (`archive`, `github_repository`, `mixed`), `repository_id`, `repository_full_name`, `default_ref`, `settings` JSONB, `archived_at`, and timestamps.
  - Nullable `project_id` foreign key (`ON DELETE SET NULL`) added to `cairn_source_revisions` and `cairn_web_jobs` with supporting indexes.
  - Safe idempotent backfill from existing `cairn_source_revisions` excluding blank, legacy `'arc:default'`, and `'arc_unscoped:%'` keys.
  - Preserves all existing records, account ownership, historical evidence, and existing `/workspace/audits/[id]` URLs. Rollback safely drops nullable `project_id` columns and `cairn_projects` without deleting audit or finding evidence.
- **Backend Store & API (`/api/workspace_store.py`, `/api/workspace_api.py`, `/core/static_analyzer.py`, `/scripts/audit_worker.py`):**
  - Added parameterized, owner-scoped `list_projects`, `create_project`, `ensure_project`, `get_project`, and `update_project` methods to `WorkspaceStore`.
  - Added `GET/POST /api/web/projects` and `GET/PATCH /api/web/projects/<project_id>` with strict ID validation (`^prj-[a-zA-Z0-9-]{4,64}$`) and server-side ownership checks.
  - Linked audits submitted with `project_id`, named `archive_project`, or GitHub repository identity to persistent projects automatically; propagated `project_id` through worker manifests into audit results and attached project summaries on `GET /api/web/audits/<job_id>`.
  - Updated `export_account_data` to include owned projects and `delete_workspace` to clean up project links and rows.
- **Frontend BFF & Workspace UI:**
  - Extended `/frontend/src/app/api/workspace/[...path]/route.ts` with authenticated, same-origin CSRF-checked `GET`/`POST`/`PATCH` proxy handlers for `/api/workspace/projects` and `/api/workspace/projects/<project_id>`.
  - Forwarded validated optional `project_id` in `/frontend/src/app/api/workspace/audits/route.ts` and `/frontend/src/app/api/repositories/audit/route.ts`.
  - Created `/workspace/projects` (`projects-view.tsx`) with search, active/archived toggle, KPI strip, inline project creation form, project cards, and empty state.
  - Created `/workspace/projects/[id]` (`project-detail-view.tsx`) with project metadata, inline settings/archive editor, findings delta summary, chronological revision history table, one-click comparison links, and direct "Audit a new revision" action (`/workspace/audits/new?project=<id>`).
  - Updated `AuditIntake` to load persistent projects, pre-select `?project=<id>`, and explain that unnamed archive uploads remain isolated and will not be compared against unrelated archives.
  - Added `Projects` navigation & breadcrumbs in `WorkspaceShell`, quick link in `WorkspaceDashboard`, linked project badge in `AuditReportView`, and cohesive emerald/graphite/cool-neutral styling in `workspace.css`.

### 1.2 Revision Comparison Safety
- **Eliminated `"arc:default"` Collisions (`/api/workspace_api.py`, `/core/comparison.py`):**
  - Unnamed archive uploads now receive unique `arc_unscoped:<sha16>` keys instead of collapsing into `"arc:default"`.
  - `compare_audits` prioritizes `project_id` when present and explicitly marks legacy `"arc:default"` and `"arc_unscoped:*"` snapshots as `comparable: False`.
- **Chronological Baseline Filtering (`/api/workspace_store.py`):**
  - `list_comparable_audits` matches by `project_id` (or non-unscoped `project_key`) and restricts baselines to strictly earlier completed audits (`(created_at, investigation_id) < (current.created_at, job_id)`).
- **Rule Version Parity & Candidate File Existence (`/core/comparison.py`):**
  - Detects `rule_version` changes across checks, surfaces them in `coverage_changes`, flags `coverage_regression: True`, and classifies unmatched findings as `cannot_compare`.
  - Checks candidate `inventory.included_paths` presence for non-artifact-removal rules (rules outside `CFG-ENV-FILE` and `CFG-KEY-MATERIAL`) so absent code files and `partial` checks classify as `cannot_compare` rather than falsely claiming `no_longer_observed`.

### 1.3 Claim Verification Integrity & Explicit Provenance
- **Deterministic Claim Binding (`/core/claim_review.py`, `/frontend/src/components/claim-review-view.tsx`):**
  - Added `check_claim_binding` verifying that a claim submitted against a `saved_finding` references the cited finding's rule ID, finding ID, target file path/basename, symbol, or rule subject keywords.
  - Unrelated claims against a saved finding (e.g., `"The README declares an MIT license."` against `SRC-FLASK-COOKIE`) now return `verdict: "insufficient_evidence"`, empty `supporting_evidence_ids`, and `claim_binding: { bound: false, ... }`, surfaced via an inline warning banner in `ClaimReviewView`.
- **Explicit Evidence Provenance (`/core/claim_review.py`, `/api/workspace_api.py`, `/frontend/src/components/claim-review-view.tsx`):**
  - Attached structured `evidence_provenance` (`static_analysis`, `user_supplied_ci`, `provider_fetched_ci` with `verified_by_provider` boolean and human-readable label) to claim review results.
  - `POST /api/web/claim-reviews` passes `provenance="user_supplied"` for manually entered CI check runs so the UI and JSON clearly state the evidence was user-supplied and not provider-authenticated.

### 1.4 Deterministic Grounded Q&A Fixes
- **Fixed Suggested Prompt Chips (`/api/report_conversation.py`):**
  - Added grounded `"why"` and `"remediation"` facts for `application_audit` reports pinned to `selected_finding_id` (or top findings when unpinned) and expanded offline topic matching (`flagged`, `change`, `should i`, `resolve`, `patch`, etc.).
  - Verified all four suggested chips (`"What checks are covered?"`, `"Why was this flagged?"`, `"What should I change?"`, `"What did the new revision change?"`) resolve offline with concrete grounded citations (`selected-finding`, `finding-f-XX`, `coverage`, `comparison-summary`).

---

## 2. Verification Matrix (Honest Classification)

| Area | Classification | Evidence |
| --- | --- | --- |
| Comparison safety (`compare_audits` on real fixtures, `.env` removal vs missing code file, `arc:default` / `arc_unscoped:*` rejection, rule version mismatch) | **Independently verified** | Direct Python execution against `fixtures/audit_vulnerable_flask`, `fixtures/audit_clean_flask`, `fixtures/audit_tls_and_keys`, and temp `.env` trees — all assertions passed. |
| Claim binding (`saved_finding` bound vs. unrelated claim) & explicit CI provenance (`user_supplied` vs. `provider_fetched`) | **Independently verified** | Direct Python execution of `core.claim_review.evaluate_claim_from_audit` and `evaluate_github_checks_claim` (also caught & fixed a `dict.fromkeys()[:3]` `TypeError` in `check_claim_binding`). |
| Grounded offline Q&A for all 4 suggested prompt chips | **Independently verified** | Direct Python execution of `api.report_conversation.report_facts` + `answer_question` (pinned & unpinned) — all 4 chips returned grounded citations (`selected-finding` / `finding-f-01` / `coverage` / `comparison-summary`). |
| Python syntax compilation & report validator | **Independently verified** | `python3 -m py_compile` on all 12 modified Python/test files & `python3 scripts/validate_reports.py --live` passed cleanly. |
| Frontend pure helpers (Milestones 1 & 2) | **Independently verified** | `npx --yes tsx --test frontend/tests/milestone1.test.ts frontend/tests/milestone2.test.ts` — 8/8 passing. |
| Next.js production build & ESLint | **Independently verified** | Co-executed `compile_applet` and `lint_applet` — 0 errors, 0 warnings. |
| Route auth guards & unauthenticated BFF rejection | **Independently verified** | Live HTTP checks on `http://localhost:3000`: `/workspace/projects` & `/workspace/projects/prj-demo1234` → `307` to `/sign-in?error=session_required&returnTo=...`; `GET/POST/PATCH /api/workspace/projects` → `401`. |
| Visual cohesion & responsive layout (desktop `1440x900` & mobile `390x844`) | **Independently verified** | `playwright-cli` captures on `/`, `/examples/northstar-config-audit`, and `/workspace/projects` redirect — 0 console errors, 0 warnings, `overflow: false` (`390/390` mobile), approved landing page preserved. |
| Live PostgreSQL migration `008_projects.sql`, `WorkspaceStore` SQL queries, Flask `/api/web/projects` CRUD, & `pytest` integration tests (`test_phase2..6`) | **Blocked by missing infrastructure** (implemented + tests updated; host Docker/Postgres verification required in Milestone 4) | Container lacks PostgreSQL, Docker, `flask`, `psycopg`, `pytest`, and `tree_sitter`. All 5 pytest suites updated with `cairn_projects` in `_reset_schema` and new Milestone 2 assertions ready for host Compose run. |
| Live GitHub OAuth / GitHub App provider-fetched CI checks & external LLM Q&A | **External integration acceptance pending** | External provider credentials are unset in this environment. |

---

## 3. Master Product Roadmap Status

- **Milestone 1 (First Session, Honest Audit Intake/Progress & Visual Cohesion):** Completed.
- **Milestone 2 (Persistent Projects, Comparison Safety, Claim Verification Integrity & Grounded Q&A):** Completed.
- **Milestone 3 (Full Account Lifecycle & Auth Hardening — Email Verification, Password Reset/Change, Optional 2FA, Configurable Mailer Interface, Cross-Account Isolation):** Next (awaiting owner authorization).
- **Milestone 4 (Full-Stack Docker Compose Verification, Postgres Migration/Rollback Drill, Full `pytest` + Playwright E2E, Staging Handoff):** Planned after Milestone 3.
