-- Milestone 2: Persistent personal projects (organization-ready additive schema).
-- Additive and idempotent: preserves all existing records, account ownership,
-- historical evidence, and existing /workspace/audits/<id> URLs.
-- Rollback safety: dropping project_id columns and cairn_projects leaves all
-- historical jobs, source revisions, findings, and comparisons intact.

CREATE TABLE IF NOT EXISTS cairn_projects (
    project_id TEXT PRIMARY KEY,
    owner_account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    organization_id TEXT,
    slug TEXT NOT NULL,
    project_key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    source_kind TEXT NOT NULL DEFAULT 'archive'
        CHECK (source_kind IN ('archive', 'github_repository', 'mixed')),
    repository_id BIGINT,
    repository_full_name TEXT,
    default_ref TEXT,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (owner_account_id, project_key),
    UNIQUE (owner_account_id, slug)
);

CREATE INDEX IF NOT EXISTS cairn_projects_owner_updated
    ON cairn_projects(owner_account_id, archived_at, updated_at DESC);

CREATE INDEX IF NOT EXISTS cairn_projects_org
    ON cairn_projects(organization_id)
    WHERE organization_id IS NOT NULL;

ALTER TABLE cairn_source_revisions
    ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES cairn_projects(project_id) ON DELETE SET NULL;

ALTER TABLE cairn_web_jobs
    ADD COLUMN IF NOT EXISTS project_id TEXT REFERENCES cairn_projects(project_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cairn_source_revisions_project_id
    ON cairn_source_revisions(account_id, project_id, created_at DESC)
    WHERE project_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS cairn_web_jobs_project_id
    ON cairn_web_jobs(account_id, project_id, created_at DESC)
    WHERE project_id IS NOT NULL AND NOT deleted;

-- Safe idempotent backfill of existing named or GitHub-linked project keys.
-- Excludes legacy unnamed 'arc:default' and per-upload 'arc_unscoped:*' keys
-- so unrelated historical archives are never falsely merged into one project.
INSERT INTO cairn_projects (
    project_id,
    owner_account_id,
    slug,
    project_key,
    name,
    source_kind,
    repository_id,
    repository_full_name,
    default_ref,
    created_at,
    updated_at
)
SELECT
    'prj-' || substr(md5(sr.account_id || ':' || sr.project_key), 1, 16),
    sr.account_id,
    left(
        trim(both '-' FROM regexp_replace(lower(COALESCE(NULLIF(sr.display_name, ''), sr.project_key)), '[^a-z0-9]+', '-', 'g')),
        48
    ) || '-' || substr(md5(sr.account_id || ':' || sr.project_key), 1, 6),
    sr.project_key,
    COALESCE(NULLIF(sr.display_name, ''), sr.project_key),
    CASE
        WHEN sr.source_kind = 'github_commit' OR sr.repository_id IS NOT NULL THEN 'github_repository'
        ELSE 'archive'
    END,
    sr.repository_id,
    CASE
        WHEN sr.source_kind = 'github_commit' THEN sr.display_name
        ELSE NULL
    END,
    sr.submitted_ref,
    sr.first_seen,
    sr.last_seen
FROM (
    SELECT DISTINCT ON (account_id, project_key)
        account_id,
        project_key,
        source_kind,
        repository_id,
        display_name,
        submitted_ref,
        min(created_at) OVER (PARTITION BY account_id, project_key) AS first_seen,
        max(created_at) OVER (PARTITION BY account_id, project_key) AS last_seen
    FROM cairn_source_revisions
    WHERE project_key IS NOT NULL
      AND project_key <> ''
      AND project_key <> 'arc:default'
      AND project_key NOT LIKE 'arc_unscoped:%'
    ORDER BY account_id, project_key, created_at DESC
) sr
ON CONFLICT (owner_account_id, project_key) DO NOTHING;

UPDATE cairn_source_revisions sr
SET project_id = p.project_id
FROM cairn_projects p
WHERE sr.project_id IS NULL
  AND sr.account_id = p.owner_account_id
  AND sr.project_key = p.project_key;

UPDATE cairn_web_jobs j
SET project_id = sr.project_id
FROM cairn_source_revisions sr
WHERE j.project_id IS NULL
  AND j.investigation_id = sr.investigation_id
  AND sr.project_id IS NOT NULL;
