import {
  published,
  publishedAudits,
  verdictLabel,
  type ApplicationAudit,
  type AuditCheck,
  type Report,
} from "./reports";

export type WorkflowId = "verify" | "audit";

export type EnclaveStep = {
  index: string;
  label: string;
  detail: string;
  artifact: string;
  phase: "intake" | "enclave" | "oracle" | "verdict";
};

export type WorkflowSpec = {
  id: WorkflowId;
  index: string;
  title: string;
  shortLabel: string;
  href: string;
  ctaLabel: string;
  summary: string;
  inputs: string[];
  enclavePolicy: string[];
  outputs: string[];
  specimenTitle: string;
  specimenMeta: string;
  specimenDigest: string;
  specimenVerdict: string;
  specimenVerdictTone: "verified" | "findings" | "cleared";
  specimenSlug: string;
  steps: EnclaveStep[];
};

export type EvidenceConsoleCase = {
  id: string;
  slug: string;
  kind: "verification" | "audit";
  title: string;
  subtitle: string;
  verdictText: string;
  verdictTone: "verified" | "cleared" | "findings";
  cweOrRule: string;
  digest: string;
  recordedAt: string;
  summary: string;
  environmentFacts: Array<{ label: string; value: string }>;
  evidenceRows: Array<{
    label: string;
    location: string;
    status: string;
    tone: "alert" | "safe" | "neutral";
    detail: string;
    code?: string;
  }>;
  coverageNotes: Array<{ label: string; value: string }>;
  unassessed: string[];
  nextAction: string;
};

export type BenchmarkMetric = {
  value: string;
  unit: string;
  label: string;
  context: string;
};

export type IsolationGuarantee = {
  index: string;
  title: string;
  primitive: string;
  description: string;
};

export type CoverageClass = {
  code: string;
  name: string;
  mode:
    | "Runtime reproduction"
    | "Deterministic AST & config"
    | "Bounded text scan"
    | "Advisory matching";
  boundary: string;
  detail: string;
};

export function shortDigest(value: string | null | undefined, length = 12): string {
  if (!value) return "Not recorded";
  return value.trim().slice(0, length);
}

export function summarizeAuditChecks(checks: AuditCheck[]): {
  assessed: number;
  skipped: number;
  failed: number;
  total: number;
} {
  let assessed = 0;
  let skipped = 0;
  let failed = 0;
  for (const check of checks) {
    if (check.status === "assessed" || check.status === "partial") assessed += 1;
    else if (check.status === "skipped") skipped += 1;
    else if (check.status === "failed") failed += 1;
  }
  return { assessed, skipped, failed, total: checks.length };
}

export function getNextStageIndex(current: number, total: number): number {
  if (total <= 0) return 0;
  return (current + 1) % total;
}

export const BENCHMARK_METRICS: BenchmarkMetric[] = [
  {
    value: "0",
    unit: "false positives",
    label: "Independent oracle confirmation",
    context:
      "Measured across the 20-run evaluation matrix (TP 8, TN 9, FP 0). The agent never writes the final verdict.",
  },
  {
    value: "9.1",
    unit: "seconds median",
    label: "MicroVM boot-to-ready",
    context:
      "Hardware-isolated Celesto Firecracker guest provisioned with outbound egress sealed off before process launch.",
  },
  {
    value: "68.6",
    unit: "seconds median",
    label: "Submission to signed proof",
    context:
      "Full end-to-end wall-clock from archive staging to independent marker recheck, bundle export, and guest deletion.",
  },
];

export const ISOLATION_GUARANTEES: IsolationGuarantee[] = [
  {
    index: "01",
    title: "Hardware microVM boundary",
    primitive: "Celesto Firecracker KVM",
    description:
      "Every runtime reproduction executes inside a dedicated ephemeral microVM rather than a shared host process or container. Every run ends with explicit guest deletion.",
  },
  {
    index: "02",
    title: "Air-gapped network policy",
    primitive: "egress: off · 127.0.0.1 only",
    description:
      "Outbound networking is disabled before the guest boots. Subject apps, HTTP probes, and marker checks run strictly over loopback; Cairn fails closed if containment cannot be enforced.",
  },
  {
    index: "03",
    title: "Read-only source staging",
    primitive: "/scan/input:ro · UID 10001",
    description:
      "Static repository audits mount submitted archives and pinned commits read-only inside an unprivileged, capability-dropped scanner. Staged uploads are purged as soon as a run completes.",
  },
  {
    index: "04",
    title: "Independent verification oracle",
    primitive: "Fresh control-plane token",
    description:
      "When an agent proposes an exploit, the trusted control plane outside the model loop fires a fresh cryptographic marker request. Any disagreement downgrades the verdict to inconclusive.",
  },
];

export const COVERAGE_CLASSES: CoverageClass[] = [
  {
    code: "CWE-78",
    name: "OS Command Injection",
    mode: "Runtime reproduction",
    boundary: "Firecracker microVM · loopback HTTP + marker oracle",
    detail:
      "OS Command Injection — runtime reproduction with independent marker confirmation.",
  },
  {
    code: "SRC-FLASK-COOKIE",
    name: "Flask Session Cookie Flags",
    mode: "Deterministic AST & config",
    boundary: "Offline Python AST · read-only mount",
    detail: "Flask session cookie flags (Secure, HttpOnly, SameSite).",
  },
  {
    code: "SRC-EXPRESS-COOKIE",
    name: "Express Cookie Middleware",
    mode: "Deterministic AST & config",
    boundary: "Offline JS/TS AST · read-only mount",
    detail: "Express/TypeScript cookie middleware configuration.",
  },
  {
    code: "CFG-TLS-VERIFY",
    name: "TLS Verification Bypass",
    mode: "Deterministic AST & config",
    boundary: "Offline AST · Python & JS/TS",
    detail: "Disabled TLS/certificate verification.",
  },
  {
    code: "CFG-KEY-MATERIAL",
    name: "Private Key & Env Exposure",
    mode: "Bounded text scan",
    boundary: "Bounded text scan · zero secret body retention",
    detail: "Embedded private keys and exposed .env secrets.",
  },
  {
    code: "DEP-ADVISORY",
    name: "Pinned Dependency Advisories",
    mode: "Advisory matching",
    boundary: "Exact manifest pins · optional per-run OSV lookup",
    detail: "Pinned dependency advisory matching.",
  },
];

export const WORKFLOW_SPECS: Record<WorkflowId, WorkflowSpec> = {
  verify: {
    id: "verify",
    index: "01",
    title: "Verify a reported finding",
    shortLabel: "Verify a finding",
    href: "/workspace/verifications/new",
    ctaLabel: "Verify a finding",
    summary:
      "Supply a free-text security report and the source revision it targets. Cairn runs the application inside a sealed Firecracker microVM, attempts the exploit for real, and confirms the result with an independent control-plane recheck.",
    inputs: [
      "Bug bounty report, scanner alert, or free-text security claim",
      "Source archive (.tar.gz) or pinned GitHub commit SHA",
    ],
    enclavePolicy: [
      "Dedicated Firecracker microVM · egress: off",
      "Loopback-only HTTP probing on 127.0.0.1",
      "Independent control-plane token recheck",
    ],
    outputs: [
      "Verdict: Verified, Not reproduced, or Inconclusive",
      "Exact HTTP request/response trace & fresh marker proof",
      "Source SHA-256 digest, attempt ledger, and remediation recipe",
    ],
    specimenTitle: "Northstar Diagnostics 1.4.2 · CWE-78",
    specimenMeta: "Finding verification · inv-demo-20261024-081129",
    specimenDigest: "df2e99034def",
    specimenVerdict: "Vulnerability verified",
    specimenVerdictTone: "verified",
    specimenSlug: "northstar-vulnerable",
    steps: [
      {
        index: "01",
        label: "Stage & hash source",
        detail: "Verify archive bounds and record immutable revision digest before guest transfer.",
        artifact: "sha256:df2e99034defd017 · 3 files",
        phase: "intake",
      },
      {
        index: "02",
        label: "Seal Firecracker microVM",
        detail: "Boot Celesto guest with outbound networking off; launch subject app on loopback port 5002.",
        artifact: "sbx-cairn7b4b8d03a423 · egress: off",
        phase: "enclave",
      },
      {
        index: "03",
        label: "Execute controlled probe",
        detail: "Send baseline control request then shell-metacharacter payload against discovered route.",
        artifact: "GET /api/v1/diagnostics/resolve?host=; touch ...",
        phase: "enclave",
      },
      {
        index: "04",
        label: "Independent oracle recheck",
        detail: "Control plane sends a fresh cryptographic token outside the agent loop and observes marker.",
        artifact: "token: cairn-independent-79561e283747f199 · observed",
        phase: "oracle",
      },
    ],
  },
  audit: {
    id: "audit",
    index: "02",
    title: "Audit a repository",
    shortLabel: "Audit a repository",
    href: "/workspace/audits/new",
    ctaLabel: "Audit a repository",
    summary:
      "Supply a source archive or pinned GitHub revision. Cairn mounts the snapshot read-only inside an offline, non-root scanner, sweeps multiple vulnerability classes, and reports findings alongside cleared checks and explicit coverage gaps.",
    inputs: [
      "Pinned GitHub repository commit SHA or bounded .tar.gz archive",
      "Optional per-run OSV advisory consent & project baseline for diffing",
    ],
    enclavePolicy: [
      "Read-only mount /scan/input:ro · non-root UID 10001",
      "Zero network egress · cap_drop: ALL",
      "Zero secret body retention in findings or shares",
    ],
    outputs: [
      "Line-cited findings with deterministic AST & config excerpts",
      "Rule-by-rule ledger: Assessed, Cleared, Skipped, and Unassessed",
      "Revision-to-revision comparison & redacted JSON / Markdown / PDF exports",
    ],
    specimenTitle: "Northstar Diagnostics Config 1.4.2",
    specimenMeta: "Repository audit · cairn-static/1.1.0",
    specimenDigest: "5fcb4b4b9afe",
    specimenVerdict: "2 findings · 4/6 checks assessed",
    specimenVerdictTone: "findings",
    specimenSlug: "northstar-config-audit",
    steps: [
      {
        index: "01",
        label: "Frame & digest snapshot",
        detail: "Validate file count and size caps, then compute deterministic sha256-framed-v2 digest.",
        artifact: "sha256-framed-v2:5fcb4b4b9afe · 3 files",
        phase: "intake",
      },
      {
        index: "02",
        label: "Mount read-only scanner",
        detail: "Attach snapshot at /scan/input:ro inside unprivileged UID 10001 container with network none.",
        artifact: "cap_drop=ALL · network_mode=none",
        phase: "enclave",
      },
      {
        index: "03",
        label: "Run multi-class AST & config rules",
        detail: "Evaluate env exposure, Flask/Express cookies, TLS verification, key headers, and exact pins.",
        artifact: "app/config.py:4 · SESSION_COOKIE_SECURE = False",
        phase: "enclave",
      },
      {
        index: "04",
        label: "Publish findings & coverage gaps",
        detail: "Record 2 verified findings, 2 cleared checks, 2 skipped rules, and 3 unassessed runtime scopes.",
        artifact: "2 findings · 4 assessed · 2 skipped · redacted",
        phase: "verdict",
      },
    ],
  },
};

function buildVerificationCase(
  slug: string,
  title: string,
  subtitle: string,
  report: Report,
): EvidenceConsoleCase {
  const recheck = report.evidence.independent_recheck;
  const isVerified = report.verdict === "verified";
  return {
    id: report.investigation_id,
    slug,
    kind: "verification",
    title,
    subtitle,
    verdictText: verdictLabel(report.verdict),
    verdictTone: isVerified ? "verified" : "cleared",
    cweOrRule: "CWE-78 · OS Command Injection",
    digest: shortDigest(report.evidence.source_hash, 16),
    recordedAt: report.generated_at.slice(0, 10),
    summary: report.summary,
    environmentFacts: [
      { label: "Sandbox", value: report.lifecycle.sandbox_name },
      { label: "Network policy", value: "egress: off (loopback 127.0.0.1)" },
      { label: "Source digest", value: shortDigest(report.evidence.source_hash, 16) },
      {
        label: "Wall-clock",
        value: `${report.lifecycle.wall_clock_s.toFixed(1)}s · guest deleted`,
      },
    ],
    evidenceRows: [
      ...report.evidence.attempts.slice(0, 3).map((attempt, idx) => ({
        label: `Attempt 0${idx + 1} · HTTP ${attempt.status ?? "err"} (${attempt.elapsed_ms.toFixed(1)}ms)`,
        location: `GET ${attempt.path}?${attempt.param_name}=${attempt.param_value}`,
        status: attempt.marker_detected ? "Marker observed" : "No marker",
        tone: (attempt.marker_detected ? "alert" : "safe") as "alert" | "safe",
        detail: attempt.body,
      })),
      ...(recheck
        ? [
            {
              label: "Control-plane independent recheck",
              location: `Token ${recheck.fresh_token ?? "generated"} · HTTP ${recheck.status ?? 200}`,
              status: recheck.marker_detected ? "Confirmed independently" : "Not confirmed",
              tone: (recheck.marker_detected ? "alert" : "neutral") as "alert" | "neutral",
              detail:
                "Constructed independently by the trusted control plane outside the agent loop.",
            },
          ]
        : [
            {
              label: "Control-plane independent recheck",
              location: "Not triggered — zero agent attempts observed a marker",
              status: "Cleared under tested path",
              tone: "safe" as const,
              detail:
                "All bounded payload attempts returned HTTP 200 without shell execution or marker creation.",
            },
          ]),
    ],
    coverageNotes: [
      { label: "Target route", value: report.evidence.request.path },
      { label: "Target parameter", value: report.evidence.request.param_name },
      { label: "Attempts recorded", value: String(report.evidence.attempts.length) },
      {
        label: "Guest teardown",
        value: report.lifecycle.sandbox_deleted ? "Deleted after run" : "Pending",
      },
    ],
    unassessed: report.explanation?.why ?? [],
    nextAction:
      report.explanation?.next_action ??
      "Inspect the full evidence bundle before opening or closing a ticket.",
  };
}

function buildAuditCase(
  slug: string,
  title: string,
  subtitle: string,
  audit: ApplicationAudit,
): EvidenceConsoleCase {
  const counts = summarizeAuditChecks(audit.checks);
  const hasFindings = audit.findings.length > 0;
  const evidenceById = new Map(audit.evidence_catalog.map((item) => [item.id, item]));

  return {
    id: audit.source.project_key,
    slug,
    kind: "audit",
    title,
    subtitle,
    verdictText: hasFindings
      ? `${audit.findings.length} findings observed`
      : "No findings in assessed checks",
    verdictTone: hasFindings ? "findings" : "cleared",
    cweOrRule: `${counts.assessed}/${counts.total} deterministic rules assessed`,
    digest: shortDigest(audit.source.content_digest, 16),
    recordedAt: audit.analyzer.build,
    summary: audit.coverage.headline,
    environmentFacts: [
      { label: "Scanner build", value: audit.analyzer.build },
      { label: "Mount policy", value: "/scan/input:ro · UID 10001 · offline" },
      { label: "Content digest", value: shortDigest(audit.source.content_digest, 16) },
      {
        label: "Files indexed",
        value: `${audit.inventory.included_file_count} files (${audit.inventory.languages.join(", ")})`,
      },
    ],
    evidenceRows: hasFindings
      ? audit.findings.map((finding) => {
          const ev = evidenceById.get(finding.evidence_ids[0]);
          const lineRef = finding.line_start ? `:${finding.line_start}` : "";
          return {
            label: `${finding.rule_id} · ${finding.severity} severity`,
            location: `${finding.path}${lineRef}`,
            status: finding.title,
            tone: finding.severity === "high" || finding.severity === "medium" ? "alert" : "neutral",
            detail: finding.observation,
            code: ev?.excerpt ?? undefined,
          };
        })
      : audit.evidence_catalog.map((ev) => ({
          label: `${ev.rule_id} · Verified safe literal`,
          location: `${ev.path}${ev.line_start ? `:${ev.line_start}` : ""}`,
          status: `${ev.setting ?? ev.type} = ${String(ev.observed_value)}`,
          tone: "safe",
          detail: ev.observation,
          code: ev.excerpt ?? undefined,
        })),
    coverageNotes: audit.checks.map((check) => ({
      label: check.rule_id,
      value: `${check.status} (${check.files_examined} file${check.files_examined === 1 ? "" : "s"})`,
    })),
    unassessed: audit.coverage.unassessed_categories,
    nextAction: hasFindings
      ? audit.findings[0].remediation
      : "Review skipped rules and unassessed runtime scopes before release sign-off.",
  };
}

export function getEvidenceConsoleCases(): EvidenceConsoleCase[] {
  const vuln = published.find((item) => item.slug === "northstar-vulnerable");
  const patched = published.find((item) => item.slug === "northstar-patched");
  const audit = publishedAudits.find((item) => item.slug === "northstar-config-audit");
  const retest = publishedAudits.find((item) => item.slug === "northstar-config-retest");

  const cases: EvidenceConsoleCase[] = [];
  if (vuln) {
    cases.push(
      buildVerificationCase(
        vuln.slug,
        "Northstar Diagnostics 1.4.2",
        "Finding verification · Vulnerable revision",
        vuln.report,
      ),
    );
  }
  if (patched) {
    cases.push(
      buildVerificationCase(
        patched.slug,
        "Northstar Diagnostics 1.4.3",
        "Finding verification · Patched revision",
        patched.report,
      ),
    );
  }
  if (audit) {
    cases.push(
      buildAuditCase(
        audit.slug,
        "Northstar Config 1.4.2",
        "Repository audit · Initial snapshot",
        audit.audit,
      ),
    );
  }
  if (retest) {
    cases.push(
      buildAuditCase(
        retest.slug,
        "Northstar Config Retest",
        "Repository audit · Remediated snapshot",
        retest.audit,
      ),
    );
  }
  return cases;
}
