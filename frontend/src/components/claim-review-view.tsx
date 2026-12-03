"use client";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeft,
  FileCode2,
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

      <article
        className="claim-decision"
        data-tone={
          review.verdict === "supported" || review.verdict === "contradicted"
            ? "decisive"
            : "unresolved"
        }
      >
        <header>
          <div><p className="claim-caption">Verification verdict</p>
            <h1>{verdictLabel(review.verdict)}</h1></div>
          <a href={download} download><ArrowDownToLine size={15} aria-hidden="true" /> Download JSON</a>
        </header>
        <p className="decision-claim">{review.claim}</p>
        <div className="decision-revision">
          <strong>Reviewed revision</strong>
          <span>{review.subject.repository || review.subject.display_name}</span>
          {review.subject.resolved_sha && <code>Commit {review.subject.resolved_sha}</code>}
          {review.subject.content_digest && <code>SHA-256 {review.subject.content_digest}</code>}
          {!review.subject.resolved_sha && !review.subject.content_digest && <span>Revision unavailable</span>}
        </div>
        {review.claim_binding && !review.claim_binding.bound && (
          <div className="inline-warning" role="status">
            <strong>Claim does not reference the selected audit finding</strong>
            <p>{review.claim_binding.reason}</p>
          </div>
        )}

        <section className="decision-evidence">
          <h2>Recorded evidence ({review.evidence.length})</h2>
          <span className={provenanceClass}>{provenanceLabel}</span>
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
      </article>
      <section className="content-panel decision-notes">
        <h2>Review details</h2>
        <p><CodeProse text={review.summary} /></p>
        <p><code>{review.predicate.rule_id}</code> · <code>{review.predicate.condition}</code> · <code>{review.predicate.path}</code></p>
        {reviewId && <small>Review {reviewId}</small>}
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

