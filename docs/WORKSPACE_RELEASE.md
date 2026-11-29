# Operating the Cairn workspace

## Local showcase

Use Docker Compose and PostgreSQL 16. Copy the example environment to a private file, then generate independent secrets for the database and the web-to-API connection. Keep that file outside version control. Set the same database password in both the connection URL and the PostgreSQL container on first initialization. The database volume persists across application rebuilds.

| Setting | Local showcase |
| --- | --- |
| CAIRN_ACCESS_MODE | Use hosted for OAuth testing, or local for a single trusted user on loopback |
| CAIRN_APP_ORIGIN | Exact browser origin, including port. Use the same hostname in the browser |
| CAIRN_API_KEY | Random service secret, required in both modes |
| POSTGRES_PASSWORD, DATABASE_URL | Matching strong credentials |
| CAIRN_DATA_DIR | Private upload directory dedicated to this instance |
| WEB_PORT, API_PORT | Unused loopback ports |

Run `docker compose --env-file <private-env> -p cairn-showcase up -d --build`. Open the configured origin and visit `/workspace`. Check `/api/health` on the web origin and `/ready` on the API port. The default services are the web UI, API, PostgreSQL and retention maintenance. The Cloud worker is an optional profile. A queued source investigation waits for that worker. The recorded examples, saved report questions and GitHub revision reviews run independently.

The canonical signed-in pages are under `/workspace`. Sign-in is at `/sign-in`, and recorded examples are under `/examples`. Existing `/operator` and `/investigations` page links redirect, including their query strings. Browser requests to `/api/operator/*` continue to use the same handlers through an internal rewrite to `/api/workspace/*`. Upgrade the API image before the web image so the new account and activity endpoints are available.

| Purpose | Browser API | Internal API |
| --- | --- | --- |
| Current account | `GET /api/workspace/account` | `GET /api/web/account` |
| Workspace history | `GET /api/workspace/activity` | `GET /api/web/activity` |
| Request a larger allowance | `POST /api/workspace/account/allowance-requests` | `POST /api/web/account/allowance-requests` |

Backend development and tests install from `api/requirements-dev.txt`. The API container installs the runtime dependencies in `api/requirements.txt`.

Local mode grants administrative access to everyone with network access to the web origin. Keep both published ports on loopback. Use hosted mode and an HTTPS reverse proxy for a shared deployment. A public launch also requires testing both external OAuth flows and provider-side sandbox deletion under the intended account.

## Accounts and repositories

Register the exact redirect URLs ending in `/api/auth/google/callback` and `/api/auth/github/callback`. Set the corresponding client IDs and secrets on the web service. Google sign-in uses the OpenID subject. GitHub uses the numeric account ID. A signed-in user can connect a second provider in their workspace. Linking checks current session ownership and rejects identities already associated with another account.

For the repository picker use a GitHub App with user authorization. Configure its slug, client ID and secret, and install it on selected repositories. Grant read-only metadata, contents and checks permissions. Contents permission resolves a branch or tag to a commit. The picker saves the SHA and up to 100 check results. A GitHub user's token is sealed in an HTTP-only cookie bound to their Cairn session. Reconnect if access expires. Revoking the App or its selected repositories changes what a user can fetch. Previously saved evidence remains subject to normal retention.

Set `CAIRN_INVITED_IDENTITIES` to comma-separated OAuth provider subjects to restrict new accounts. An invite list allows new accounts through GitHub or Google. Existing accounts can still sign in, including with an existing password. Set `CAIRN_ADMIN_IDENTITIES` separately using `github:<numeric-user-id>` or `google:<subject>`. A password account can link an OAuth identity to qualify.

## Conversations and data handling

Opening a completed report retrieves the owner's saved conversation. Local lookup matches questions to recorded topics. Configure `CAIRN_CHAT_BASE_URL` (including the API version path), `CAIRN_CHAT_MODEL` and optionally `CAIRN_CHAT_API_KEY` on the API service to offer a second method. The endpoint must support OpenAI-compatible chat completions. A private deployment can point this at its own model. The browser chooses between local lookup and the administrator's endpoint on each question.

A model-mode request includes the new question, up to six prior model-mode questions and their citation IDs, and a bounded fact list. Revision reviews can disclose repository names, commit IDs and check names to the selected model. Legacy reports contribute verdict, request count, HTTP statuses, source digest, recheck and cleanup facts. Cairn validates selected IDs and renders the recorded values. Provider failure leaves the conversation intact and displays a retryable error. Arbitrary code questions need a separate source retrieval design. This release requires no vector database.

Reports and their conversations expire after 30 days. Deleting a report revokes its link and removes its conversation. A shared link exposes the full saved report, including any source excerpts. Maintenance removes expired data and terminal uploads on a one-minute cycle. Database backups have their own retention policy.

## Recovery and rollback

A job with thirty minutes of silence becomes failed on the next maintenance sweep. Cancellation, deletion and expiry fence late results. A stopped job never automatically resubmits. A failed allocation request also stops after one call because a timeout can follow successful creation. The Cloud worker records the provider ID when creation returns and retries outstanding deletion for terminal jobs. Inspect the provider dashboard after an interrupted allocation if the API never returned an ID. An empty receipt table alone cannot establish that every possible cloud allocation was released.

Before an upgrade, record the web, API, maintenance and worker image IDs. Pause submissions, allow active work to drain and take a PostgreSQL dump and a private copy of pending uploads. Take the dump on the database host using a role authorized for the deployment. For example, with the project and environment selected:

```sh
docker compose exec -T ledger pg_dump -U ledger -d ledger -Fc > cairn-before-release.dump
```

Validate recovery by restoring into a **fresh** database, then check account, investigation, turn and cleanup receipt counts. Keep real backup files private. The workspace upgrades add tables using transactional, repeatable SQL migrations under an advisory lock. For application rollback deploy the recorded image versions against the compatible database. If a data rollback is necessary, restore the dump and corresponding uploads into a fresh isolated instance, run readiness and ownership checks, then switch traffic. Keep the previous instance available until those checks pass.

## Application audit and claim verification

Report verification (`/workspace/verifications/new`, `kind: "claim_review"`, `schema_version: 1`) and application static auditing (`/workspace/audits/new`, `kind: "application_audit"`, `schema_version: 1`) are shipped as distinct peer workflows behind server-reported capability flags. Stored jobs route on `job_kind` (`legacy_verification`, `revision_review`, `application_audit`, `claim_review`) with explicit worker `allowed_kinds` allowlists so static audits never route to legacy Celesto execution workers.

In local Docker Compose deployments, `audit-worker` stages validated archives into `scanner-input` (mounted read-only) for the dedicated non-root `static-scanner` container (`USER 10001:10001`, `network_mode: none`, `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges:true`, `pids_limit: 64`, `512m` memory / `1.0` CPU) running deterministic parsers across all six v1 rules (`CFG-ENV-FILE`, `SRC-FLASK-COOKIE`, `SRC-EXPRESS-COOKIE`, `CFG-TLS-VERIFY`, `CFG-KEY-MATERIAL`, `DEP-ADVISORY`). Coordinator-side optional OSV exact-version enrichment uses per-run consent, a 7-day account-scoped cache, and an optional offline catalog while keeping static findings intact if advisory lookup is disabled or interrupted.

Each workspace finding tracks `open`, `acknowledged`, and `dismissed` dispositions in relational rows (`cairn_findings`, `cairn_triage_events`) with mandatory dismissal reasons and optimistic concurrency checks (`409` on stale updates). Comparable revisions for the same project or pinned GitHub repository diff findings cleanly (`compare-v1`: `new`, `still_observed`, `no_longer_observed`, `cannot_compare`) alongside separate rule coverage-regression checks. Owners can inspect or link findings into Claim Review, ask scoped local or bring-your-own-endpoint questions (switching destinations never forwards unapproved prior turns), export sanitized JSON/Markdown/PDF packages, preview/revoke immutable redacted share links (`cairn_shares`), sign out other active sessions, export account data, or confirm permanent workspace deletion (`cairn_deletion_receipts`).

Authentication supports workspace email/password accounts (`cairn_credentials`, `scrypt` password hashing, enabled by default via `CAIRN_PASSWORD_AUTH=true`) alongside optional Google/GitHub OAuth (`hosted` mode) and explicit loopback single-owner mode (`CAIRN_ACCESS_MODE=local`).

## Accuracy and release judgment

Cairn retains its scoped historical benchmark across two related Northstar fixture families (20 submissions: 8 verified vulnerable, 1 missed vulnerable, 9 not reproduced patched, 2 infrastructure failures; all 18 completed runs used controller fallback; [Retained evaluation records](../reports/live/)).

Separately, the v1 static audit rules and Claim Review predicate catalog are verified across deterministic human-labeled fixtures (`fixtures/audit_*`: positive, clean opposite, dynamic/syntax-ambiguous, TLS/key-material/OSV cases). Zero supported checks explicitly avoids implying overall application security, and runtime deployment behavior, authentication architecture, and business logic remain listed in `unassessed_categories`.

**Readiness status:** **Local release verified; external hosted provider acceptance (`AC-17`) pending.** The outstanding public-launch checks requiring operator-approved external credentials are live GitHub/Google OAuth callbacks, real GitHub App installation/webhooks against an external organization, live administrator/external model endpoint checks, and live Celesto Cloud worker sandbox disposal verification. Performance under multi-tenant production concurrency also remains unmeasured beyond local single-node checks.

### Local verification on 27 November 2026

| Check | Observed result |
| --- | --- |
| Backend release checks (`pytest -q tests` on disposable PostgreSQL 16) | **99 passed** (`24.00s`, 0 failures, 0 skipped), covering Phases 2–6 ownership isolation, concurrent quota idempotency, archive boundaries, all 6 static rules + OSV cache/outage resilience, Claim Review verdicts, triage concurrency conflicts, comparison identity, destination-isolated chat, credential registration/login/purge, redacted shares, data export, and workspace deletion |
| Frontend static gates (`npm run lint`, `npx tsc --noEmit`, `npm run build -- --webpack`) | Passed with 0 ESLint errors/warnings, 0 TypeScript errors, and clean standalone Next.js 16.4.5 production bundle (`14/14` static pages + SSR/API/Proxy routes) |
| Frontend Playwright + WCAG 2.2 AA (`npm run test:e2e`, Chromium) | **49 passed, 3 skipped** (`2.7m`), covering desktop & mobile viewports, Axe WCAG 2.2 AA scans, published audit & Northstar catalog, OAuth & credential sign-in + `returnTo` routing, archive audit determinism, Claim Review outcomes, triage conflict recovery, revision diffing, scoped Q&A, share revocation, session revocation, export, and workspace deletion (3 desktop-only visual matrix specs intentionally skipped on mobile runner) |
| Live isolated stack benchmarks (`cairn-next` at `127.0.0.1:3201`) | History API `p50 = 114 ms`, `p95 = 138 ms` (20 samples); full archive audit pickup through non-root offline `static-scanner` completed in `4014 ms`; navigation load times `948–1716 ms` across 9 public & operator routes; `0` horizontal overflow failures across `24` viewport checks (`320`, `390`, `768`, `1440` px); `0` page errors; `0` HTTP 500s |
| Scanner isolation & backup recovery | `cairn-next-static-scanner-1` confirmed `User=10001:10001`, `Net=none`, `ReadOnly=true`, `CapDrop=[ALL]`, `Pids=64`; `pg_dump` -> `pg_restore` into fresh `cairn_restore_check` recovered `13` active jobs (`inv-0d975f07c453b016c4d4e142`), and double execution of `migrations/001..007.sql` exited `0`; `scripts/validate_reports.py --live` reported `VALID` |
| External integrations (`AC-17` hosted-only) | GitHub API redirects/SHAs, OAuth state integrity, OpenAI-compatible citations, and Celesto cleanup errors verified with test doubles; real external provider staging accounts remain pending operator acceptance |

### Isolated local deployment (`cairn-next`)

- **Web origin:** `http://127.0.0.1:3201` (health: `/api/health`)
- **API origin:** `http://127.0.0.1:8282` (readiness: `/ready`)
- **Private env & state root:** `~/.local/state/cairn-next/next.env` (`CAIRN_ACCESS_MODE=local`, `CAIRN_API_RATE_LIMIT=600`), data under `~/.local/state/cairn-next/data`
- **Inspect services:** `docker compose --env-file ~/.local/state/cairn-next/next.env -p cairn-next ps` (services: `ledger`, `api`, `web`, `audit-worker`, `static-scanner`, `maintenance`)
- **Previous local stacks preserved untouched:** `cairn-*` (`3000`/`8080`) and `cairn-showcase-*` (`3101`/`8182`)
