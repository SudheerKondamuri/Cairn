"use client";
import Link from "next/link";
import { useState, useEffect, Suspense } from "react";
import { useRemote } from "@/lib/use-remote";
import { RevisionReport } from "./revision-report";
import { ReportConversation } from "./report-conversation";
import {
  isApplicationAudit,
  isClaimReview,
  isReport,
  isRevisionReview,
  type ComparableBaseline,
  type FindingTriageState,
  type TriageEvent,
} from "@/lib/reports";
import { InvestigationActions } from "./investigation-actions";
import { AuditReportView } from "./audit-report-view";
import { ClaimReviewView } from "./claim-review-view";
import { ReportView } from "./report-view";
import { buildJobProgressModel } from "@/lib/job-progress";
import { LiveRun } from "./live-run";

type RecordData = {
  investigation_id: string;
  status: string;
  job_kind?: string;
  workflow?: string;
  stage_name?: string | null;
  report: string;
  manifest: unknown;
  result: unknown;
  findings_state?: FindingTriageState[];
  triage_events?: TriageEvent[];
  comparable_baselines?: ComparableBaseline[];
  error: string | null;
  created_at: string;
  updated_at: string;
  expires_at?: string;
  share_preview?: unknown;
  events: { message: string; stage?: string | null; created_at: string }[];
  cancel_requested: boolean;
  shared: boolean;
  project_id?: string | null;
  project?: {
    project_id: string;
    name: string;
    project_key: string;
  } | null;
};

const isTerminal = (data: RecordData) =>
  ["completed", "failed", "cancelled"].includes(data.status);

export function VerificationDetail({ id }: { id: string }) {
  const { data, error, loading, reload } = useRemote<RecordData>(
    `/api/workspace/investigations/${id}`,
    2_500,
    isTerminal,
  );

  const [clock, setClock] = useState(() => Date.now());
  const [cancelError,setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const running = data && ["queued","running"].includes(data.status);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  async function cancelInvestigation() {
    setCancelling(true);
    try {
      setCancelError("");
      const response = await fetch(`/api/workspace/investigations/${id}/cancel`, { method: "POST" });
      if (!response.ok) throw Error((await response.json()).error);
      reload();
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "Cancellation failed.");
    } finally {
      setCancelling(false);
    }
  }

  if (error) {
    return (
      <div className="error-notice" role="alert">
        <strong>Connection needs attention</strong>
        <p>{error}</p>
        <button onClick={reload} className="subtle-button">
          Refresh
        </button>
        <Link href="/workspace">Return to workspace</Link>
      </div>
    );
  }

  if (!data && loading) {
    return (
      <div className="loading-state" role="status">
        Loading investigation {id}…
      </div>
    );
  }

  if (!data) return null;

  if (data.status === "completed" || (data.status === "failed" && (isReport(data.result) || isApplicationAudit(data.result) || isClaimReview(data.result)))) {
    const download = `/api/workspace/investigations/${id}/report`;
    return (
      <>
        {data.status === "failed" && <p role="alert" className="error-notice">Execution interrupted. {data.error || "Partial evidence is available below."}</p>}
        {isReport(data.result) ? (
          <ReportView report={data.result} title="Investigation result" recorded={false} back="/workspace" download={download}/>
        ) : isApplicationAudit(data.result) ? (
          <Suspense fallback={<div className="loading-state" role="status">Loading audit report…</div>}>
            <AuditReportView
              audit={data.result}
              auditId={id}
              project={data.project || null}
              findingsState={data.findings_state || []}
              triageEvents={data.triage_events || []}
              comparableBaselines={data.comparable_baselines || []}
              onReload={reload}
              download={download}
              back="/workspace"
            />
          </Suspense>
        ) : isClaimReview(data.result) ? (
          <ClaimReviewView
            review={data.result}
            reviewId={id}
            download={download}
            back="/workspace"
          />
        ) : isRevisionReview(data.result) ? (
          <RevisionReport report={data.result} download={download}/>
        ) : (
          <div className="error-notice" role="alert">The saved result has an unsupported format.</div>
        )}
        {(isReport(data.result) || isRevisionReview(data.result) || isApplicationAudit(data.result) || isClaimReview(data.result)) && (
          <div className="report-bottom-workbench">
            <Suspense fallback={null}>
              <ReportConversation id={id} />
            </Suspense>
            <InvestigationActions
              id={id}
              status={data.status}
              result={data.result}
              sharePreview={data.share_preview}
              expiresAt={data.expires_at}
              events={data.events || []}
              cancelRequested={data.cancel_requested}
              shared={data.shared}
              reload={reload}
            />
          </div>
        )}
        {!(isReport(data.result) || isRevisionReview(data.result) || isApplicationAudit(data.result) || isClaimReview(data.result)) && (
          <InvestigationActions
            id={id}
            status={data.status}
            result={data.result}
            sharePreview={data.share_preview}
            expiresAt={data.expires_at}
            events={data.events || []}
            cancelRequested={data.cancel_requested}
            shared={data.shared}
            reload={reload}
          />
        )}
      </>
    );
  }

  // Case 2: LIVE RUNNING OR QUEUED (HONEST WORKFLOW PROGRESS VIEW)
  const isLive = ["queued", "running"].includes(data.status);
  const events = data.events || [];
  const startTimestamp = events.length > 0
    ? new Date(events[0].created_at).getTime()
    : new Date(data.created_at).getTime();
  const elapsedSeconds = Math.max(0, Math.floor((clock - startTimestamp) / 1000));
  const progress = buildJobProgressModel({
    job_kind: data.job_kind,
    status: data.status,
    stage_name: data.stage_name,
    events,
  });

  const haltedSeconds = Math.max(
    0,
    Math.floor((new Date(data.updated_at).getTime() - startTimestamp) / 1000),
  );

  return (
    <>
      <LiveRun
        id={id}
        data={data}
        progress={progress}
        elapsedSeconds={isLive ? elapsedSeconds : haltedSeconds}
        loading={loading}
        cancelling={cancelling}
        cancelError={cancelError}
        onCancel={cancelInvestigation}
        onReload={reload}
      />
      {!isLive && (
        <InvestigationActions
          id={id}
          status={data.status}
          result={data.result}
          events={data.events || []}
          cancelRequested={data.cancel_requested}
          shared={data.shared}
          reload={reload}
        />
      )}
    </>
  );
}
