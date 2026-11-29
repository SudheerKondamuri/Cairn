import vulnerable from "../../public/evidence/northstar-vulnerable.json";
import patched from "../../public/evidence/northstar-patched.json";
import flaskAuditSample from "../../public/evidence/flask-sample-audit.json";
import flaskRetestSample from "../../public/evidence/flask-sample-retest.json";

export type Attempt = {
  path: string;
  param_name: string;
  param_value: string;
  status: number | null;
  body: string;
  elapsed_ms: number;
  marker_detected: boolean;
  outcome: string;
};
export type Inspection = {
  path: string;
  start_line: number;
  end_line: number;
  text: string;
  source_hash?: string;
};
export type DependencyEvent = {
  command?: string[];
  manifest?: string | null;
  installed?: boolean;
  exit_code?: number;
  stdout?: string;
  stderr?: string;
  network_mode?: string;
  reason?: string;
  supported?: boolean;
};
export type Report = {
  investigation_id: string;
  generated_at: string;
  verdict: string;
  summary: string;
  claim: { report: string; runtime: string; subject_type: string };
  evidence: {
    attempts: Attempt[];
    inspections?: Inspection[];
    source_hash: string | null;
    agent_rationale?: string | null;
    request: { path: string; param_name: string; param_value: string };
    independent_recheck: {
      fresh_token?: string;
      marker_detected: boolean;
      outcome: string;
      status?: number;
      request_constructed_by?: string;
    } | null;
  };
  dependencies?: {
    mode?: string;
    events?: DependencyEvent[];
    install_scripts_allowed?: boolean;
    network_during_install_allowed?: boolean;
  };
  lifecycle: {
    sandbox_name: string;
    sandbox_deleted: boolean;
    wall_clock_s: number;
    source_uploaded?: boolean;
    application_started?: boolean;
    process_launched?: boolean;
    isolation?: string;
    network_policy?: string;
    auto_discovered_port?: number;
    subject_manifest?: {
      file_count: number;
      files: string[];
      source_hash: string;
    };
  };
  subject?: {
    port?: number;
    source_hash?: string;
    working_directory?: string;
    repository?: string | null;
    commit?: string | null;
    ref?: string | null;
  };
  explanation?: { why: string[]; remediation: string[]; next_action: string };
  error?: string | null;
};
export const published = [
  {
    slug: "northstar-vulnerable",
    title: "Northstar Diagnostics",
    version: "1.4.2",
    description:
      "A host parameter crosses the boundary from data into a shell command.",
    report: vulnerable as Report,
  },
  {
    slug: "northstar-patched",
    title: "Northstar Diagnostics",
    version: "1.4.3",
    description:
      "An argument-vector implementation is investigated against the same claim.",
    report: patched as Report,
  },
];

export const publishedAudits = [
  {
    slug: "northstar-config-audit",
    title: "Northstar Diagnostics Config",
    version: "1.4.2",
    description:
      "Sanitized static application audit showing an included .env file and disabled Flask session cookie Secure flag across 4 assessed rules.",
    audit: flaskAuditSample as ApplicationAudit,
    download: "/evidence/flask-sample-audit.json",
  },
  {
    slug: "northstar-config-retest",
    title: "Northstar Diagnostics Config",
    version: "Retest",
    description: "The revised example enables secure cookies and excludes the operational environment file. The report records the checks that ran and those that were skipped.",
    audit: flaskRetestSample as ApplicationAudit,
    download: "/evidence/flask-sample-retest.json",
  },
];
export function safeRandomUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => {
    const n = Number(c);
    const rnd =
      typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function"
        ? crypto.getRandomValues(new Uint8Array(1))[0]
        : Math.floor(Math.random() * 256);
    return (n ^ (rnd & (15 >> (n / 4)))).toString(16);
  });
}

export function verdictLabel(verdict: string) {
  return (
    (
      {
        verified: "Vulnerability verified",
        not_reproduced: "Not reproduced",
        inconclusive: "Inconclusive",
        supported: "Supported",
        contradicted: "Contradicted",
        insufficient_evidence: "Insufficient evidence",
        audit_completed: "Audit completed",
        findings_present: "Findings observed",
        no_findings_in_assessed_checks: "No findings in assessed checks",
        no_findings_with_incomplete_coverage: "Incomplete coverage",
        checks_failed: "Checks failed",
        no_supported_checks_applied: "No supported checks applied",
      } as Record<string, string>
    )[verdict] || "Outcome unavailable"
  );
}
export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }).format(date) + " UTC";
}
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const strings = (value: unknown) =>
  Array.isArray(value) && value.every((x) => typeof x === "string");
export function isReport(value: unknown): value is Report {
  if (!object(value)) return false;
  const { claim, evidence, lifecycle, explanation } = value;
  if (!object(claim) || !object(evidence) || !object(lifecycle)) return false;
  const recheck = evidence.independent_recheck;
  return (
    [
      value.investigation_id,
      value.generated_at,
      value.verdict,
      value.summary,
      claim.report,
      claim.runtime,
      claim.subject_type,
      lifecycle.sandbox_name,
    ].every((x) => typeof x === "string") &&
    (evidence.source_hash === null || typeof evidence.source_hash === "string") &&
    typeof lifecycle.sandbox_deleted === "boolean" &&
    typeof lifecycle.wall_clock_s === "number" &&
    Number.isFinite(lifecycle.wall_clock_s) &&
    (evidence.agent_rationale == null ||
      typeof evidence.agent_rationale === "string") &&
    Array.isArray(evidence.attempts) &&
    evidence.attempts.every(
      (a) =>
        object(a) &&
        [a.path, a.param_name, a.param_value, a.body, a.outcome].every(
          (x) => typeof x === "string",
        ) &&
        typeof a.marker_detected === "boolean" &&
        typeof a.elapsed_ms === "number" &&
        (a.status === null || typeof a.status === "number"),
    ) &&
    (recheck === null ||
      (object(recheck) &&
        typeof recheck.marker_detected === "boolean" &&
        typeof recheck.outcome === "string" &&
        (recheck.fresh_token === undefined ||
          typeof recheck.fresh_token === "string"))) &&
    (explanation === undefined ||
      (object(explanation) &&
        strings(explanation.why) &&
        strings(explanation.remediation) &&
        typeof explanation.next_action === "string"))
  );
}

export type RevisionReview = {
  kind: "revision_review";
  schema_version: 2;
  verdict: "inconclusive";
  claim: string;
  repository: string;
  commit: string;
  checks: { id: number; name: string; outcome: string }[];
  total_checks: number;
};
export function isRevisionReview(value: unknown): value is RevisionReview {
  return object(value) && value.kind === "revision_review" && value.schema_version === 2 &&
    value.verdict === "inconclusive" && typeof value.claim === "string" &&
    typeof value.repository === "string" && /^[\w.-]+\/[\w.-]+$/.test(value.repository) &&
    typeof value.commit === "string" && /^[a-f0-9]{40}$/.test(value.commit) &&
    Array.isArray(value.checks) && typeof value.total_checks === "number" &&
    Number.isSafeInteger(value.total_checks) && value.total_checks >= value.checks.length &&
    value.checks.every(c => object(c) && Number.isSafeInteger(c.id) && typeof c.name === "string" && typeof c.outcome === "string");
}

export type AuditFinding = {
  id: string;
  fingerprint: string;
  fingerprint_version: number;
  rule_id: string;
  rule_version: string;
  title: string;
  severity: "high" | "medium" | "low" | "informational";
  confidence: "high" | "medium" | "low";
  path: string;
  line_start: number | null;
  line_end: number | null;
  evidence_ids: string[];
  observation: string;
  impact?: string;
  limitation: string;
  remediation: string;
};

export type AuditCheck = {
  rule_id: string;
  rule_version: string;
  status: "assessed" | "partial" | "skipped" | "failed";
  reason: string;
  files_examined: number;
  files_skipped: number;
};

export type AuditEvidenceItem = {
  id: string;
  type: string;
  rule_id: string;
  path: string;
  line_start: number | null;
  line_end: number | null;
  observation: string;
  excerpt: string | null;
  setting?: string;
  observed_value?: boolean | null;
  symbol?: string;
  redacted?: boolean;
};

export type FindingTriageState = {
  finding_id: string;
  triage_state: "open" | "acknowledged" | "dismissed";
  triage_version: number;
  triage_reason: string | null;
  triage_actor: string | null;
  triage_updated_at: string | null;
};

export type TriageEvent = {
  event_id: number;
  finding_id: string;
  actor: string;
  prior_state: "open" | "acknowledged" | "dismissed";
  new_state: "open" | "acknowledged" | "dismissed";
  reason: string | null;
  triage_version: number;
  created_at: string;
};

export type ComparableBaseline = {
  investigation_id: string;
  display_name: string;
  resolved_sha: string;
  source_digest: string | null;
  created_at: string;
  findings_count: number;
};

export type AuditComparisonItem = {
  category: "new" | "still_observed" | "no_longer_observed" | "cannot_compare";
  fingerprint: string;
  fingerprint_version: number;
  rule_id: string;
  severity: string;
  title: string;
  path: string;
  baseline_finding_id: string | null;
  candidate_finding_id: string | null;
  baseline_line_start: number | null;
  candidate_line_start: number | null;
  triage_state: string | null;
  baseline_triage_state: string | null;
  reason: string;
};

export type AuditComparison = {
  algorithm_version: string;
  comparable: boolean;
  compatibility: {
    comparable: boolean;
    project_key?: string;
    display_name?: string;
    digest_version?: string;
    rule_profile_version?: string;
    coverage_regression: boolean;
    reason: string;
  };
  baseline: {
    investigation_id: string;
    content_digest: string | null;
    resolved_sha: string | null;
    findings_count: number;
  };
  candidate: {
    investigation_id: string;
    content_digest: string | null;
    resolved_sha: string | null;
    findings_count: number;
  };
  counts: {
    new: number;
    still_observed: number;
    no_longer_observed: number;
    cannot_compare: number;
  };
  coverage_changes: {
    rule_id: string;
    baseline_status: string;
    candidate_status: string;
    baseline_rule_version?: string;
    candidate_rule_version?: string;
    baseline_files_examined: number;
    candidate_files_examined: number;
    regression: boolean;
  }[];
  items: AuditComparisonItem[];
};

export type ApplicationAudit = {
  schema_version: 1;
  kind: "application_audit";
  analyzer: {
    build: string;
    rule_profile_version: string;
    enabled_rules: string[];
    execution_backend: string;
  };
  source: {
    kind: string;
    project_id?: string | null;
    project_key: string;
    display_name: string;
    repository_id?: number | null;
    repository?: string | null;
    submitted_ref?: string | null;
    resolved_sha?: string | null;
    content_digest: string;
    digest_version: string;
    archive_sha256?: string | null;
  };
  inventory: {
    included_file_count: number;
    included_paths: string[];
    excluded_count: number;
    excluded_paths: { path: string; reason: string }[];
    oversized_skipped_files: { path: string; size_bytes: number; limit_bytes: number }[];
    languages: string[];
    manifests: string[];
    lockfiles: string[];
  };
  checks: AuditCheck[];
  findings: AuditFinding[];
  evidence_catalog: AuditEvidenceItem[];
  coverage: {
    headline: string;
    outcome: string;
    parser_failures: { path: string; parser: string; reason: string }[];
    limits?: Record<string, unknown>;
    advisory_freshness?: { status: string; reason: string };
    unassessed_categories: string[];
  };
  timings?: { wall_clock_s?: number };
};

export function isApplicationAudit(value: unknown): value is ApplicationAudit {
  return (
    object(value) &&
    value.kind === "application_audit" &&
    value.schema_version === 1 &&
    object(value.source) &&
    object(value.coverage) &&
    Array.isArray(value.checks) &&
    Array.isArray(value.findings) &&
    Array.isArray(value.evidence_catalog)
  );
}

export type ClaimReviewEvidence = {
  id: string;
  type: string;
  rule_id: string;
  path: string;
  line_start: number | null;
  line_end: number | null;
  observation: string;
  excerpt: string | null;
  setting?: string;
  observed_value?: boolean | null;
};

export type ClaimReview = {
  schema_version: 1;
  kind: "claim_review";
  generated_at: string;
  verdict: "supported" | "contradicted" | "insufficient_evidence";
  claim: string;
  summary: string;
  private_report_text?: string;
  evidence_provenance?: {
    source_type: string;
    verified_by_provider: boolean;
    label: string;
  };
  claim_binding?: {
    bound: boolean;
    matched_signals: string[];
    reason: string;
  };
  predicate: {
    rule_id: string;
    condition: string;
    path: string;
    symbol?: string | null;
  };
  subject: {
    kind: string;
    display_name: string;
    repository?: string | null;
    resolved_sha?: string | null;
    content_digest?: string | null;
    digest_version?: string | null;
  };
  supporting_evidence_ids: string[];
  conflicting_evidence_ids: string[];
  evidence: ClaimReviewEvidence[];
  missing_information: string[];
  next_review_step: string;
  scope: string;
  originating_finding?: {
    audit_id: string;
    finding_id: string;
    rule_id: string;
    path: string;
  };
};

export function isClaimReview(value: unknown): value is ClaimReview {
  return (
    object(value) &&
    value.kind === "claim_review" &&
    value.schema_version === 1 &&
    (value.verdict === "supported" ||
      value.verdict === "contradicted" ||
      value.verdict === "insufficient_evidence") &&
    typeof value.claim === "string" &&
    typeof value.summary === "string" &&
    object(value.predicate) &&
    object(value.subject) &&
    Array.isArray(value.evidence) &&
    Array.isArray(value.missing_information)
  );
}
