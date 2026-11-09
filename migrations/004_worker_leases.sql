ALTER TABLE cairn_web_jobs
    ADD COLUMN IF NOT EXISTS worker_id TEXT,
    ADD COLUMN IF NOT EXISTS lease_token TEXT,
    ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS cairn_web_jobs_running_lease
    ON cairn_web_jobs(status, lease_expires_at)
    WHERE status = 'running';

