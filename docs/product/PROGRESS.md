# Cairn Implementation Progress & Checkpoint

- **Current Phase:** Release 1.1 — **Staging Acceptance & Stabilization** (**Container Verification Complete; Staging Host Gate Pending**)
- **Reviewed Upstream Commit:** `542c880c149a4b3ff7a7c87af9249bde37f6194c` (`refs/heads/main`)
- **Last Updated:** Release 1.1 stabilization checkpoint (`docs/RELEASE_1_1_ACCEPTANCE.md`)
- **Next Authorized Step:** **Execute live Docker Compose + PostgreSQL 16 Staging Host Acceptance Gate (`docs/RELEASE_1_1_ACCEPTANCE.md` & `docs/MILESTONE4_RELEASE_HANDOFF.md`), then await explicit owner authorization before starting any post-Release-1 roadmap phase.**

---

## 1. Feature Status Inventory

Status legend per `docs/product/PRODUCT_SPEC.md`:
`Existing and working` · `Existing but incomplete` · `Planned` · `Implemented` · `Verified` · `Blocked`

| Module / Capability | Status | Evidence / Notes |
| --- | --- | --- |
| Public landing (`/`), `/examples`, `/examples/[slug]`, `/guide`, `/privacy`, legacy `308` redirects | **Verified** | HTTP `200`/`308`, `0px` overflow at `1440x900` & `390x844`, WCAG 2.2 AA clean, `/privacy` updated to Release 1.1 accurate copy. |
| Design system cohesion (cool-neutral + emerald-graphite tokens, light/dark themes, reduced motion) | **Verified** | Verified across `/`, `/examples`, `/examples/northstar-config-audit`, `/guide`, `/privacy`, `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email`. |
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
