-- Phase 2: Relational finding triage, immutable shares, revision comparisons, advisory cache, and deletion receipts.

CREATE TABLE IF NOT EXISTS cairn_findings (
    investigation_id TEXT NOT NULL REFERENCES cairn_web_jobs(investigation_id),
    finding_id TEXT NOT NULL,
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    fingerprint TEXT NOT NULL,
    fingerprint_version INTEGER NOT NULL DEFAULT 1,
    rule_id TEXT NOT NULL,
    rule_version TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('high', 'medium', 'low', 'informational')),
    confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
    path TEXT NOT NULL,
    line_start INTEGER,
    line_end INTEGER,
    title TEXT NOT NULL,
    observation TEXT NOT NULL,
    impact TEXT NOT NULL DEFAULT '',
    remediation TEXT NOT NULL,
    limitations TEXT NOT NULL DEFAULT '',
    evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    triage_state TEXT NOT NULL DEFAULT 'open' CHECK (triage_state IN ('open', 'acknowledged', 'dismissed')),
    triage_version INTEGER NOT NULL DEFAULT 1,
    triage_reason TEXT,
    triage_actor TEXT,
    triage_updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (investigation_id, finding_id)
);

CREATE INDEX IF NOT EXISTS cairn_findings_owner_fingerprint
    ON cairn_findings(account_id, fingerprint);

CREATE TABLE IF NOT EXISTS cairn_triage_events (
    event_id BIGSERIAL PRIMARY KEY,
    investigation_id TEXT NOT NULL,
    finding_id TEXT NOT NULL,
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    actor TEXT NOT NULL,
    prior_state TEXT NOT NULL CHECK (prior_state IN ('open', 'acknowledged', 'dismissed')),
    new_state TEXT NOT NULL CHECK (new_state IN ('open', 'acknowledged', 'dismissed')),
    reason TEXT,
    triage_version INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (investigation_id, finding_id)
        REFERENCES cairn_findings(investigation_id, finding_id)
);

CREATE TABLE IF NOT EXISTS cairn_shares (
    share_id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    investigation_id TEXT NOT NULL REFERENCES cairn_web_jobs(investigation_id),
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    policy_version INTEGER NOT NULL DEFAULT 1,
    projection JSONB NOT NULL,
    revoked_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cairn_shares_investigation
    ON cairn_shares(investigation_id, revoked_at);

CREATE TABLE IF NOT EXISTS cairn_comparisons (
    comparison_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES cairn_accounts(account_id),
    baseline_id TEXT NOT NULL REFERENCES cairn_web_jobs(investigation_id),
    candidate_id TEXT NOT NULL REFERENCES cairn_web_jobs(investigation_id),
    algorithm_version TEXT NOT NULL,
    compatibility JSONB NOT NULL,
    diff JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (account_id, baseline_id, candidate_id, algorithm_version)
);

CREATE TABLE IF NOT EXISTS cairn_advisory_cache (
    account_id TEXT NOT NULL,
    ecosystem TEXT NOT NULL,
    package_name TEXT NOT NULL,
    package_version TEXT NOT NULL,
    source_kind TEXT NOT NULL CHECK (source_kind IN ('osv_live', 'operator_catalog')),
    retrieved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    advisories JSONB NOT NULL DEFAULT '[]'::jsonb,
    PRIMARY KEY (account_id, ecosystem, package_name, package_version)
);

CREATE TABLE IF NOT EXISTS cairn_deletion_receipts (
    receipt_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    jobs_deleted INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('pending_purge', 'purged'))
);

