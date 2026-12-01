# Cairn Implementation Progress & Checkpoint

- **Current Phase:** Release 1 — Milestone 4 (**Full-Stack Release Verification & Staging Handoff**) — **Completed**
- **Reviewed Upstream Commit:** `542c880c149a4b3ff7a7c87af9249bde37f6194c` (`refs/heads/main`)
- **Last Updated:** Milestone 4 completion checkpoint
- **Next Authorized Step:** **Owner review of Staging Handoff (`docs/MILESTONE4_RELEASE_HANDOFF.md`) and explicit authorization before starting any post-Release-1 roadmap phase.**

---

## 1. Feature Status Inventory

Status legend per `docs/product/PRODUCT_SPEC.md`:
`Existing and working` · `Existing but incomplete` · `Planned` · `Implemented` · `Verified` · `Blocked`

| Module / Capability | Status | Evidence / Notes |
| --- | --- | --- |
| Public landing (`/`), `/examples`, `/examples/[slug]`, `/guide`, `/privacy`, legacy `308` redirects | **Verified** | HTTP `200`/`308`, `0px` overflow at `1440x900` & `390x844`, WCAG 2.2 AA scripted audit clean, mobile drawer toggles `aria-expanded=true`. |
| Design system cohesion (cool-neutral + emerald-graphite tokens, light/dark themes, reduced motion) | **Verified** | Verified across `/`, `/examples`, `/examples/northstar-vulnerable`, `/guide`, `/privacy`, `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email`. |
| Frontend security headers (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`) & standalone build | **Verified** | Checked live on `http://localhost:3000/api/health` and `frontend/tests/milestone4.test.ts`; `npm --prefix frontend audit --omit=dev` = `0` vulnerabilities. |
| Deterministic static analyzer (`CFG-ENV-FILE`, `SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE`, `CFG-TLS-VERIFY`, `CFG-KEY-MATERIAL`, `DEP-ADVISORY`) & honest coverage | **Verified** | Pure-Python tests (`tests/test_milestone4_release_integrity.py`) and frontend coverage unit tests (`frontend/tests/milestone1.test.ts`) pass. |
| Revision comparison safety (`cannot_compare` on deleted/moved files & unscoped archive keys) | **Verified** | Verified in `tests/test_milestone4_release_integrity.py` and `frontend/tests/milestone2.test.ts`. |
| Claim review provenance (`user_supplied_ci` vs `provider_fetched_ci`) & finding binding | **Verified** | Verified in `tests/test_milestone4_release_integrity.py`. |
| Persistent personal projects (`008_projects.sql`, `/workspace/projects`, `/workspace/projects/[id]`) | **Implemented** (DB live run **Blocked** in container) | Schema, API routes, UI, and pure helper tests (`frontend/tests/milestone2.test.ts`) implemented & passing; live PostgreSQL migration execution requires staging/host DB. |
| Full email/password + email verification + password reset + optional TOTP 2FA & recovery codes (`009_auth_lifecycle.sql`, `core/auth_security.py`, `core/mailer.py`, `/forgot-password`, `/reset-password`, `/verify-email`, `/workspace/settings`) | **Implemented** (DB & SMTP live run **Blocked** in container) | `9/9` Python crypto/mailer tests (`tests/test_milestone3_auth_lifecycle.py`), `7/7` frontend validation tests (`frontend/tests/milestone3.test.ts`), and browser UI checks pass; live PostgreSQL/Flask & SMTP delivery require staging host. |
| Account linking, session revocation, account export, re-auth account deletion | **Implemented** (DB live run **Blocked** in container) | Implemented in `api/workspace_api.py`, `api/workspace_store.py`, and `/workspace/settings`; requires live Flask + PostgreSQL for E2E verification. |
| Docker Compose full stack (`ledger`, `api`, `web`, `maintenance`, `static-scanner`, `audit-worker`) | **Blocked** (infrastructure) | `docker-compose.yml` & `.env.example` aligned and verified by unit tests (`test_milestone4_release_integrity.py`); Docker Engine & PostgreSQL are absent in this container. |
| Live GitHub OAuth / Google OAuth / GitHub App / SMTP / Celesto Firecracker / LLM Q&A | **Blocked** (external credentials) | Honest unconfigured/unavailable states verified locally; live provider acceptance requires staging credentials. |
| Organizations, teams, RBAC permission matrix (Roadmap Phase 3) | **Planned** | Additive `organization_id` column pre-reserved on `cairn_projects`; awaiting owner approval. |
| Global findings board, assignments, comments, dedicated dependency view (Roadmap Phase 4–5) | **Planned** | Awaiting owner approval. |
| Multi-provider AI BYOK / local Ollama / vLLM & AI privacy settings (Roadmap Phase 6) | **Planned** | Core deterministic Q&A & audit workflows work with AI disabled; BYOK awaits security design & owner approval. |
| Report center (PDF/CSV), governance policies, CI/Jira/Slack integrations (Roadmap Phase 7–8) | **Planned** | Awaiting owner approval. |
| Global search, `Cmd/Ctrl+K` palette, notification center, Stripe billing, operator admin, pricing/support pages (Roadmap Phase 9–10) | **Planned** | Awaiting owner approval. |

---

## 2. Milestone 4 Verification Summary

- **Python compile & unit tests:** `python3 -m compileall -q core api scripts tests` (`0`); `python3 -m unittest -v tests/test_milestone3_auth_lifecycle.py tests/test_milestone4_release_integrity.py` (`15/15` PASS).
- **Frontend typecheck, unit tests, lint, build & security audit:**
  - `npm --prefix frontend run typecheck` (`0` errors)
  - `npx --yes tsx --test frontend/tests/milestone1.test.ts frontend/tests/milestone2.test.ts frontend/tests/milestone3.test.ts frontend/tests/milestone4.test.ts` (`20/20` PASS)
  - `npm --prefix frontend audit --omit=dev` (`0` vulnerabilities)
  - Standalone production build (`npm run build` / `compile_applet`) & ESLint (`lint_applet`) verified clean.
- **Browser & WCAG 2.2 AA audit (`playwright-cli`):** 9 routes × 2 viewports (`1440x900` desktop, `390x844` mobile) — all HTTP `200`, `h1=1`, `skip=1`, `imgsNoAlt=0`, `unlabeledInputs=0`, `unnamedControls=0`, `overflow=0px`, `consoleErrors=0`, `failedRequests=0`, Tab focus order verified, `prefers-reduced-motion: reduce` verified, mobile drawer `aria-expanded=true` verified.
- **Defects Caught & Fixed in Milestone 4:**
  1. `docker-compose.yml` was missing Milestone 3 auth/mailer/MFA env vars (`CAIRN_EMAIL_*`, `CAIRN_SMTP_*`, `CAIRN_MFA_ENCRYPTION_KEY`, `CAIRN_REQUIRE_EMAIL_VERIFICATION`, `CAIRN_APP_ORIGIN`, `GITHUB_APP_SLUG`) and defaulted optional `CELESTO_API_KEY` / `LLM_*` vars to `"replace-me"` placeholders across `api` and `worker`. Fixed to clean empty defaults.
  2. `api/app.py` capability check treated `"replace-me"` in `CELESTO_API_KEY` as configured (`available`). Fixed to reject placeholder sentinels.

---

## 3. External Blockers & Open Staging Prerequisites

1. **PostgreSQL + Flask + `pytest` runtime:** Not installed in the current build container; must execute `./scripts/verify_release.sh` and the migration/restore/rollback drill in `docs/MILESTONE4_RELEASE_HANDOFF.md` on a staging host with Docker + PostgreSQL.
2. **External Provider Credentials:** SMTP relay (`CAIRN_EMAIL_PROVIDER=smtp`), GitHub OAuth / GitHub App, Google OAuth, and optional Celesto/LLM keys must be configured in staging secrets for live provider acceptance tests.
