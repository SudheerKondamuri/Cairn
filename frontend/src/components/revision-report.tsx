import type { RevisionReview } from "@/lib/reports";

export function RevisionReport({
  report,
  download,
}: {
  report: RevisionReview;
  download: string;
}) {
  return (
    <section className="content-panel workspace-entry">
      <div className="detail-label">GitHub revision review</div>
      <h1>Claim awaiting verification</h1>
      <p>
        The checks below ran on the selected commit. Their conclusions alone
        cannot establish whether the reported issue exists.
      </p>
      <dl className="fact-list">
        <div>
          <dt>Repository</dt>
          <dd>{report.repository}</dd>
        </div>
        <div>
          <dt>Commit</dt>
          <dd>
            <code className="hash-value">{report.commit}</code>
          </dd>
        </div>
      </dl>
      <h2>Submitted claim</h2>
      <p className="preserve-lines">{report.claim}</p>
      <h2>Recorded checks</h2>
      <p>
        {report.checks.length} of {report.total_checks} check runs saved.
      </p>
      <ul className="plain-list">
        {report.checks.map((c) => (
          <li key={c.id}>
            <strong>{c.name}</strong> · {c.outcome}
          </li>
        ))}
      </ul>
      <a className="report-download" href={download} download>
        Download evidence JSON
      </a>
    </section>
  );
}
