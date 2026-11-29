import type { AuditCheck } from "./reports";

export type AuditCoverageInput = {
  checks: Pick<AuditCheck, "rule_id" | "status" | "reason">[];
  findingsCount: number;
  coverage: {
    headline: string;
    outcome: string;
    parser_failures?: { path: string; parser: string; reason: string }[];
  };
};

export type AuditCoveragePresentation = {
  assessedCount: number;
  partialCount: number;
  failedCount: number;
  skippedCount: number;
  incompleteCount: number;
  parserFailureCount: number;
  hasIncompleteCoverage: boolean;
  badgeTone: "alert" | "warn" | "verified" | "neutral";
  badgeLabel: string;
  headline: string;
  emptyFindingsExplanation: string;
  incompleteNotice: string | null;
};

export function summarizeAuditPresentation(
  input: AuditCoverageInput,
): AuditCoveragePresentation {
  const assessedCount = input.checks.filter((c) => c.status === "assessed").length;
  const partialCount = input.checks.filter((c) => c.status === "partial").length;
  const failedCount = input.checks.filter((c) => c.status === "failed").length;
  const skippedCount = input.checks.filter((c) => c.status === "skipped").length;
  const incompleteCount = partialCount + failedCount;
  const parserFailureCount = input.coverage.parser_failures?.length ?? 0;
  const hasIncompleteCoverage = incompleteCount > 0 || parserFailureCount > 0;

  let badgeTone: AuditCoveragePresentation["badgeTone"] = "verified";
  let badgeLabel = "Assessed · no findings";
  let headline = input.coverage.headline;

  if (input.findingsCount > 0) {
    badgeTone = "alert";
    badgeLabel = hasIncompleteCoverage
      ? "Findings observed · incomplete coverage"
      : "Findings observed";
  } else if (
    input.coverage.outcome === "checks_failed" ||
    (failedCount > 0 && assessedCount === 0 && partialCount === 0)
  ) {
    badgeTone = "alert";
    badgeLabel = "Checks failed";
    headline = "Audit checks failed to complete";
  } else if (
    input.coverage.outcome === "no_findings_with_incomplete_coverage" ||
    hasIncompleteCoverage
  ) {
    badgeTone = "warn";
    badgeLabel = "Incomplete coverage";
    if (headline === "No findings in the assessed checks") {
      headline = "No findings in completed checks (incomplete coverage)";
    }
  } else if (
    input.coverage.outcome === "no_supported_checks_applied" ||
    assessedCount === 0
  ) {
    badgeTone = "neutral";
    badgeLabel = "No checks applied";
  }

  let emptyFindingsExplanation: string;
  if (badgeTone === "alert" && input.findingsCount === 0) {
    emptyFindingsExplanation =
      "One or more applicable static checks failed before completion, so this run does not establish a clean result. Open Coverage & gaps to inspect the failed checks and retry once the scanner environment is ready.";
  } else if (badgeTone === "warn") {
    emptyFindingsExplanation =
      "No findings were reported in the files that finished scanning, but coverage was incomplete because one or more checks were partial, failed, or hit parser errors. Review Coverage & gaps before treating this revision as clear.";
  } else if (badgeTone === "neutral") {
    emptyFindingsExplanation =
      "None of the enabled checks matched supported files in this snapshot. Open Coverage & gaps to verify which languages, manifests, and rules were examined.";
  } else {
    emptyFindingsExplanation =
      "All applicable static checks completed on the inspected files without triggering a finding. Runtime behavior, authorization boundaries, and unassessed rules still require separate review.";
  }

  let incompleteNotice: string | null = null;
  if (hasIncompleteCoverage) {
    const parts: string[] = [];
    if (partialCount > 0) {
      parts.push(`${partialCount} partial ${partialCount === 1 ? "check" : "checks"}`);
    }
    if (failedCount > 0) {
      parts.push(`${failedCount} failed ${failedCount === 1 ? "check" : "checks"}`);
    }
    if (parserFailureCount > 0) {
      parts.push(
        `${parserFailureCount} parser ${parserFailureCount === 1 ? "error" : "errors"}`,
      );
    }
    incompleteNotice = `Coverage was incomplete (${parts.join(", ")}). Unscanned or failed files may still contain issues—inspect Coverage & gaps for exact check limits.`;
  }

  return {
    assessedCount,
    partialCount,
    failedCount,
    skippedCount,
    incompleteCount,
    parserFailureCount,
    hasIncompleteCoverage,
    badgeTone,
    badgeLabel,
    headline,
    emptyFindingsExplanation,
    incompleteNotice,
  };
}
