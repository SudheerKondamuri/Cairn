"use client";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  FileCode2,
  HelpCircle,
  ShieldAlert,
} from "lucide-react";
import { verdictLabel, type ClaimReview } from "@/lib/reports";
import { CodeProse } from "./code-prose";

export function ClaimReviewView({
  review,
  reviewId,
  download,
  back = "/workspace",
}: {
  review: ClaimReview;
  reviewId?: string;
  download: string;
  back?: string;
}) {
  const verdictClass =
    review.verdict === "supported"
      ? "failed"
      : review.verdict === "contradicted"
        ? "completed"
        : "neutral";

  const isCiCheckEvidence =
    review.predicate.rule_id.toLowerCase().includes("github") ||
    review.predicate.rule_id.toLowerCase().includes("ci");
  const provenanceSource = review.evidence_provenance?.source_type;
  const provenanceLabel =
    review.evidence_provenance?.label ||
    (isCiCheckEvidence
      ? "User-supplied CI evidence · Not provider-authenticated"
      : "Static analysis observation");
  const provenanceClass =
    provenanceSource === "provider_fetched_ci" ||
    review.evidence_provenance?.verified_by_provider
      ? "provenance-chip is-provider"
      : provenanceSource === "user_supplied_ci" ||
          (!provenanceSource && isCiCheckEvidence)
        ? "provenance-chip is-user"
        : "provenance-chip";

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
        <Link className="back-link" href={back}>
          <ArrowLeft size={15} aria-hidden="true" />
          Back to workspace
        </Link>
        {review.originating_finding?.audit_id && (
          <Link
            className="back-link"
            href={`/workspace/audits/${encodeURIComponent(review.originating_finding.audit_id)}?finding=${encodeURIComponent(review.originating_finding.finding_id)}`}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to originating audit finding ({review.originating_finding.finding_id})
          </Link>
        )}
      </div>

      <div className="report-hero">
        <div className="report-hero-meta">
          <span className={`status-badge ${verdictClass}`}>
            {review.verdict === "supported" ? (
              <ShieldAlert size={14} aria-hidden="true" />
            ) : review.verdict === "contradicted" ? (
              <CheckCircle2 size={14} aria-hidden="true" />
            ) : (
              <HelpCircle size={14} aria-hidden="true" />
            )}{" "}
            {verdictLabel(review.verdict)}
          </span>
          <span className={provenanceClass}>{provenanceLabel}</span>
          <span className="hero-meta-dot">·</span>
          <span>Claim review{reviewId ? ` · ${reviewId}` : ""}</span>
          {review.subject.resolved_sha && (
            <>
              <span className="hero-meta-dot">·</span>
              <span className="font-mono">
                {review.subject.resolved_sha.slice(0, 12)}
              </span>
            </>
          )}
        </div>

        <div className="report-hero-row">
          <h1>{verdictLabel(review.verdict)}</h1>
          <a className="subtle-button" href={download} download>
            <ArrowDownToLine size={15} aria-hidden="true" />
            Download JSON
          </a>
        </div>

        <p className="report-hero-summary">{review.summary}</p>

        {review.claim_binding && !review.claim_binding.bound && (
          <div className="inline-warning" role="status">
            <strong>Claim does not reference the selected audit finding</strong>
            <p>{review.claim_binding.reason}</p>
          </div>
        )}

        <div className="finding-metrics-grid">
          <div>
            <span className="metric-label">Predicate rule</span>
            <span className="metric-value font-mono">
              {review.predicate.rule_id} ({review.predicate.condition})
            </span>
          </div>
          <div>
            <span className="metric-label">Target path</span>
            <span className="metric-value font-mono">
              {review.predicate.path}
            </span>
          </div>
          <div>
            <span className="metric-label">Subject</span>
            <span className="metric-value">
              {review.subject.repository || review.subject.display_name}
            </span>
          </div>
          <div>
            <span className="metric-label">Digest</span>
            <span className="metric-value font-mono">
              {review.subject.content_digest
                ? `${review.subject.content_digest.slice(0, 16)}…`
                : review.subject.resolved_sha
                  ? review.subject.resolved_sha.slice(0, 16)
                  : "Not snapshot-hashed"}
            </span>
          </div>
        </div>
      </div>

      <section className="content-panel" style={{ marginTop: "20px" }}>
        <h2>Submitted claim assertion</h2>
        <p className="preserve-lines">{review.claim}</p>
        {review.private_report_text && (
          <details style={{ marginTop: "12px" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>
              Attached security report text ({review.private_report_text.length.toLocaleString()} chars)
            </summary>
            <pre className="readable-pre" style={{ marginTop: "10px" }}>
              <code>{review.private_report_text}</code>
            </pre>
          </details>
        )}
      </section>

      <section className="content-panel" style={{ marginTop: "20px" }}>
        <h2>Recorded evidence ({review.evidence.length})</h2>
        {review.evidence.length === 0 ? (
          <p>
            No matching literal or ambiguity record was observed at{" "}
            <code>{review.predicate.path}</code> for{" "}
            <code>{review.predicate.rule_id}</code>.
          </p>
        ) : (
          <div className="evidence-catalog-list">
            {review.evidence.map((ev) => (
              <div key={ev.id} className="evidence-catalog-item">
                <div className="finding-item-top">
                  <code className="font-mono">{ev.id}</code>
                  <span>{ev.rule_id}</span>
                  <code>
                    <FileCode2 size={13} aria-hidden="true" /> {ev.path}
                    {ev.line_start ? `:${ev.line_start}` : ""}
                  </code>
                </div>
                <p>
                  <CodeProse text={ev.observation} />
                </p>
                {ev.excerpt && (
                  <div className="code-frame">
                    <div className="code-frame-bar font-mono">
                      <span>{ev.path}</span>
                      <span>{ev.id}</span>
                    </div>
                    <pre className="readable-pre">
                      <code>{ev.excerpt}</code>
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="content-panel" style={{ marginTop: "20px" }}>
        <h2>Missing information &amp; next step</h2>
        <ul>
          {review.missing_information.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p style={{ marginTop: "12px" }}>
          <strong>Next review step:</strong> {review.next_review_step}
        </p>
        <p className="field-hint" style={{ marginTop: "8px" }}>
          {review.scope}
        </p>
      </section>
    </>
  );
}

