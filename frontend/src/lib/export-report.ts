import {
  isApplicationAudit,
  isClaimReview,
  verdictLabel,
  type ApplicationAudit,
  type ClaimReview,
  type Report,
} from "./reports";

export function claimReviewMarkdown(review: ClaimReview, reviewId = ""): string {
  const rev = review.subject.resolved_sha
    ? `${review.subject.repository || review.subject.display_name} (${review.subject.resolved_sha})`
    : `${review.subject.display_name}${review.subject.content_digest ? ` (digest ${review.subject.content_digest.slice(0, 16)})` : ""}`;
  const evMd = review.evidence.length
    ? review.evidence
        .map(
          (e) =>
            `- \`${e.id}\` [${e.rule_id}] ${e.path}${e.line_start ? `:${e.line_start}` : ""} — ${e.observation}`,
        )
        .join("\n")
    : "- None recorded.";
  const gapMd = review.missing_information.map((g) => `- ${g}`).join("\n");
  return (
    `# Cairn claim review${reviewId ? `: ${reviewId}` : ""}\n\n` +
    `Verdict: ${verdictLabel(review.verdict)} (\`${review.verdict}\`)\n` +
    `Subject: ${rev}\n` +
    `Predicate: ${review.predicate.rule_id} / ${review.predicate.condition} (${review.predicate.path})\n\n` +
    `## Assertion\n\n${review.claim}\n\n` +
    `## Summary\n\n${review.summary}\n\n` +
    (review.private_report_text
      ? `## Private report excerpt\n\n${review.private_report_text}\n\n`
      : "") +
    `## Recorded evidence\n\n${evMd}\n\n` +
    `## Missing information & scope\n\n${gapMd}\n\n` +
    `Next step: ${review.next_review_step}\n\nScope: ${review.scope}\n`
  );
}

export function auditMarkdown(audit: ApplicationAudit, auditId = ""): string {
  const rev = audit.source.resolved_sha
    ? `${audit.source.repository || audit.source.display_name} (${audit.source.resolved_sha})`
    : `${audit.source.display_name} (digest ${audit.source.content_digest.slice(0, 16)})`;
  const findingsMd = audit.findings.length
    ? audit.findings
        .map(
          (f) =>
            `### ${f.id} · [${f.rule_id} v${f.rule_version}] ${f.title}\n\n` +
            `Severity: ${f.severity} · Confidence: ${f.confidence}\n` +
            `Location: ${f.path}${f.line_start ? `:${f.line_start}` : ""}\n` +
            `Observation: ${f.observation}\n` +
            `Limitation: ${f.limitation}\n` +
            `Remediation: ${f.remediation}\n` +
            `Evidence IDs: ${f.evidence_ids.join(", ")}\n`,
        )
        .join("\n")
    : `${audit.coverage.headline}.\n`;
  const checksMd = audit.checks
    .map(
      (c) =>
        `- ${c.rule_id} (v${c.rule_version}): ${c.status} — ${c.reason}`,
    )
    .join("\n");
  const gapsMd = audit.coverage.unassessed_categories
    .map((g) => `- ${g}`)
    .join("\n");
  return (
    `# Cairn application audit${auditId ? `: ${auditId}` : ""}\n\n` +
    `Source: ${rev}\n` +
    `Digest (${audit.source.digest_version}): ${audit.source.content_digest}\n` +
    `Analyzer: ${audit.analyzer.build} (${audit.analyzer.execution_backend})\n\n` +
    `## Summary\n\n${audit.coverage.headline}\n\n` +
    `## Findings\n\n${findingsMd}\n` +
    `## Check Coverage\n\n${checksMd}\n\n` +
    `## Explicitly Unassessed\n\n${gapsMd}\n`
  );
}

export function reportMarkdown(
  report: Report | ApplicationAudit | ClaimReview,
  reportId = "",
) {
  if (isApplicationAudit(report)) {
    return auditMarkdown(report, reportId);
  }
  if (isClaimReview(report)) {
    return claimReviewMarkdown(report, reportId);
  }
  const repoLines = [
    report.subject?.repository ? `Repository: ${report.subject.repository}\n` : "",
    report.subject?.commit ? `Commit: ${report.subject.commit}\n` : "",
  ].join("");
  return `# Cairn investigation: ${report.verdict}\n\n${report.summary}\n\n## Claim\n\n${report.claim.report}\n\n## Evidence\n\n${repoLines}Source hash: ${report.evidence.source_hash}\n\nIndependent recheck: ${report.evidence.independent_recheck?.outcome || "Not available"}\n\n${report.evidence.attempts.map((a, i) => `### Attempt ${i + 1}\n\nPath: ${a.path}\nParameter: ${a.param_name}\nPayload: ${JSON.stringify(a.param_value)}\nHTTP status: ${a.status}\nOutcome: ${a.outcome}\nMarker detected: ${a.marker_detected}\nResponse: ${JSON.stringify(a.body)}\n`).join("\n")}\n## Sandbox\n\n${report.lifecycle.sandbox_name}\nDeleted: ${report.lifecycle.sandbox_deleted}\nDuration: ${report.lifecycle.wall_clock_s}s\n\n## Suggested next steps (not a verified fix)\n\n${report.explanation?.remediation?.join("\n") || "Review the evidence before choosing a remediation."}\n\nInvestigation: ${report.investigation_id}\nGenerated: ${report.generated_at}\n`;
}
export async function reportPdf(
  report: Report | ApplicationAudit | ClaimReview,
  reportId = "",
) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const docId = isApplicationAudit(report)
    ? reportId || report.source.display_name
    : isClaimReview(report)
      ? reportId || report.subject.display_name
      : report.investigation_id;
  pdf.setTitle(`Cairn — ${docId}`);
  const font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]),
    y = 740,
    index = 1;
  function header() {
    page.drawText("CAIRN", {
      x: 48,
      y: 790,
      size: 22,
      font: bold,
      color: rgb(0.76, 0.14, 0.09),
    });
    page.drawText(`Investigation evidence / ${index}`, {
      x: 330,
      y: 795,
      size: 10,
      font,
      color: rgb(0.25, 0.28, 0.27),
    });
    page.drawLine({
      start: { x: 48, y: 772 },
      end: { x: 547, y: 772 },
      thickness: 1,
      color: rgb(0.8, 0.82, 0.8),
    });
  }
  header();
  const text =
    reportMarkdown(report, reportId) +
    "\nPDF uses a basic character set. Download JSON or Markdown for exact original Unicode evidence.";
  for (const raw of text.split("\n")) {
    const heading = raw.startsWith("#"),
      line = raw.replace(/^#+ /, "").replace(/[^\x20-\x7E]/g, "?");
    const words = line.split(/(\s+)/);
    let current = "";
    const draw = (value: string) => {
      if (y < 55) {
        page = pdf.addPage([595, 842]);
        index++;
        y = 740;
        header();
      }
      page.drawText(value, {
        x: 48,
        y,
        size: heading ? 12 : 10,
        font: heading ? bold : font,
        color: rgb(0.1, 0.14, 0.12),
      });
      y -= heading ? 20 : 15;
    };
    for (const word of words) {
      for (let offset = 0; offset < word.length; offset += 65) {
        const part = word.slice(offset, offset + 65);
        if (font.widthOfTextAtSize(current + part, heading ? 12 : 10) > 490) {
          draw(current);
          current = "";
        }
        current += part;
      }
    }
    draw(current);
    if (heading) y -= 4;
  }
  return pdf.save();
}
