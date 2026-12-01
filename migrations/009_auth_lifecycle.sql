-- Additive authentication lifecycle schema: email verification, password reset/recovery tokens,
-- MFA challenge tokens, optional TOTP two-factor authentication, and hashed recovery codes.
-- Fully backward-compatible with existing cairn_accounts, cairn_identities, and cairn_credentials rows.

ALTER TABLE cairn_credentials
    ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS password_updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS cairn_auth_tokens (
    token_hash TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id) ON DELETE CASCADE,
    email TEXT NOT NULL DEFAULT '',
    purpose TEXT NOT NULL CHECK (purpose IN ('email_verify', 'password_reset', 'mfa_challenge')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cairn_auth_tokens_account_purpose
    ON cairn_auth_tokens (account_id, purpose, expires_at DESC);

CREATE INDEX IF NOT EXISTS cairn_auth_tokens_email_purpose
    ON cairn_auth_tokens (email, purpose, expires_at DESC);

CREATE TABLE IF NOT EXISTS cairn_account_mfa (
    account_id TEXT PRIMARY KEY REFERENCES cairn_accounts(account_id) ON DELETE CASCADE,
    totp_secret_enc TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    enrolled_at TIMESTAMPTZ,
    last_used_step BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cairn_mfa_recovery_codes (
    code_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cairn_mfa_recovery_codes_account
    ON cairn_mfa_recovery_codes (account_id, used_at);
