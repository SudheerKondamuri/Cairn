export type ProjectSourceKind = "archive" | "github_repository" | "mixed";

export type ProjectAuditSummary = {
  investigation_id: string;
  status: string;
  job_kind?: string;
  workflow?: string;
  outcome: string | null;
  headline?: string;
  display_name: string;
  resolved_sha: string | null;
  submitted_ref?: string | null;
  source_digest: string | null;
  findings_count: number;
  created_at: string;
  updated_at: string;
};

export type WorkspaceProject = {
  project_id: string;
  owner_account_id?: string;
  organization_id: string | null;
  slug: string;
  project_key: string;
  name: string;
  description: string;
  source_kind: ProjectSourceKind | string;
  repository_id: number | null;
  repository_full_name: string | null;
  default_ref: string | null;
  settings: Record<string, unknown>;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  audit_count?: number;
  last_audit_at?: string | null;
  latest_audit_id?: string | null;
  latest_audit_status?: string | null;
  latest_audit_outcome?: string | null;
  latest_findings_count?: number | null;
};

export type ProjectDetail = WorkspaceProject & {
  audits: ProjectAuditSummary[];
};

export type ProjectValidationResult =
  | {
      valid: true;
      name: string;
      description: string;
      defaultRef: string;
      repositoryFullName: string;
    }
  | { valid: false; error: string };

export function validateProjectInput(input: {
  name: string;
  description?: string;
  defaultRef?: string;
  repositoryFullName?: string;
}): ProjectValidationResult {
  const name = (input.name || "").trim();
  const description = (input.description || "").trim();
  const defaultRef = (input.defaultRef || "").trim();
  const repositoryFullName = (input.repositoryFullName || "").trim();

  if (name.length < 2) {
    return {
      valid: false,
      error: "Project name must be at least 2 characters.",
    };
  }
  if (name.length > 120) {
    return {
      valid: false,
      error: "Project name must be 120 characters or fewer.",
    };
  }
  if (description.length > 500) {
    return {
      valid: false,
      error: "Description must be 500 characters or fewer.",
    };
  }
  if (defaultRef.length > 200) {
    return {
      valid: false,
      error: "Default branch or ref must be 200 characters or fewer.",
    };
  }
  if (
    repositoryFullName &&
    (!/^[\w.-]+\/[\w.-]+$/.test(repositoryFullName) ||
      repositoryFullName.length > 200)
  ) {
    return {
      valid: false,
      error: "GitHub repository must be in owner/name format.",
    };
  }
  return { valid: true, name, description, defaultRef, repositoryFullName };
}

export function formatProjectSourceKind(kind: string): string {
  if (kind === "github_repository") return "GitHub repository";
  if (kind === "mixed") return "Mixed archive & repository";
  return "Source archive";
}

export function isProjectComparableKey(
  projectKey: string | null | undefined,
): boolean {
  const key = (projectKey || "").trim();
  if (!key || key === "arc:default" || key.startsWith("arc_unscoped:")) {
    return false;
  }
  return true;
}

export function buildProjectCompareHref(
  candidateAuditId: string,
  baselineAuditId: string,
): string {
  return `/workspace/audits/${encodeURIComponent(candidateAuditId)}?tab=compare&baseline=${encodeURIComponent(baselineAuditId)}`;
}

export function summarizeProjectDelta(audits: ProjectAuditSummary[]): {
  completedCount: number;
  latestCompleted: ProjectAuditSummary | null;
  previousCompleted: ProjectAuditSummary | null;
  findingDelta: number | null;
} {
  const completed = audits.filter((a) => a.status === "completed");
  const latestCompleted = completed[0] || null;
  const previousCompleted = completed[1] || null;
  const findingDelta =
    latestCompleted && previousCompleted
      ? latestCompleted.findings_count - previousCompleted.findings_count
      : null;

  return {
    completedCount: completed.length,
    latestCompleted,
    previousCompleted,
    findingDelta,
  };
}
