# Cairn — Milestone 3 Completion Report (Full Authentication & Account Lifecycle)

**Status:** Completed (within current container verification boundaries; awaiting explicit owner authorization for Milestone 4)  
**Scope Executed:** Milestone 3 only — complete email/password authentication lifecycle alongside GitHub and Google OAuth, configurable outbound email provider interface, optional TOTP two-factor authentication with one-time recovery codes, account security settings UI, additive backward-compatible migration (`009_auth_lifecycle.sql`), and export/deletion hardening.

---

## 1. Implemented Functionality

### A. Additive Backward-Compatible Schema (`migrations/009_auth_lifecycle.sql`)
- Extends `cairn_credentials` with nullable `email_verified_at TIMESTAMPTZ` and `password_updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`. Existing accounts remain sign-in compatible without forced re-registration (`CAIRN_REQUIRE_EMAIL_VERIFICATION` defaults to `false`).
- Adds `cairn_auth_tokens` storing only SHA-256 hashes of single-use expiring tokens (`email_verify`, `password_reset`, `mfa_challenge`) with attempt counters (`attempts`), `expires_at`, and `consumed_at`.
- Adds `cairn_account_mfa` storing authenticated-encrypted TOTP secrets (`totp_secret_enc`), activation state (`enabled`, `enrolled_at`), and `last_used_step` for replay protection.
- Adds `cairn_mfa_recovery_codes` storing only account-salted SHA-256 hashes of single-use recovery codes with `used_at`.
- **Rollback safety:** All changes are purely additive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`). Dropping the three new tables and two nullable/defaulted columns reverts cleanly without deleting any existing accounts, OAuth identities, credentials, projects, or audit records.

### B. Pure-Python Auth Crypto & Configurable Email Provider (`core/auth_security.py`, `core/mailer.py`)
- **`core/auth_security.py`** (zero external dependencies):
  - Email normalization/validation and password strength policy (`10–128` chars, rejects blank/common weak passwords, requires letters + number/symbol or a `14+` char passphrase).
  - Single-use opaque token generation (`secrets.token_urlsafe(32)`) and SHA-256 hashing.
  - Encrypt-then-MAC (`v1:<nonce>:<ciphertext>:<hmac-sha256>`) envelope for encrypting TOTP secrets at rest using `CAIRN_MFA_ENCRYPTION_KEY` (with HKDF-style SHA-256 fallback derived from `CAIRN_API_KEY`).
  - RFC 6238 SHA-1 TOTP implementation (`totp_at`, `verify_totp_code` with `±1` 30-second step window and `last_used_step` replay guard, `build_otpauth_uri`).
  - 8 one-time `XXXX-XXXX` recovery codes stored exclusively as account-scoped SHA-256 hashes.
- **`core/mailer.py`** (configurable provider interface):
  - `NullEmailProvider` (`CAIRN_EMAIL_PROVIDER=none`, default): Honest unconfigured state; never claims delivery succeeded.
  - `SmtpEmailProvider` (`CAIRN_EMAIL_PROVIDER=smtp`): Python stdlib `smtplib` with `STARTTLS` / `SMTP_SSL`, CRLF header-injection guards, and timeout controls.
  - `ConsoleEmailProvider` (`CAIRN_EMAIL_PROVIDER=console`): Explicit local/dev/test opt-in sink.
  - Link builders strictly enforce server-configured `CAIRN_APP_ORIGIN` (requiring HTTPS for non-localhost origins; never trusting client `Host` headers).

### C. Backend Persistence & API Endpoints (`api/app.py`, `api/workspace_store.py`, `api/workspace_api.py`)
- Exposes `capabilities.dependencies.email_delivery` (`available` | `unavailable`), `capabilities.features.mfa_totp`, and account security status (`email`, `email_verified`, `has_password`, `mfa_enabled`, `recovery_codes_remaining`).
- **Registration (`POST /api/web/auth/register`)**: Enforces password policy, creates `scrypt` credential + session, and sends a 24-hour verification link when an email provider is configured (honestly returning `verification_email_sent` and `email_delivery_configured`).
- **Login + 2FA Challenge (`POST /api/web/auth/login`, `POST /api/web/auth/mfa/verify`)**:
  - When `mfa_enabled=TRUE`, `login` returns `{ mfa_required: true, challenge_token, expires_in: 300 }` without issuing a session cookie.
  - `mfa/verify` enforces a 5-attempt lockout cap, verifies TOTP (recording `last_used_step`) or consumes a single-use recovery code, and only then issues the `cairn_sessions` token.
- **Email Verification (`POST /api/web/auth/verify-email`, `POST /api/web/account/verify-email/resend`)**: Single-use atomic token consumption (`FOR UPDATE`), honest `503 email_not_configured` when mailer is absent.
- **Password Reset & Recovery (`POST /api/web/auth/password-reset/request`, `POST /api/web/auth/password-reset/confirm`)**: Uniform anti-enumeration response when mailer is configured; honest `503 email_not_configured` when unconfigured; confirming reset updates `scrypt` password hash and revokes **all** active sessions + pending reset/MFA tokens.
- **Password Change (`POST /api/web/account/password`)**: Verifies current password (or attaches a workspace password + email for OAuth-only accounts) with optional revocation of all other active sessions.
- **2FA Management (`POST /api/web/account/mfa/{enroll,confirm,disable,recovery-codes}`)**: Pending secret until confirmed with a valid TOTP code; disabling or regenerating recovery codes requires current password or active TOTP/recovery code reconfirmation.
- **Export & Deletion Hardening**:
  - `export_account_data` exports boolean security metadata (`has_password`, `email_verified`, `mfa_enabled`, `mfa_enrolled_at`, `recovery_codes_remaining`) — never password hashes, TOTP secrets, recovery code hashes, or raw tokens.
  - `delete_workspace` purges `cairn_auth_tokens`, `cairn_mfa_recovery_codes`, `cairn_account_mfa`, and `cairn_credentials` alongside sessions, projects, and jobs.

### D. Frontend Auth Pages, BFF Routes & Account Security Settings
- **BFF Routes** (all enforcing `sameOrigin` CSRF checks, bounded payloads, and `Cache-Control: no-store`):
  - Updated `/api/auth/credentials` (handles `mfa_required` pass-through without setting a cookie + `mode: "mfa_verify"`).
  - Added `/api/auth/verify-email`, `/api/auth/password-reset/request`, `/api/auth/password-reset/confirm`.
  - Updated `/api/workspace/account/[action]` (`password`, `delete`, `allowance-requests`) and `/api/workspace/[...path]` (`account/verify-email/resend`, `account/mfa/{enroll,confirm,disable,recovery-codes}`).
- **Auth UI Pages** (preserving Cairn's approved emerald/graphite/cool-neutral split design):
  - Updated `/sign-in` (`sign-in-form.tsx`): Added "Forgot password?" link, password policy hints, `?reset=1` / `?verified=1` status notices, and seamless 2FA TOTP/recovery verification step.
  - Added `/forgot-password` (`forgot-password-form.tsx`): Honest unconfigured email delivery notice when SMTP/mailer is unavailable, uniform anti-enumeration confirmation when configured.
  - Added `/reset-password` (`reset-password-form.tsx`): Token format guard, new password + confirmation strength validation, redirects to `/sign-in?reset=1`.
  - Added `/verify-email` (`verify-email-view.tsx`): Explicit click-to-verify confirmation preventing email security scanners from auto-consuming single-use tokens via prefetch.
- **Settings UI (`/workspace/settings`)**:
  - Added `AccountSecurityPanel` (`frontend/src/components/account-security-panel.tsx`): Email verification status + resend button, password change / OAuth password attachment form with "Sign out other sessions" toggle, and complete TOTP 2FA setup (Base32 key copy + `otpauth://` URI + 6-digit activation + one-time recovery codes copy/download + regenerate/disable with reconfirmation).
- **Environment Documentation (`/.env.example`)**: Added empty server-side placeholders for `CAIRN_EMAIL_PROVIDER`, `CAIRN_EMAIL_FROM`, `CAIRN_SMTP_HOST`, `CAIRN_SMTP_PORT`, `CAIRN_SMTP_USER`, `CAIRN_SMTP_PASSWORD`, `CAIRN_SMTP_STARTTLS`, `CAIRN_SMTP_SSL`, `CAIRN_MFA_ENCRYPTION_KEY`, `CAIRN_PASSWORD_AUTH`, and `CAIRN_REQUIRE_EMAIL_VERIFICATION`.

---

## 2. Verification Boundary Matrix

| Category | Status | Details |
| --- | --- | --- |
| **Independently Verified (Current Container)** | Passed | `python3 -m py_compile` on all new/modified Python modules; `python3 -m unittest -v tests/test_milestone3_auth_lifecycle.py` (9/9 pure tests covering RFC 6238 SHA-1 TOTP test vectors, replay rejection, Encrypt-then-MAC roundtrip & tamper detection, recovery codes, password policy, token hashing, `Null`/`Console`/`Smtp` mailers, CRLF rejection, HTTPS origin guard); `npx --yes tsx --test` across `milestone1.test.ts`, `milestone2.test.ts`, `milestone3.test.ts` (15/15 passing); `compile_applet` (Next.js production build) & `lint_applet` (0 errors); live HTTP route/security checks (`/`, `/sign-in`, `/forgot-password`, `/reset-password`, `/verify-email` -> `200`; `/workspace/settings` -> `307`; unauth `/api/workspace/account/password` & `/api/workspace/account/mfa/enroll` -> `401`; cross-origin `/api/auth/password-reset/request` & `/api/auth/verify-email` -> `403`); Playwright headless Chromium desktop (`1440x900`) & mobile (`390x844`) inspection with 0 console errors and 0 horizontal overflow. |
| **Covered by Historical Test Evidence** | Baseline Only | Pre-Milestone-3 `pytest` suites from upstream commit `542c880c149a4b3ff7a7c87af9249bde37f6194c` (pre-dates `008_projects.sql` and `009_auth_lifecycle.sql`). All `_reset_schema()` helpers in `tests/test_phase2..6*.py` were updated to drop the new auth tables cleanly. |
| **Blocked by Missing Infrastructure (Release Checklist — Milestone 4)** | Pending Postgres / Flask / Docker | Live execution of `migrations/009_auth_lifecycle.sql` on PostgreSQL, end-to-end Flask + psycopg `test_milestone3_full_auth_lifecycle_integration` (`tests/test_milestone3_auth_lifecycle.py`), authenticated browser walkthrough of `/workspace/settings` security controls, and full `pytest` + Docker Compose migration/restore drill. |
| **External Provider Acceptance Pending** | Pending Credentials | Live SMTP/STARTTLS delivery against a real transactional email provider (`CAIRN_EMAIL_PROVIDER=smtp`) and live GitHub/Google OAuth round-trips + account linking against production OAuth client credentials. |

---

## 3. Outbound Email Provider Configuration Guide

To enable email verification and password reset delivery on a hosted deployment, configure these server-side environment variables (never expose to client bundles):

```bash
CAIRN_APP_ORIGIN=https://your-cairn-domain.example
CAIRN_EMAIL_PROVIDER=smtp
CAIRN_EMAIL_FROM=no-reply@your-cairn-domain.example
CAIRN_SMTP_HOST=smtp.provider.example
CAIRN_SMTP_PORT=587
CAIRN_SMTP_STARTTLS=true
CAIRN_SMTP_USER=...
CAIRN_SMTP_PASSWORD=...
CAIRN_MFA_ENCRYPTION_KEY=<32+ byte random secret>
# Optional: set to true only after verifying SMTP delivery and existing user verification status
CAIRN_REQUIRE_EMAIL_VERIFICATION=false
```

For isolated local development/testing without external SMTP credentials, set `CAIRN_EMAIL_PROVIDER=console` to inspect metadata in server logs without touching external mail infrastructure. Leave `CAIRN_EMAIL_PROVIDER=none` (default) to keep honest unavailable notices active.

---

## 4. Roadmap Mapping & Next Step

- **Milestone 1** (First Session, Honest Audit Intake/Progress & Visual Cohesion): **Completed**
- **Milestone 2** (Persistent Projects, Comparison Safety, Claim Provenance & Grounded Q&A): **Completed**
- **Milestone 3** (Full Authentication & Account Lifecycle): **Completed**
- **Milestone 4** (Full-Stack Release Verification, PostgreSQL/Docker Drill & Staging Handoff): **Next — awaiting explicit owner authorization**
