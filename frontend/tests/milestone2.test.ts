import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProjectCompareHref,
  formatProjectSourceKind,
  isProjectComparableKey,
  summarizeProjectDelta,
  validateProjectInput,
  type ProjectAuditSummary,
} from "../src/lib/projects";

test("validateProjectInput rejects empty or oversized fields and accepts valid projects", () => {
  assert.equal(validateProjectInput({ name: " " }).valid, false);
  assert.equal(validateProjectInput({ name: "a" }).valid, false);
  assert.equal(validateProjectInput({ name: "x".repeat(121) }).valid, false);
  assert.equal(
    validateProjectInput({ name: "billing-api", description: "d".repeat(501) })
      .valid,
    false,
  );
  assert.equal(
    validateProjectInput({
      name: "billing-api",
      repositoryFullName: "not-a-repo",
    }).valid,
    false,
  );

  const ok = validateProjectInput({
    name: "  billing-api  ",
    description: "  Payments service  ",
    defaultRef: " main ",
    repositoryFullName: "acme/billing-api",
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.name, "billing-api");
    assert.equal(ok.description, "Payments service");
    assert.equal(ok.defaultRef, "main");
    assert.equal(ok.repositoryFullName, "acme/billing-api");
  }
});

test("isProjectComparableKey blocks legacy arc:default and unscoped archive keys", () => {
  assert.equal(isProjectComparableKey(""), false);
  assert.equal(isProjectComparableKey(null), false);
  assert.equal(isProjectComparableKey("arc:default"), false);
  assert.equal(isProjectComparableKey("arc_unscoped:0123456789abcdef"), false);
  assert.equal(isProjectComparableKey("arc:billing-api"), true);
  assert.equal(isProjectComparableKey("gh:12345"), true);
});

test("formatProjectSourceKind and buildProjectCompareHref produce canonical labels and URLs", () => {
  assert.equal(formatProjectSourceKind("github_repository"), "GitHub repository");
  assert.equal(formatProjectSourceKind("mixed"), "Mixed archive & repository");
  assert.equal(formatProjectSourceKind("archive"), "Source archive");

  assert.equal(
    buildProjectCompareHref("inv-cand-2", "inv-base-1"),
    "/workspace/audits/inv-cand-2?tab=compare&baseline=inv-base-1",
  );
});

test("summarizeProjectDelta computes finding delta across completed audits only", () => {
  const audits: ProjectAuditSummary[] = [
    {
      investigation_id: "inv-3",
      status: "running",
      outcome: null,
      display_name: "billing-api",
      resolved_sha: null,
      source_digest: null,
      findings_count: 0,
      created_at: "2026-11-29T05:00:00Z",
      updated_at: "2026-11-29T05:00:00Z",
    },
    {
      investigation_id: "inv-2",
      status: "completed",
      outcome: "no_findings_in_assessed_checks",
      display_name: "billing-api",
      resolved_sha: "abc1234",
      source_digest: "sha256:2",
      findings_count: 1,
      created_at: "2026-11-29T04:00:00Z",
      updated_at: "2026-11-29T04:00:00Z",
    },
    {
      investigation_id: "inv-1",
      status: "completed",
      outcome: "findings_present",
      display_name: "billing-api",
      resolved_sha: "def5678",
      source_digest: "sha256:1",
      findings_count: 3,
      created_at: "2026-11-29T03:00:00Z",
      updated_at: "2026-11-29T03:00:00Z",
    },
  ];

  const summary = summarizeProjectDelta(audits);
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.latestCompleted?.investigation_id, "inv-2");
  assert.equal(summary.previousCompleted?.investigation_id, "inv-1");
  assert.equal(summary.findingDelta, -2);
});
