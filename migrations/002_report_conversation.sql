CREATE TABLE IF NOT EXISTS cairn_report_turns (
    investigation_id TEXT NOT NULL REFERENCES cairn_web_jobs(investigation_id),
    position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 100),
    request_id UUID NOT NULL,
    question TEXT NOT NULL,
    answer JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (investigation_id, position),
    UNIQUE (investigation_id, request_id)
);
