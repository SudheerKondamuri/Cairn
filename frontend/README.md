# Cairn web application

Next.js public evidence pages and an account-based investigation workspace. Google/GitHub sign-in, three investigations per account, 50 globally, read-only GitHub App revision reviews, saved private report questions, public GitHub import, live worker events, cancellation, private report history, exports, revocable sharing, and administrator controls.

Local mode (`CAIRN_ACCESS_MODE=local`) opens the workspace directly without sign-in. Hosted deployments support email and password plus optional GitHub and Google OAuth. Open `/sign-in` to sign in or create an account. The private workspace is at `/workspace`, and recorded reports are at `/examples`. Operator keys are no longer used. The public pages work without provider credentials.

For frontend development, copy `.env.example` to `.env.local` without overwriting an existing file, configure the server-only values, then run `npm ci` and `npm run dev` from `frontend/`. From the repository root, install frontend dependencies with `npm ci --prefix frontend`. Both modes require a matching server-side API key. See the [workspace release guide](../docs/WORKSPACE_RELEASE.md) for backend, OAuth, model and worker configuration. `npm run build` creates the standalone production server. `npm run start` serves it on loopback.

Checks: `npm run typecheck`, `npm run lint`, `npm run build`. Account integration tests use isolated PostgreSQL; no live Celesto calls are required for these tests. Production OAuth and a fresh Celesto job require real configured providers.

Design: the existing basalt/red Cairn identity, self-hosted Manrope/Schibsted Grotesk, authored CSS, light/dark workspace themes, and responsive keyboard-accessible controls. Taste and Impeccable informed the interface. AI coding assistance: OpenAI Codex.
