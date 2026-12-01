# Release 1.1 — Staging Acceptance & Stabilization Report

- **Release:** Cairn Release 1.1 (Staging Acceptance & Stabilization)
- **Baseline:** Release 1 Milestones 1–4 (starting from `main`, upstream commit `542c880c149a4b3ff7a7c87af9249bde37f6194c`)
- **Status:** **Container Stabilization & Verification Complete — Live Staging Host Gate Pending**
- **Scope Preserved:** Approved landing page (`/`), Cairn visual identity, root `/package.json`, and `/docs/product/PRODUCT_SPEC.md` preserved intact. No post-Release-1 roadmap features (organizations, teams, billing, additional AI providers) were started.

---

## 1. Reconciliation Findings & Defects Fixed (8 Total)

Reconciling documented Release 1 Milestone 1–4 claims against the live codebase, BFF routes, migrations, and running Next.js runtime uncovered **8 defects** across BFF routing, shared reports, backend metadata, build tooling, copy accuracy, accessibility/iframe safety, documentation, and capability reporting. All 8 were fixed and locked with automated regression tests:

| # | Severity | Defect Identified | Fix Applied | Verification |
| --- | --- | --- | --- | --- |
| 1 | **Critical** | **Missing Next.js BFF proxy routes caused 404 on audit revision comparison & finding triage.** `audit-report-view.tsx` called `GET /api/workspace/audits/[id]/compare` and `PATCH /api/workspace/audits/[id]/findings/[findingId]`, which fell through to `[...path]/route.ts` and returned `404`. | Added `/frontend/src/app/api/workspace/audits/[id]/compare/route.ts` (`GET`, `signedIn()`, ID/baseline validation) and `/frontend/src/app/api/workspace/audits/[id]/findings/[findingId]/route.ts` (`PATCH`, `signedIn()`, `sameOrigin()`, 4 KB body cap, preserves HTTP `409` optimistic-lock `finding` payload). | Live unauthenticated HTTP `401` confirmed (no longer `404`); unit test added in `frontend/tests/milestone4.test.ts`. |
| 2 | **Critical** | **Shared `application_audit` reports returned `404`.** `/frontend/src/app/shared/[token]/page.tsx` omitted `isApplicationAudit(report)` even though sharing was enabled for audit reports. | Updated `/shared/[token]/page.tsx` to render `<AuditReportView ... readOnly />` inside `<Suspense>`, and guarded `AuditReportView` so `readOnly` views never fire authenticated compare fetches. | Unit test added in `frontend/tests/milestone4.test.ts`; typecheck & production build pass. |
| 3 | **Critical** | **`GET /api/web/investigations/<job_id>` omitted `project` metadata.** `/workspace/audits/[id]` loads `VerificationDetail` via `/api/workspace/investigations/<id>`, which routed to `detail(job_id)` where `job['project']` was never attached (unlike `audit_detail()`). | Populated `job['project']` in `detail(job_id)` (`/api/workspace_api.py`). Also added expired auth-token cleanup (`DELETE FROM cairn_auth_tokens WHERE expires_at <= now() - interval '7 days'`) in `WorkspaceStore.purge()` (`/api/workspace_store.py`). | Automated AST/source regression check added in `tests/test_milestone4_release_integrity.py`. |
| 4 | **High** | **`scripts/verify_release.sh` failed under non-standard `NODE_ENV`.** Running `next build` with a non-production `NODE_ENV` crashed prerendering `/_global-error` (`Cannot read properties of null (reading 'useContext')`). | Prefixed frontend build step with `NODE_ENV=production` in `/scripts/verify_release.sh` and set executable permissions. | `bash scripts/verify_release.sh` exits `0` cleanly end-to-end. |
| 5 | **High** | **Frontend capability fallback reported `cloud_isolation: "available"` on placeholder env values and diverged on `claim_review` default.** `frontend/src/lib/auth.ts` accepted placeholder sentinels (e.g., `"replace-me"`) for `CELESTO_API_KEY` and defaulted `CAIRN_FEATURE_CLAIM_REVIEW` to `false` (unlike `api/app.py` default `true`). | Extracted pure `/frontend/src/lib/capabilities.ts` with `isConfiguredValue()` sentinel filtering (rejecting `replace-me`, `changeme`, `placeholder`, `your-*`, `example-llm-host`) and exact `api/app.py` default alignment; updated `/frontend/src/lib/auth.ts` to delegate to it. | Live `GET /api/session` now reports `"cloud_isolation": "unavailable"` and `"claim_review": true`; unit test added in `frontend/tests/milestone4.test.ts`. |
| 6 | **Medium** | **Stale pre-Release-1 copy on `/privacy`.** `/frontend/src/app/privacy/page.tsx` still described Cairn as a command-injection research trial with OAuth-only sign-in and mandatory Celesto/LLM processing. | Rewrote `/privacy` copy to accurately document the offline static scanner, email/password + optional TOTP 2FA + OAuth auth, opt-in OSV lookup, optional AI/Celesto usage, retention, and deletion receipts. | Visually inspected in headless Chromium (`r11-privacy-desktop.png`); matches Cairn design system. |
| 7 | **Medium** | **Native `window.confirm()` blocked in sandboxed iframes.** `/frontend/src/components/investigation-actions.tsx` used native `confirm()` for report deletion. | Replaced with an accessible inline confirmation bar (`deleteConfirmOpen`, `aria-expanded`, `role="region"`). | Verified absent via regression test in `frontend/tests/milestone4.test.ts`. |
| 8 | **Medium** | **Documentation drift in architecture and handoff docs.** `docs/product/ARCHITECTURE.md` and `docs/MILESTONE4_RELEASE_HANDOFF.md` listed inaccurate migration filenames and a non-existent `/workspace/compare` route. | Reconciled migration list (`001_accounts.sql` through `009_auth_lifecycle.sql`) and canonical routes (`/workspace/audits/[id]?baseline=...`). | Verified against `migrations/` and App Router routes via automated tests. |

---

## 2. Honest Verification Matrix

To avoid conflating container-level verification with live staging infrastructure checks, results are strictly separated into three categories:

### A. Independently Verified in Current Environment (Executed After Final Edits)

| Check | Command / Target | Result |
| --- | --- | --- |
| Full release script | `bash scripts/verify_release.sh` | **PASS** (exit `0`) |
| Python bytecode compile | `python3 -m compileall -q core api scripts tests` | **PASS** (`0` errors) |
| Python stdlib unit & release-integrity tests | `python3 -m unittest -v tests/test_milestone3_auth_lifecycle.py tests/test_milestone4_release_integrity.py` | **PASS** (`16/16` — includes automated SQL schema audit confirming all 23 `cairn_*` tables referenced across `api/*.py` and `scripts/*.py` exist in `migrations/001..009`) |
| Frontend TypeScript typecheck | `npm --prefix frontend run typecheck` (`tsc --noEmit`) | **PASS** (`0` errors) |
| Frontend unit tests | `npx --yes tsx --test frontend/tests/milestone1.test.ts frontend/tests/milestone2.test.ts frontend/tests/milestone3.test.ts frontend/tests/milestone4.test.ts` | **PASS** (`23/23`) |
| Frontend ESLint | `npm --prefix frontend run lint` (`lint_applet`) | **PASS** (`0` errors, `0` warnings) |
| Frontend production standalone build | `NODE_ENV=production npm --prefix frontend run build` (`compile_applet`) | **PASS** (`frontend/.next/standalone/server.js` verified present) |
| Production dependency audit | `npm --prefix frontend audit --omit=dev` | **PASS** (`0` vulnerabilities) |
| Live HTTP route & auth-gate verification | 21 public, redirect, workspace, and BFF endpoints on `http://localhost:3000` | **PASS** (`200` on public/auth pages, `307` workspace auth gate, `308` legacy redirects, `401` unauthenticated compare/triage BFF routes, honest `/api/session` capabilities) |
| Browser visual, interactive & accessibility checks | Headless Chromium (`playwright-cli`) across `/`, `/examples`, `/examples/northstar-config-audit`, `/privacy`, `/sign-in`, `/forgot-password`, `/reset-password` | **PASS** (clean typography & emerald/cool-neutral cohesion, honest unconfigured service alerts on `/sign-in` and `/forgot-password`, client-side password strength validation on `/reset-password`) |

### B. Historical Evidence Only (Not Re-Executed in This Container)

| Suite / Artifact | Basis | Why Historical |
| --- | --- | --- |
| `tests/test_phase2*.py` through `tests/test_phase6*.py` | Documented as passing prior to upstream commit `542c880` (`docs/PHASE0_BASELINE_ASSESSMENT.md`) | Requires `pytest`, `flask`, `psycopg`, `tree_sitter`, `cryptography`, and PostgreSQL, which are not installed in this build container. |
| `tests/test_workspace_api.py` & `tests/test_workspace_store.py` | Historical Flask + PostgreSQL integration coverage | Requires live Flask + PostgreSQL runtime. |

### C. Infrastructure-Blocked Checks (External Staging Host Required)

| Verification Area | Specific Blocker in Container | Required Staging Command / Procedure |
| --- | --- | --- |
| Live PostgreSQL 16 migration execution (`001`–`009`), idempotency, backup/restore & rollback drill | No `postgres`, `psql`, `initdb`, or `pg_dump` installed | Run `python3 scripts/migrate.py` twice on PostgreSQL 16, execute `pg_dump` / restore / rollback drill per `docs/MILESTONE4_RELEASE_HANDOFF.md`. |
| Full `pytest` backend & scanner suite | No `pytest`, `pip`/`uv`, `flask`, `psycopg`, `tree_sitter`, `cryptography` | Run `pytest -q` inside the Python/Docker environment. |
| Full 6-service Docker Compose topology (`ledger`, `api`, `web`, `maintenance`, `static-scanner`, `audit-worker`) | No Docker Engine in container | Run `docker compose up -d --build` and verify `/health`, `/ready`, static audit upload -> report -> finding triage -> project creation -> revision comparison -> shared read-only audit link -> report deletion. |
| Live individual developer account lifecycle E2E | Requires live Flask + PostgreSQL + SMTP (`CAIRN_EMAIL_PROVIDER=smtp` or `console`) | Verify sign-up, email verification, password reset (and session invalidation), TOTP 2FA enrollment + recovery codes, active session revocation, account export JSON, and re-authenticated account deletion. |
| Live external identity & optional cloud integrations | Requires staging secrets (GitHub OAuth, Google OAuth, GitHub App, SMTP relay, optional Celesto Firecracker / LLM endpoint) | Validate each enabled provider against staging secrets and confirm disabled providers continue showing honest unavailable states. |

---

## 3. Remaining Blockers Before Production Sign-Off

1. **Staging Host Infrastructure Execution:** The 6-service Docker Compose stack, PostgreSQL 16 migrations (`001`–`009`), full `pytest` suite, and authenticated E2E persistence walkthroughs must execute on a staging host with Docker Engine and PostgreSQL 16.
2. **Staging Secret Provisioning & Live Provider Checks:** SMTP relay (`CAIRN_EMAIL_PROVIDER=smtp`), `CAIRN_MFA_ENCRYPTION_KEY`, `CAIRN_API_KEY`, OAuth credentials (GitHub/Google), and any optional Celesto/LLM credentials must be provisioned in staging secret storage before validating live outbound email and OAuth/GitHub App flows.

---

## 4. Recommendation for Next Milestone

1. **Immediate Operational Gate (Before New Features):** Run the Release 1.1 Staging Host Acceptance Checklist (`docker compose up -d --build`, `migrations/001..009`, `pytest`, authenticated developer E2E walkthrough, and backup/restore drill) on a staging environment with Docker + PostgreSQL 16 and record staging sign-off.
2. **Recommended Next Engineering Milestone (Pending Owner Approval):** Once staging sign-off completes, proceed to **Phase 3 — Organizations, Teams & Role-Based Access Control (RBAC)** (leveraging the pre-reserved `organization_id` column on `cairn_projects`) or **Phase 4–5 — Global Findings Board & Dedicated Dependency Review**, per owner prioritization of `docs/product/IMPLEMENTATION_PLAN.md`.
