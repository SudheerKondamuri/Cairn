CREATE TABLE IF NOT EXISTS cairn_guest_cleanup (
    investigation_id TEXT PRIMARY KEY REFERENCES cairn_web_jobs(investigation_id),
    provider_id TEXT NOT NULL UNIQUE,
    attempt_after TIMESTAMPTZ NOT NULL DEFAULT now()
);
