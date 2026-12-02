import type { Account } from "./auth";
import type { WorkspaceProject } from "./projects";
import { verdictLabel } from "./reports";

export type HistoryRow = {
  repository: string | null;
  commit: string | null;
  investigation_id: string;
  status: string;
  verdict: string | null;
  created_at: string;
  updated_at: string;
  runtime: string;
  subject_type: string;
  title: string;
};

export type SemanticTone = "neutral" | "positive" | "warning" | "danger" | "active";

export type BreadcrumbItem = {
  href: string | null;
  label: string;
  mono?: boolean;
};

export type OverviewMetrics = {
  activeProjects: number;
  recentReviews: number;
  needsAttention: number;
  allowanceValue: string;
  allowanceSublabel: string;
};

const ATTENTION_OUTCOMES = new Set([
  "verified",
  "findings_present",
  "contradicted",
  "no_findings_with_incomplete_coverage",
  "checks_failed",
]);

export function classifyWorkflow(row: Pick<HistoryRow, "runtime" | "subject_type">): {
  kind: "audit" | "verification" | "revision";
  label: string;
  shortLabel: string;
} {
  if (row.runtime === "audit" || row.subject_type === "application_audit") {
    return { kind: "audit", label: "Application audit", shortLabel: "Static audit" };
  }
  if (row.runtime === "revision_review") {
    return { kind: "revision", label: "Revision review", shortLabel: "Revision" };
  }
  return { kind: "verification", label: "Claim verification", shortLabel: "Verification" };
}

export function reviewDetailHref(row: Pick<HistoryRow, "investigation_id" | "runtime" | "subject_type">): string {
  const wf = classifyWorkflow(row);
  if (wf.kind === "audit") {
    return `/workspace/audits/${encodeURIComponent(row.investigation_id)}`;
  }
  return `/workspace/verifications/${encodeURIComponent(row.investigation_id)}`;
}

export function classifyExecutionStatus(status: string): {
  label: string;
  tone: SemanticTone;
  isLive: boolean;
} {
  const normalized = (status || "").trim().toLowerCase();
  switch (normalized) {
    case "completed":
      return { label: "Completed", tone: "positive", isLive: false };
    case "running":
      return { label: "Running", tone: "active", isLive: true };
    case "queued":
      return { label: "Queued", tone: "warning", isLive: true };
    case "failed":
      return { label: "Failed", tone: "danger", isLive: false };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral", isLive: false };
    default:
      return { label: normalized || "Unknown", tone: "neutral", isLive: false };
  }
}

export function classifyOutcome(
  verdict: string | null | undefined,
  executionStatus?: string,
): {
  label: string;
  tone: SemanticTone;
} {
  const normalized = (verdict || "").trim().toLowerCase();
  if (!normalized) {
    const exec = (executionStatus || "").trim().toLowerCase();
    if (exec === "running" || exec === "queued") {
      return { label: "Pending", tone: "neutral" };
    }
    if (exec === "failed") {
      return { label: "No report", tone: "danger" };
    }
    return { label: "—", tone: "neutral" };
  }

  const label = verdictLabel(normalized);
  if (
    normalized === "verified" ||
    normalized === "contradicted" ||
    normalized === "checks_failed"
  ) {
    return { label, tone: "danger" };
  }
  if (
    normalized === "findings_present" ||
    normalized === "inconclusive" ||
    normalized === "insufficient_evidence" ||
    normalized === "no_findings_with_incomplete_coverage"
  ) {
    return { label, tone: "warning" };
  }
  if (
    normalized === "not_reproduced" ||
    normalized === "supported" ||
    normalized === "no_findings_in_assessed_checks" ||
    normalized === "audit_completed"
  ) {
    return { label, tone: "positive" };
  }
  return { label, tone: "neutral" };
}

export function rowNeedsAttention(row: Pick<HistoryRow, "status" | "verdict">): boolean {
  const status = (row.status || "").trim().toLowerCase();
  const verdict = (row.verdict || "").trim().toLowerCase();
  return status === "failed" || ATTENTION_OUTCOMES.has(verdict);
}

export function formatRevisionRef(
  commit: string | null | undefined,
  repository: string | null | undefined,
): string {
  const cleanCommit = (commit || "").trim();
  if (cleanCommit) {
    return cleanCommit.slice(0, 7);
  }
  return repository ? "HEAD" : "Archive";
}

export function formatCompactTimestamp(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date);
}

export function formatAllowanceCompact(
  account: Account | null,
  local: boolean,
): { value: string; sublabel: string; ratio: number | null } {
  if (!account) {
    return { value: "—", sublabel: "Account status", ratio: null };
  }
  if (local || account.local || account.allowance?.unlimited) {
    return { value: "Unlimited", sublabel: "Local mode", ratio: null };
  }
  const { remaining, limit, paused } = account.allowance || {};
  if (typeof remaining === "number" && typeof limit === "number" && limit > 0) {
    const ratio = Math.min(1, Math.max(0, remaining / limit));
    return {
      value: `${remaining} / ${limit}`,
      sublabel: paused ? "Submissions paused" : "Runs remaining",
      ratio,
    };
  }
  return { value: "Active", sublabel: "Workspace ready", ratio: null };
}

export function computeOverviewMetrics(params: {
  items: HistoryRow[];
  projects: WorkspaceProject[];
  account: Account | null;
  local: boolean;
}): OverviewMetrics {
  const activeProjects = params.projects.filter((p) => !p.archived_at).length;
  const recentReviews = params.items.length;
  const needsAttention = params.items.filter(rowNeedsAttention).length;
  const allowance = formatAllowanceCompact(params.account, params.local);

  return {
    activeProjects,
    recentReviews,
    needsAttention,
    allowanceValue: allowance.value,
    allowanceSublabel: allowance.sublabel,
  };
}

export function isEmptyWorkspaceState(params: {
  itemsCount: number;
  projectsCount: number;
  hasActiveFilter: boolean;
  loading: boolean;
  error: string;
}): boolean {
  return (
    !params.loading &&
    !params.error &&
    !params.hasActiveFilter &&
    params.itemsCount === 0 &&
    params.projectsCount === 0
  );
}

export function buildWorkbenchBreadcrumbs(
  path: string,
  isOperator: boolean,
): BreadcrumbItem[] {
  if (path === "/workspace" || path === "/design-preview/workbench") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Overview" },
    ];
  }
  if (path === "/workspace/activity") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Activity" },
    ];
  }
  if (path === "/workspace/projects") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Projects" },
    ];
  }
  if (path.startsWith("/workspace/projects/")) {
    const id = path.replace("/workspace/projects/", "");
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/projects", label: "Projects" },
      { href: null, label: id, mono: true },
    ];
  }
  if (path === "/workspace/settings") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Settings" },
    ];
  }
  if (path === "/workspace/audits") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Audits" },
    ];
  }
  if (path === "/workspace/audits/new") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/audits", label: "Audits" },
      { href: null, label: "New repository audit" },
    ];
  }
  if (path.startsWith("/workspace/audits/")) {
    const id = path.replace("/workspace/audits/", "");
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/audits", label: "Audits" },
      { href: null, label: id, mono: true },
    ];
  }
  if (path === "/workspace/verifications") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Verifications" },
    ];
  }
  if (path === "/workspace/verifications/new") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/verifications", label: "Verifications" },
      { href: null, label: "Verify a finding" },
    ];
  }
  if (path.startsWith("/workspace/verifications/")) {
    const id = path.replace("/workspace/verifications/", "");
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/verifications", label: "Verifications" },
      { href: null, label: id, mono: true },
    ];
  }
  if (path === "/workspace/admin") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Administration" },
    ];
  }
  if (path.startsWith("/examples/")) {
    const slug = path.replace("/examples/", "");
    return [
      { href: "/examples", label: "Examples" },
      { href: null, label: slug, mono: true },
    ];
  }
  if (path === "/examples") return [{ href: null, label: "Recorded examples" }];
  if (path === "/guide") return [{ href: null, label: "Using Cairn" }];
  if (path === "/privacy") return [{ href: null, label: "Privacy & data handling" }];
  if (path.startsWith("/shared/")) return [{ href: null, label: "Shared report" }];
  return isOperator ? [{ href: "/workspace", label: "Workspace" }] : [];
}
