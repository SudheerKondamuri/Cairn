import test from "node:test";
import assert from "node:assert/strict";
import { buildJobProgressModel } from "../src/lib/job-progress.ts";
import { summarizeAuditPresentation } from "../src/lib/audit-coverage.ts";

test("application_audit progress uses 4 static scanner stages and honest copy", () => {
  const queued = buildJobProgressModel({
    job_kind: "application_audit",
    status: "queued",
    events: [],
  });
  assert.equal(queued.stages.length, 4);
  assert.equal(queued.currentStep, 1);
  assert.equal(queued.logTitle, "Audit worker log");
  assert.doesNotMatch(queued.waitingMessage, /Celesto|Firecracker|microVM/i);

  const analyzing = buildJobProgressModel({
    job_kind: "application_audit",
    status: "running",
    stage_name: "analyzing",
    events: [
      {
        message: "Validating uploaded archive boundary.",
        stage: "validating",
        created_at: "2026-11-29T00:00:00Z",
      },
      {
        message: "Analyzing snapshot in isolated read-only scanner.",
        stage: "analyzing",
        created_at: "2026-11-29T00:00:02Z",
      },
    ],
  });
  assert.equal(analyzing.currentStep, 3);
  assert.equal(analyzing.stages[2].name, "Analyzing");

  const publishing = buildJobProgressModel({
    job_kind: "application_audit",
    status: "running",
    stage_name: "publishing",
    events: [],
  });
  assert.equal(publishing.currentStep, 4);
});

test("legacy verification preserves 5-stage Firecracker microVM pipeline", () => {
  const running = buildJobProgressModel({
    job_kind: "legacy_verification",
    status: "running",
    events: [
      {
        message: "Starting supplied application on loopback",
        created_at: "2026-11-29T00:00:05Z",
      },
    ],
  });
  assert.equal(running.stages.length, 5);
  assert.equal(running.currentStep, 3);
  assert.equal(running.stages[0].desc, "Firecracker KVM");
});

test("audit coverage never presents partial or failed zero-finding runs as clean", () => {
  const partialRun = summarizeAuditPresentation({
    findingsCount: 0,
    checks: [
      { rule_id: "CFG-ENV-FILE", status: "assessed", reason: "ok" },
      { rule_id: "SRC-FLASK-COOKIE", status: "partial", reason: "syntax error" },
    ],
    coverage: {
      headline: "No findings in the assessed checks",
      outcome: "no_findings_in_assessed_checks",
      parser_failures: [
        { path: "app/broken.py", parser: "python-ast", reason: "SyntaxError" },
      ],
    },
  });
  assert.equal(partialRun.hasIncompleteCoverage, true);
  assert.equal(partialRun.badgeTone, "warn");
  assert.match(partialRun.headline, /incomplete coverage/i);
  assert.ok(partialRun.incompleteNotice);
  assert.doesNotMatch(partialRun.emptyFindingsExplanation, /completed cleanly/i);

  const failedRun = summarizeAuditPresentation({
    findingsCount: 0,
    checks: [
      { rule_id: "SRC-EXPRESS-COOKIE", status: "failed", reason: "tree_sitter unavailable" },
    ],
    coverage: {
      headline: "Audit checks failed to complete",
      outcome: "checks_failed",
    },
  });
  assert.equal(failedRun.badgeTone, "alert");
  assert.equal(failedRun.failedCount, 1);
  assert.match(failedRun.emptyFindingsExplanation, /failed before completion/i);
});

test("audit coverage cleanly reports fully assessed zero-finding run", () => {
  const cleanRun = summarizeAuditPresentation({
    findingsCount: 0,
    checks: [
      { rule_id: "CFG-ENV-FILE", status: "assessed", reason: "ok" },
      { rule_id: "SRC-FLASK-COOKIE", status: "assessed", reason: "ok" },
      { rule_id: "DEP-ADVISORY", status: "skipped", reason: "no pins" },
    ],
    coverage: {
      headline: "No findings in the assessed checks",
      outcome: "no_findings_in_assessed_checks",
    },
  });
  assert.equal(cleanRun.hasIncompleteCoverage, false);
  assert.equal(cleanRun.badgeTone, "verified");
  assert.equal(cleanRun.assessedCount, 2);
  assert.equal(cleanRun.skippedCount, 1);
  assert.equal(cleanRun.incompleteNotice, null);
});
