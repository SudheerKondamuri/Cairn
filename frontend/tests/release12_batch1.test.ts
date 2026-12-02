import test from "node:test";
import assert from "node:assert/strict";
import {
  buildWorkbenchBreadcrumbs,
  classifyExecutionStatus,
  classifyOutcome,
  classifyWorkflow,
  computeOverviewMetrics,
  formatAllowanceCompact,
  formatRevisionRef,
  isEmptyWorkspaceState,
  reviewDetailHref,
  rowNeedsAttention,
  type HistoryRow,
} from "../src/lib/workbench-overview.ts";
import type { Account } from "../src/lib/auth.ts";
import type { WorkspaceProject } from "../src/lib/projects.ts";

const SAMPLE_ACCOUNT: Account = {
  account_id: "acct-demo",
  admin: false,
  display_name: "Elena Rostova",
  email: "elena@northstar.dev",
  identities: ["email:elena@northstar.dev"],
  allowance: {
    limit: 20,
    used: 6,
    remaining: 14,
    trial_remaining: 14,
    paused: false,
    request_pending: false,
  },
};

const SAMPLE_ROWS: HistoryRow[] = [
  {
    investigation_id: "inv-aud-01",
    title: "Northstar Edge Gateway",
    repository: "northstar/edge-gateway",
    commit: "9f8c2a1b4d7e8f0123456789abcdef0123456789",
    status: "completed",
    verdict: "findings_present",
    created_at: "2026-11-30T14:22:00Z",
    updated_at: "2026-11-30T14:23:00Z",
    runtime: "audit",
    subject_type: "application_audit",
  },
  {
    investigation_id: "inv-ver-02",
    title: "Diagnostics host shell interpolation",
    repository: "northstar/diagnostics",
    commit: "3a1d7c9e2f5b6a8c0d1e2f3a4b5c6d7e8f9a0b1c",
    status: "completed",
    verdict: "verified",
    created_at: "2026-11-29T18:10:00Z",
    updated_at: "2026-11-29T18:12:00Z",
    runtime: "python",
    subject_type: "http_app",
  },
  {
    investigation_id: "inv-aud-03",
    title: "Billing webhook worker",
    repository: null,
    commit: null,
    status: "running",
    verdict: null,
    created_at: "2026-12-01T02:05:00Z",
    updated_at: "2026-12-01T02:05:00Z",
    runtime: "audit",
    subject_type: "application_audit",
  },
];

const SAMPLE_PROJECTS: WorkspaceProject[] = [
  {
    project_id: "prj-01",
    organization_id: null,
    slug: "edge-gateway",
    project_key: "gh:northstar/edge-gateway",
    name: "Northstar Edge Gateway",
    description: "Ingress proxy and session termination service",
    source_kind: "github_repository",
    repository_id: 101,
    repository_full_name: "northstar/edge-gateway",
    default_ref: "main",
    settings: {},
    archived_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-30T14:23:00Z",
    audit_count: 4,
  },
  {
    project_id: "prj-02",
    organization_id: null,
    slug: "archived-svc",
    project_key: "arc:legacy",
    name: "Archived service",
    description: "",
    source_kind: "archive",
    repository_id: null,
    repository_full_name: null,
    default_ref: null,
    settings: {},
    archived_at: "2026-11-15T00:00:00Z",
    created_at: "2026-10-01T00:00:00Z",
    updated_at: "2026-11-15T00:00:00Z",
    audit_count: 1,
  },
];

test("execution status and evidence outcome remain strictly separated", () => {
  const execRunning = classifyExecutionStatus("running");
  assert.equal(execRunning.label, "Running");
  assert.equal(execRunning.isLive, true);
  assert.equal(execRunning.tone, "active");

  const pendingOutcome = classifyOutcome(null, "running");
  assert.equal(pendingOutcome.label, "Pending");
  assert.equal(pendingOutcome.tone, "neutral");

  const completedExec = classifyExecutionStatus("completed");
  assert.equal(completedExec.tone, "positive");
  assert.equal(completedExec.isLive, false);

  const verifiedOutcome = classifyOutcome("verified", "completed");
  assert.equal(verifiedOutcome.label, "Vulnerability verified");
  assert.equal(verifiedOutcome.tone, "danger");

  const cleanOutcome = classifyOutcome("no_findings_in_assessed_checks", "completed");
  assert.equal(cleanOutcome.label, "No findings in assessed checks");
  assert.equal(cleanOutcome.tone, "positive");
});

test("computeOverviewMetrics aggregates strictly from real persisted items without fabrication", () => {
  const metrics = computeOverviewMetrics({
    items: SAMPLE_ROWS,
    projects: SAMPLE_PROJECTS,
    account: SAMPLE_ACCOUNT,
    local: false,
  });
  assert.equal(metrics.activeProjects, 1);
  assert.equal(metrics.recentReviews, 3);
  assert.equal(metrics.needsAttention, 2);
  assert.equal(metrics.allowanceValue, "14 / 20");
  assert.equal(metrics.allowanceSublabel, "Runs remaining");
});

test("rowNeedsAttention flags findings, verified vulnerabilities, and failed executions only", () => {
  assert.equal(rowNeedsAttention({ status: "completed", verdict: "findings_present" }), true);
  assert.equal(rowNeedsAttention({ status: "completed", verdict: "verified" }), true);
  assert.equal(rowNeedsAttention({ status: "failed", verdict: null }), true);
  assert.equal(
    rowNeedsAttention({ status: "completed", verdict: "no_findings_in_assessed_checks" }),
    false,
  );
  assert.equal(rowNeedsAttention({ status: "running", verdict: null }), false);
});

test("empty workspace detection only activates when zero reviews, zero projects, and no active filters", () => {
  assert.equal(
    isEmptyWorkspaceState({
      itemsCount: 0,
      projectsCount: 0,
      hasActiveFilter: false,
      loading: false,
      error: "",
    }),
    true,
  );
  assert.equal(
    isEmptyWorkspaceState({
      itemsCount: 0,
      projectsCount: 0,
      hasActiveFilter: true,
      loading: false,
      error: "",
    }),
    false,
  );
  assert.equal(
    isEmptyWorkspaceState({
      itemsCount: 0,
      projectsCount: 1,
      hasActiveFilter: false,
      loading: false,
      error: "",
    }),
    false,
  );
});

test("workflow classification, revision formatting, breadcrumbs, and local allowance formatting", () => {
  assert.equal(classifyWorkflow(SAMPLE_ROWS[0]).shortLabel, "Static audit");
  assert.equal(reviewDetailHref(SAMPLE_ROWS[0]), "/workspace/audits/inv-aud-01");
  assert.equal(reviewDetailHref(SAMPLE_ROWS[1]), "/workspace/verifications/inv-ver-02");

  assert.equal(formatRevisionRef(SAMPLE_ROWS[0].commit, SAMPLE_ROWS[0].repository), "9f8c2a1");
  assert.equal(formatRevisionRef(null, null), "Archive");

  const localAllowance = formatAllowanceCompact(SAMPLE_ACCOUNT, true);
  assert.equal(localAllowance.value, "Unlimited");
  assert.equal(localAllowance.ratio, null);

  const crumbs = buildWorkbenchBreadcrumbs("/workspace/projects/prj-01", true);
  assert.equal(crumbs.length, 3);
  assert.equal(crumbs[2].mono, true);
  assert.equal(crumbs[2].label, "prj-01");
});
