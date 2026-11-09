-- Phase 2: Explicit job routing, workflow tracking, source provenance, and session revocation.
-- Additive and idempotent: safe to run repeatedly on populated legacy databases.

ALTER TABLE cairn_web_jobs
    ADD COLUMN IF NOT EXISTS job_kind TEXT NOT NULL DEFAULT 'legacy_verification',
    ADD COLUMN IF NOT EXISTS workflow TEXT NOT NULL DEFAULT 'verification',
    ADD COLUMN IF NOT EXISTS request_id TEXT,
    ADD COLUMN IF NOT EXISTS archive_sha256 TEXT,
    ADD COLUMN IF NOT EXISTS source_digest TEXT,
    ADD COLUMN IF NOT EXISTS source_digest_version TEXT,
    ADD COLUMN IF NOT EXISTS result_kind TEXT,
    ADD COLUMN IF NOT EXISTS result_schema_version INTEGER,
    ADD COLUMN IF NOT EXISTS stage_name TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'cairn_web_jobs_job_kind_check'
    ) THEN
        ALTER TABLE cairn_web_jobs
            ADD CONSTRAINT cairn_web_jobs_job_kind_check
            CHECK (job_kind IN ('legacy_verification', 'revision_review', 'application_audit', 'claim_review'));
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'cairn_web_jobs_workflow_check'
    ) THEN
        ALTER TABLE cairn_web_jobs
            ADD CONSTRAINT cairn_web_jobs_workflow_check
            CHECK (workflow IN ('verification', 'audit'));
    END IF;
END
$$;

-- Backfill legacy rows and pre-migration revision_review / audit entries deterministically.
UPDATE cairn_web_jobs
SET
    job_kind = CASE
        WHEN manifest->>'kind' = 'revision_review' OR result->>'kind' = 'revision_review' THEN 'revision_review'
        WHEN manifest->>'kind' = 'application_audit' OR result->>'kind' = 'application_audit' THEN 'application_audit'
        WHEN manifest->>'kind' = 'claim_review' OR result->>'kind' = 'claim_review' THEN 'claim_review'
        ELSE 'legacy_verification'
    END,
    workflow = CASE
        WHEN manifest->>'kind' = 'application_audit' OR result->>'kind' = 'application_audit' THEN 'audit'
        ELSE 'verification'
    END,
    result_kind = COALESCE(
        result_kind,
        result->>'kind',
        CASE WHEN result IS NOT NULL THEN 'investigation_report' ELSE NULL END
    ),
    result_schema_version = COALESCE(
        result_schema_version,
        CASE
            WHEN (result->>'schema_version') ~ '^[0-9]+$' THEN (result->>'schema_version')::INTEGER
            WHEN result IS NOT NULL THEN 1
            ELSE NULL
        END
    )
WHERE (manifest->>'kind' IN ('revision_review', 'application_audit', 'claim_review') AND job_kind = 'legacy_verification')
   OR (result IS NOT NULL AND (result_kind IS NULL OR result_schema_version IS NULL));

CREATE INDEX IF NOT EXISTS cairn_web_jobs_claim
    ON cairn_web_jobs(status, job_kind, created_at)
    WHERE status = 'queued' AND NOT deleted;

CREATE INDEX IF NOT EXISTS cairn_web_jobs_owner_workflow
    ON cairn_web_jobs(account_id, workflow, created_at DESC, investigation_id DESC)
    WHERE NOT deleted;

CREATE TABLE IF NOT EXISTS cairn_source_revisions (
    source_revision_id TEXT PRIMARY KEY,
    investigation_id TEXT NOT NULL REFERENCES cairn_web_jobs(investigation_id),
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    source_kind TEXT NOT NULL CHECK (source_kind IN ('github_commit', 'archive', 'saved_finding', 'claim_only')),
    project_key TEXT NOT NULL,
    repository_id BIGINT,
    display_name TEXT NOT NULL,
    submitted_ref TEXT,
    resolved_sha TEXT,
    content_digest TEXT,
    digest_version TEXT,
    archive_sha256 TEXT,
    adapter_version TEXT NOT NULL DEFAULT '1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cairn_source_revisions_project
    ON cairn_source_revisions(account_id, project_key, created_at DESC);

ALTER TABLE cairn_sessions
    ADD COLUMN IF NOT EXISTS session_id TEXT,
    ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

UPDATE cairn_sessions
SET session_id = substr(token_hash, 1, 16)
WHERE session_id IS NULL;

CREATE INDEX IF NOT EXISTS cairn_sessions_account_active
    ON cairn_sessions(account_id, revoked_at, expires_at);

ALTER TABLE cairn_job_events
    ADD COLUMN IF NOT EXISTS stage TEXT;

