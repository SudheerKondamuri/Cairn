import { Suspense } from "react";
import { notFound } from "next/navigation";
import { upstream, UpstreamError } from "@/lib/upstream";
import { AuditReportView } from "@/components/audit-report-view";
import { RevisionReport } from "@/components/revision-report";
import { ClaimReviewView } from "@/components/claim-review-view";
import { isApplicationAudit, isClaimReview, isRevisionReview, isReport } from "@/lib/reports";
import { ReportView } from "@/components/report-view";
import { WorkspaceShell } from "@/components/workspace-shell";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Shared investigation · Cairn",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) notFound();
  let report;
  try {
    report = await (await upstream(`/api/web/shared/${token}`)).json();
  } catch (e) {
    if (e instanceof UpstreamError && e.status === 404) notFound();
    throw e;
  }
  if (isApplicationAudit(report)) {
    return (
      <WorkspaceShell>
        <p className="notice">
          Shared by its owner. This link may be revoked and expires with the
          report.
        </p>
        <Suspense
          fallback={
            <div className="loading-state" role="status">
              Loading shared audit report…
            </div>
          }
        >
          <AuditReportView
            audit={report}
            auditId={`shared-${token.slice(0, 8)}`}
            readOnly
            download={`/shared/${token}/download`}
            back="/"
          />
        </Suspense>
      </WorkspaceShell>
    );
  }
  if (isRevisionReview(report)) return <WorkspaceShell><RevisionReport report={report} download={`/shared/${token}/download`}/></WorkspaceShell>;
  if (isClaimReview(report)) return <WorkspaceShell><p className="notice">Shared by its owner. This link may be revoked and expires with the report.</p><ClaimReviewView review={report} download={`/shared/${token}/download`} back="/" /></WorkspaceShell>;
  if (!isReport(report)) notFound();
  return (
    <WorkspaceShell>
      <p className="notice">
        Shared by its owner. This link may be revoked and expires with the
        report.
      </p>
      <ReportView
        report={report}
        title="Shared investigation"
        recorded={false}
        download={`/shared/${token}/download`}
      />
    </WorkspaceShell>
  );
}
