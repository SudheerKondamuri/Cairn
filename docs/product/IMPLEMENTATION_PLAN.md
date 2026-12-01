# Cairn Implementation Plan

This plan maps the completed **Release 1 Foundation (Milestones 1–4)** into the long-term roadmap defined in `docs/product/PRODUCT_SPEC.md`. Only owner-approved milestones or phases become active build requirements.

---

## Release 1 — Individual Developer & Personal Workspace Foundation (Completed)

| Milestone | Scope & Deliverables | Status | Evidence |
| --- | --- | --- | --- |
| **Phase 0** — Baseline Assessment | Repository audit, route/API/schema map, top 3 user-journey blockers, Release 1 milestone proposal. | **Completed** | `docs/PHASE0_BASELINE_ASSESSMENT.md` |
| **Milestone 1** — First Session, Honest Coverage & Visual Cohesion | Empty `/workspace` primary CTA (**Audit a repository**), 4-stage static audit progress UI, honest partial/failed coverage banners, `/workspace/*` API URLs & capability env alignment, cool-neutral/emerald cohesion across `/workspace` & `/examples`, mobile nav drawer on `/`. | **Completed** | `docs/MILESTONE1_COMPLETION.md`, `frontend/tests/milestone1.test.ts` |
| **Milestone 2** — Findings, Claim Review, Comparison Safety & Projects | Additive `008_projects.sql` (`cairn_projects`) + `/workspace/projects` views, strict revision comparability (`cannot_compare` on missing files / unscoped keys), claim-to-finding binding & explicit CI provenance, deterministic `"Why was this flagged?"` grounded Q&A. | **Completed** | `docs/MILESTONE2_COMPLETION.md`, `frontend/tests/milestone2.test.ts` |
| **Milestone 3** — Authentication & Account Lifecycle | Additive `009_auth_lifecycle.sql`, `core/auth_security.py` (RFC 6238 TOTP + recovery codes), `core/mailer.py`, `/api/web/auth/*` & `/api/web/account/*`, `/forgot-password`, `/reset-password`, `/verify-email`, `/sign-in` 2FA challenge, `/workspace/settings` Account Security panel. | **Completed** | `docs/MILESTONE3_COMPLETION.md`, `tests/test_milestone3_auth_lifecycle.py`, `frontend/tests/milestone3.test.ts` |
| **Milestone 4** — Full-Stack Release Verification & Staging Handoff | `docker-compose.yml` & `.env.example` env alignment, `scripts/verify_release.sh`, cross-milestone regression suites, standalone production build & audit, multi-viewport WCAG 2.2 AA browser checks, migration/restore/rollback runbook, and `docs/product/*` docs. | **Completed** | `docs/MILESTONE4_RELEASE_HANDOFF.md`, `tests/test_milestone4_release_integrity.py`, `frontend/tests/milestone4.test.ts` |

---

## Post-Release-1 Long-Term Roadmap (Pending Explicit Owner Authorization)

Each post-Release-1 phase requires owner approval and explicit architectural/scope decisions before implementation begins:

1. **Staging Acceptance Gate (Recommended Immediate Next Step):**
   Execute `./scripts/verify_release.sh`, PostgreSQL migration + backup/restore/rollback drill, full `pytest` suite, Docker Compose smoke test, and live SMTP/OAuth staging checks on an environment with Docker + PostgreSQL + staging credentials (see `docs/MILESTONE4_RELEASE_HANDOFF.md`).
2. **Roadmap Phase 3 — Organizations, Teams & Shared Permissions:**
   Introduce `cairn_organizations`, `cairn_memberships`, `cairn_teams`, and role matrix (`Owner`, `Administrator`, `Security reviewer`, `Developer`, `Read-only viewer`), building on `cairn_projects.organization_id` already reserved in `008_projects.sql`. Requires owner decision on personal-to-org project transfer and cross-tenant isolation rules.
3. **Roadmap Phase 4 & 5 — Expanded Findings Lifecycle, Assignments & Dependency Inventory:**
   Global `/workspace/findings` management table (bulk status, assignees, saved views, comments/mentions), dedicated dependency inventory view, and expanded regression evidence imports.
4. **Roadmap Phase 6 — AI Providers & Privacy (BYOK / Local / Managed):**
   Unified provider interface (Gemini, OpenAI, Anthropic, OpenRouter, Ollama, LM Studio, vLLM), explicit data-sharing consent modes, encrypted credential storage, and outbound SSRF/endpoint policy design before accepting arbitrary URLs.
5. **Roadmap Phase 7 & 8 — Report Center, Governance Policies & Integrations:**
   Multi-format report center (PDF/Markdown/JSON/CSV), organization security policies, administrative audit logs, GitHub Actions/Issues, Jira, Slack, and notification routing.
6. **Roadmap Phase 9 & 10 — Productivity Utilities, Billing, Admin & Support:**
   Global search, `Cmd/Ctrl+K` command palette, persistent notification center, Stripe subscription/entitlement billing (kept optional for self-hosted deployments), restricted operator admin panel, and help/support pages.
7. **Roadmap Phase 11 — Commercial Release Verification & Optimization:**
   Full-platform performance baselines, cross-tenant security review, and commercial launch readiness.
