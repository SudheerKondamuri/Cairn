# Cairn Implementation Progress & Checkpoint

- **Current Phase:** Release 1.2 · Batch 1 — **Precision Workbench: Application Experience Redesign** (**Implemented & Verified in Dev Preview; Awaiting Owner Approval Before Batch 2**)
- **Reviewed Upstream Commit:** `542c880c149a4b3ff7a7c87af9249bde37f6194c` (`refs/heads/main`)
- **Last Updated:** Release 1.2 · Batch 1 handoff (`WorkspaceShell`, `WorkspaceDashboard`, `workbench.css`, `workbench-overview.ts`)
- **Next Authorized Step:** **Owner review and approval of Batch 1 visual and UX direction (6 rendered screenshots below) before starting Batch 2 (authenticated sub-pages redesign) or staging host acceptance.**

---

## 0. Release 1.2 · Batch 1 Handoff Summary (Precision Workbench)

### Files Created / Modified
- **Created:**
  - `frontend/src/app/workbench.css` — Dedicated Precision Workbench application design system (warm-stone light theme, neutral-charcoal dark theme, shell, collapsible sidebar, contextual topbar, overview summary strip, dense reviews table, mobile stacked list, intentional empty state, reduced-motion rules, and legacy `--app-*` token bridge for sub-routes).
  - `frontend/src/lib/workbench-overview.ts` — Pure helper module separating execution status (`classifyExecutionStatus`) from evidence outcome (`classifyOutcome`), workflow classification (`classifyWorkflow`), non-fabricated real-data metric aggregation (`computeOverviewMetrics`), intentional empty workspace gating (`isEmptyWorkspaceState`), compact revision/time/allowance formatters, and contextual breadcrumb builder (`buildWorkbenchBreadcrumbs`).
  - `frontend/src/app/design-preview/workbench/page.tsx` — Strictly dev-only (`if (process.env.NODE_ENV === "production") notFound();`) preview route rendering the production `WorkspaceShell` and `WorkspaceDashboard` with clearly bannered local fixture data (`state=empty` and `state=populated`) so Batch 1 visual acceptance screenshots could be verified without a live PostgreSQL/Flask backend in this container.
  - `frontend/tests/release12_batch1.test.ts` — 5 unit tests verifying execution/outcome separation, real-data metric computation, attention flagging, empty-state gating, revision chips, and breadcrumbs.
- **Modified:**
  - `frontend/src/app/layout.tsx` — Imported `./workbench.css` after `./workspace.css`.
  - `frontend/src/components/workspace-shell.tsx` — Rebuilt authenticated shell with persistent collapsible sidebar (`236px` expanded / `60px` icon-only rail with accessible tooltips & `localStorage` persistence), grouped navigation (`Workspace`, `Reference`, `Account`), compact sidebar footer allowance indicator, mobile slide-in drawer, and `52px` contextual header (breadcrumbs, restrained neutral `+ New review` menu, compact theme toggle, top-right Account controls popover). Unauthenticated public pages (`/examples`, `/guide`, `/privacy`, `/shared/*`) preserve their existing public companion chrome.
  - `frontend/src/components/workspace-dashboard.tsx` — Reconstructed workspace overview with separate intentional first-time empty state (no empty tables, search bars, dashed boxes, or zero-count cards) and populated Precision Workbench overview (intro header with single primary emerald `Audit a repository` CTA + secondary `Verify a finding`, 4-column hairline summary strip, asymmetric `minmax(0, 1fr) 296px` layout with dense 7-column Recent Reviews table separating Execution and Outcome, mobile stacked review list below `640px`, and right contextual rail for Projects, Open by ID, and honest Environment readiness).
  - `frontend/src/app/workspace/page.tsx` — Updated to render the reconstructed `WorkspaceDashboard` with `.wb-alert` connection error banner and removed redundant bottom "Connected accounts" panel (connections live in `/workspace/settings`).

### Design System Decisions
- **Light Theme:** Warm off-white working canvas (`#faf9f7`), subtle stone sidebar (`#f3f2ee`), crisp white elevated surfaces (`#ffffff`), hairline architectural borders (`#e4e2dc`), near-black graphite primary typography (`#141514`), muted emerald primary accent (`#146c5b`).
- **Dark Theme:** Neutral charcoal canvas (`#0f1011`), stepped sidebar (`#141517`) and surface (`#181a1c`) levels, subtle graphite hairlines (`#26282b`), high-contrast `#f1f2f4` primary typography, restrained `#1f8a73` / `#5cd3b6` emerald accents — zero muddy green-tinted backgrounds, no glassmorphism, no gratuitous gradients.
- **Typography & Geometry:** Preserves Cairn's `Schibsted Grotesk Variable` display/UI sans and `JetBrains Mono` monospace (used selectively for `inv-*` IDs, 7-char revision chips, and repo paths), restrained `4px–8px` corner radii, hairline separation instead of card-in-card nesting, and single focal emerald action per viewport (`Audit a repository`).
- **Execution vs. Outcome Integrity:** Table columns, mobile cards, and helper logic keep run lifecycle (`Queued`, `Running`, `Completed`, `Failed`, `Cancelled`) strictly separate from evidence findings (`Findings observed`, `Vulnerability verified`, `Supported`, `No findings in assessed checks`, `Incomplete coverage`, `Pending`).

### Preserved Baseline (Release 1.1)
- Public landing page (`/`), Cairn mark/wordmark, public routes (`/examples`, `/guide`, `/privacy`, `/shared/*`), backend Flask API, Next.js BFF contracts, database schema/migrations (`001..009`), authentication/authorization redirects (`/workspace` -> `307 /sign-in?error=session_required`), `HistoryRow` exports, capability reporting, and root `/package.json` remain intact and unmodified.

### Verification Results
- **Verified in Container:**
  - Frontend unit tests: `28/28` PASS (`milestone1..4` + `release12_batch1.test.ts`).
  - Python unit tests: `16/16` PASS (`test_milestone3_auth_lifecycle.py` + `test_milestone4_release_integrity.py`).
  - TypeScript (`npm --prefix frontend run typecheck`), ESLint (`lint_applet`), and Next.js production standalone build (`compile_applet`): all PASS with `0` errors.
  - Browser interaction & responsive verification (Playwright against dev-only `/design-preview/workbench`): `0` console/page errors; `0px` horizontal document overflow across all 5 required viewports (`1920×1080`, `1440×900`, `1280×800`, `768×900`, `390×844`); `0px` table clipping at `1440×900` expanded; sidebar collapse/expand (`236px` ↔ `60px`), `+ New review` and `Account controls` popovers (`Escape` close), theme toggle + `localStorage` persistence, table search filter, and mobile navigation drawer all verified; `/` returns `200`, `/workspace` returns `307` to `/sign-in?error=session_required`.
- **Rendered Acceptance Screenshots (Local Dev Preview Fixtures — `.aistudio/artifacts/computer_use/`):**
  1. Empty workspace — light theme: `.aistudio/artifacts/computer_use/wb-empty-light.png`
  2. Empty workspace — dark theme: `.aistudio/artifacts/computer_use/wb-empty-dark.png`
  3. Populated workspace — light theme: `.aistudio/artifacts/computer_use/wb-populated-light.png`
  4. Populated workspace — dark theme: `.aistudio/artifacts/computer_use/wb-populated-dark.png`
  5. Collapsed sidebar (`60px` rail): `.aistudio/artifacts/computer_use/wb-collapsed-sidebar.png`
  6. Mobile workspace (`390×844`): `.aistudio/artifacts/computer_use/wb-mobile-workspace.png`
- **Known Limitations / Infrastructure-Blocked Checks:**
  - PostgreSQL, Flask, and Docker are not installed in this container, so authenticated `/workspace` E2E verification against live persisted database records could not be executed here; rendered screenshots were captured via the production-gated dev route `/design-preview/workbench` using clearly labeled local fixture data.
  - Authenticated sub-pages (`/workspace/projects`, `/workspace/audits`, `/workspace/verifications`, `/workspace/activity`, `/workspace/settings`) inherit the new shell and refreshed neutral surface tokens (`--app-*` bridge) but their internal layouts are intentionally deferred to Batch 2 pending owner approval.

---

## 1. Feature Status Inventory

Status legend per `docs/product/PRODUCT_SPEC.md`:
`Existing and working` · `Existing but incomplete` · `Planned` · `Implemented` · `Verified` · `Blocked`

| Module / Capability | Status | Evidence / Notes |
| --- | --- | --- |
| Release 1.2 · Batch 1 Precision Workbench shell, design tokens, empty & populated workspace overview (`WorkspaceShell`, `WorkspaceDashboard`, `workbench.css`) | **Verified** (Live DB E2E **Blocked** in container) | All 6 visual states inspected via Playwright (`0` console errors, `0px` overflow at `1920`/`1440`/`1280`/`768`/`390`), `5/5` Batch 1 unit tests PASS; dev preview fixtures used because Flask/PostgreSQL are unavailable in container. |
| Public landing (`/`), `/examples`, `/examples/[slug]`, `/guide`, `/privacy`, legacy `308` redirects | **Verified** | HTTP `200`/`308`, `0px` overflow at `1440x900` & `390x844`, WCAG 2.2 AA clean, `/privacy` updated to Release 1.1 accurate copy. |
| Design system cohesion (cool-neutral + emerald-graphite tokens, light/dark themes, reduced motion) | **Verified** | Verified across `/`, `/examples`, `/examples/northstar-config-audit`, `/guide`, `/privacy`, `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email`, and Precision Workbench shell/overview. |
| Frontend security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`), capability reporting & standalone build | **Verified** | Checked live on `http://localhost:3000/api/health` and `/api/session` (placeholder sentinel filtering verified); `npm --prefix frontend audit --omit=dev` = `0` vulnerabilities. |
| Deterministic static analyzer (`CFG-ENV-FILE`, `SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE`, `CFG-TLS-VERIFY`, `CFG-KEY-MATERIAL`, `DEP-ADVISORY`) & honest coverage | **Verified** | Pure-Python tests (`tests/test_milestone4_release_integrity.py`) and frontend coverage tests (`frontend/tests/milestone1.test.ts`) pass. |
| Revision comparison & finding triage BFF proxies (`/api/workspace/audits/[id]/compare`, `/api/workspace/audits/[id]/findings/[findingId]`) | **Verified** (E2E DB run **Blocked** in container) | Added missing BFF routes in Release 1.1 with auth, origin, body-size, and HTTP `409` optimistic-lock forwarding; live unauthenticated `401` and unit tests pass; authenticated E2E requires staging Flask + PostgreSQL. |
| Shared read-only audit & verification reports (`/shared/[token]`) & accessible report deletion | **Verified** (E2E DB run **Blocked** in container) | Fixed `/shared/[token]` to render `application_audit` reports in `readOnly` mode; replaced native `confirm()` with accessible inline confirmation bar in `investigation-actions.tsx`. |
| Claim review provenance (`user_supplied_ci` vs `provider_fetched_ci`) & finding binding | **Verified** | Verified in `tests/test_milestone4_release_integrity.py`. |
| Persistent personal projects (`008_projects.sql`, `/workspace/projects`, `/workspace/projects/[id]`, `project` metadata on `/api/web/investigations/<id>`) | **Implemented** (DB live run **Blocked** in container) | Schema, API routes (including Release 1.1 fix attaching `project` in `detail(job_id)`), UI, SQL table-reference audit (23 `cairn_*` tables matched to `migrations/001..009`), and helper tests pass; live PostgreSQL execution requires staging host. |
| Full email/password + email verification + password reset + optional TOTP 2FA & recovery codes (`009_auth_lifecycle.sql`, `core/auth_security.py`, `core/mailer.py`, `/forgot-password`, `/reset-password`, `/verify-email`, `/workspace/settings`) | **Implemented** (DB & SMTP live run **Blocked** in container) | `9/9` Python crypto/mailer tests, `7/7` frontend validation tests, expired auth-token purge cleanup, and interactive browser checks on `/sign-in`, `/forgot-password`, and `/reset-password` pass; live PostgreSQL/Flask & SMTP delivery require staging host. |
| Account linking, session revocation, account export, re-auth account deletion | **Implemented** (DB live run **Blocked** in container) | Implemented in `api/workspace_api.py`, `api/workspace_store.py`, and `/workspace/settings`; requires live Flask + PostgreSQL for E2E verification. |
| Docker Compose full stack (`ledger`, `api`, `web`, `maintenance`, `static-scanner`, `audit-worker`) | **Blocked** (infrastructure) | `docker-compose.yml` & `.env.example` aligned and verified by unit tests (`test_milestone4_release_integrity.py`); Docker Engine & PostgreSQL are absent in this container. |
| Live GitHub OAuth / Google OAuth / GitHub App / SMTP / Celesto Firecracker / LLM Q&A | **Blocked** (external credentials) | Honest unconfigured/unavailable states verified locally (including placeholder sentinel rejection in `/api/session`); live provider acceptance requires staging credentials. |
| Organizations, teams, RBAC permission matrix (Roadmap Phase 3) | **Planned** | Additive `organization_id` column pre-reserved on `cairn_projects`; awaiting staging sign-off & owner approval. |
| Global findings board, assignments, comments, dedicated dependency view (Roadmap Phase 4–5) | **Planned** | Awaiting owner approval. |
| Multi-provider AI BYOK / local Ollama / vLLM & AI privacy settings (Roadmap Phase 6) | **Planned** | Core deterministic Q&A & audit workflows work with AI disabled; BYOK awaits security design & owner approval. |
| Report center (PDF/CSV), governance policies, CI/Jira/Slack integrations (Roadmap Phase 7–8) | **Planned** | Awaiting owner approval. |
| Global search, `Cmd/Ctrl+K` palette, notification center, Stripe billing, operator admin, pricing/support pages (Roadmap Phase 9–10) | **Planned** | Awaiting owner approval. |

---

## 2. Release 1.1 Stabilization & Verification Summary

- **Full release script (`bash scripts/verify_release.sh`):** Exits `0` cleanly (fixed `NODE_ENV=production` scoping for standalone `next build`).
- **Python compile & unit tests:** `python3 -m compileall -q core api scripts tests` (`0`); `python3 -m unittest -v tests/test_milestone3_auth_lifecycle.py tests/test_milestone4_release_integrity.py` (`16/16` PASS, including automated 23-table SQL migration reference audit).
- **Frontend typecheck, unit tests, lint, build & security audit:**
  - `npm --prefix frontend run typecheck` (`0` errors)
  - `npx --yes tsx --test frontend/tests/milestone1.test.ts frontend/tests/milestone2.test.ts frontend/tests/milestone3.test.ts frontend/tests/milestone4.test.ts` (`23/23` PASS)
  - `npm --prefix frontend audit --omit=dev` (`0` vulnerabilities)
  - Standalone production build (`NODE_ENV=production npm --prefix frontend run build` / `compile_applet`) & ESLint (`lint_applet`) verified clean.
- **Live HTTP & Browser Verification:** Verified 21 routes/BFF endpoints on `http://localhost:3000`, inspected `/privacy` and `/examples/northstar-config-audit`, confirmed live `/api/session` reports `"cloud_isolation": "unavailable"` and `"claim_review": true`, and tested `/sign-in`, `/forgot-password`, and `/reset-password` interactive validation/error flows.
- **8 Defects Caught & Fixed in Release 1.1 (full details in `docs/RELEASE_1_1_ACCEPTANCE.md`):**
  1. Added missing Next.js BFF proxy routes for audit revision comparison (`GET /api/workspace/audits/[id]/compare`) and finding triage (`PATCH /api/workspace/audits/[id]/findings/[findingId]`).
  2. Fixed `/shared/[token]` returning `404` for `application_audit` reports (now renders `<AuditReportView ... readOnly />`).
  3. Attached `project` metadata in Flask `detail(job_id)` (`/api/web/investigations/<job_id>`) and added expired `cairn_auth_tokens` pruning in `WorkspaceStore.purge()`.
  4. Fixed `scripts/verify_release.sh` failing under non-standard `NODE_ENV` by enforcing `NODE_ENV=production` on `next build`.
  5. Extracted pure `frontend/src/lib/capabilities.ts` rejecting placeholder env sentinels (`replace-me`, `changeme`, `example-llm-host`) and aligning `claim_review` default with `api/app.py`.
  6. Updated stale pre-Release-1 copy on `/privacy`.
  7. Replaced native `window.confirm()` in `investigation-actions.tsx` with an accessible inline confirmation bar.
  8. Reconciled migration filenames and canonical route references in `docs/product/ARCHITECTURE.md` and `docs/MILESTONE4_RELEASE_HANDOFF.md`.

---

## 3. External Blockers & Open Staging Prerequisites

1. **PostgreSQL 16 + Flask + `pytest` + Docker Compose runtime:** Not installed in this container; must run `docker compose up -d --build`, `migrations/001..009`, `pytest`, authenticated E2E persistence walkthroughs, and the backup/restore/rollback drill in `docs/MILESTONE4_RELEASE_HANDOFF.md` on a staging host.
2. **External Provider Credentials:** SMTP relay (`CAIRN_EMAIL_PROVIDER=smtp`), `CAIRN_MFA_ENCRYPTION_KEY`, `CAIRN_API_KEY`, GitHub OAuth / GitHub App, Google OAuth, and optional Celesto/LLM keys must be configured in staging secrets for live provider acceptance tests.
