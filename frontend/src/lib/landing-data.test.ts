import test from "node:test";
import assert from "node:assert/strict";
import {
  BENCHMARK_METRICS,
  COVERAGE_CLASSES,
  ISOLATION_GUARANTEES,
  WORKFLOW_SPECS,
  getEvidenceConsoleCases,
  getNextStageIndex,
  shortDigest,
  summarizeAuditChecks,
} from "./landing-data";

test("shortDigest truncates valid digests and handles empty values", () => {
  assert.equal(shortDigest("df2e99034defd017c6546deb1ddb", 12), "df2e99034def");
  assert.equal(shortDigest(null), "Not recorded");
  assert.equal(shortDigest(undefined), "Not recorded");
});

test("summarizeAuditChecks counts assessed, skipped, and failed checks accurately", () => {
  const summary = summarizeAuditChecks([
    { rule_id: "CFG-ENV-FILE", rule_version: "1.0", status: "assessed", reason: "", files_examined: 3, files_skipped: 0 },
    { rule_id: "SRC-FLASK-COOKIE", rule_version: "1.0", status: "partial", reason: "", files_examined: 1, files_skipped: 1 },
    { rule_id: "SRC-EXPRESS-COOKIE", rule_version: "1.0", status: "skipped", reason: "", files_examined: 0, files_skipped: 0 },
    { rule_id: "DEP-ADVISORY", rule_version: "1.0", status: "failed", reason: "", files_examined: 0, files_skipped: 0 },
  ]);
  assert.deepEqual(summary, { assessed: 2, skipped: 1, failed: 1, total: 4 });
});

test("getNextStageIndex wraps safely across stage bounds", () => {
  assert.equal(getNextStageIndex(0, 4), 1);
  assert.equal(getNextStageIndex(3, 4), 0);
  assert.equal(getNextStageIndex(0, 0), 0);
});

test("getEvidenceConsoleCases loads all 4 real recorded Northstar cases", () => {
  const cases = getEvidenceConsoleCases();
  assert.equal(cases.length, 4);
  const vuln = cases.find((item) => item.slug === "northstar-vulnerable");
  assert.ok(vuln);
  assert.equal(vuln.verdictTone, "verified");
  assert.ok(vuln.evidenceRows.some((row) => row.label.includes("independent recheck")));

  const retest = cases.find((item) => item.slug === "northstar-config-retest");
  assert.ok(retest);
  assert.equal(retest.verdictTone, "cleared");
});

test("dual workflows and coverage classes are complete and balanced", () => {
  assert.equal(WORKFLOW_SPECS.verify.steps.length, 4);
  assert.equal(WORKFLOW_SPECS.audit.steps.length, 4);
  assert.equal(BENCHMARK_METRICS.length, 3);
  assert.equal(ISOLATION_GUARANTEES.length, 4);
  assert.ok(COVERAGE_CLASSES.length >= 6);
});
