-- Optional workspace email/password credentials stored separately from external OAuth providers.
CREATE TABLE IF NOT EXISTS cairn_credentials (
    email TEXT PRIMARY KEY,
    display_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cairn_credentials_account ON cairn_credentials(account_id);

