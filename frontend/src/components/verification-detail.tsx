"use client";
import Link from "next/link";
import { useState, useEffect, Suspense } from "react";
import {
  ArrowLeft,
  Clock,
  Radio,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import { RevisionReport } from "./revision-report";
import { ReportConversation } from "./report-conversation";
import {
  formatDate,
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

  if (isLive) {
    return (
      <>
        <Link className="back-link" href="/workspace">
          <ArrowLeft size={15} aria-hidden="true" />
          {progress.backLabel}
        </Link>

        <div className="page-heading detail-heading">
          <div>
            <div className="detail-label" style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span className={`status-badge ${data.status}`}>
                <span className="live-pulse-dot" />
                {data.status === "queued" ? "Queued" : "Running"}
              </span>
              {data.stage_name && (
                <span className="provenance-chip">Stage: {data.stage_name}</span>
              )}
              <span>Started {formatDate(data.created_at)}</span>
            </div>
            <h1>
              {data.status === "queued"
                ? progress.queuedHeadline
                : progress.runningHeadline}
            </h1>
            <p>{progress.subtitle}</p>
            <code className="detail-id">{id}</code>
          </div>
          <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
            <span
              className="provenance-chip"
              aria-label={`Elapsed time ${elapsedSeconds} seconds`}
            >
              <Clock size={13} aria-hidden="true" /> {elapsedSeconds}s
            </span>
            <button
              type="button"
              className="subtle-button"
              disabled={loading}
              onClick={reload}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              className="subtle-button"
              disabled={cancelling || data.cancel_requested}
              onClick={cancelInvestigation}
            >
              <XCircle size={14} aria-hidden="true" />
              {data.cancel_requested || cancelling
                ? "Cancelling…"
                : progress.cancelLabel}
            </button>
          </div>
        </div>

        {cancelError && (
          <p role="alert" className="error-notice">
            {cancelError}
          </p>
        )}

        <div
          className="live-pipeline-bar"
          data-steps={progress.stages.length}
          aria-label="Execution progress stages"
        >
          {progress.stages.map((stage, idx) => {
            const stepNum = idx + 1;
            const isDone = progress.currentStep > stepNum;
            const isActive = progress.currentStep === stepNum;
            return (
              <div
                key={stage.key}
                className={`live-pipeline-step ${isActive ? "active" : isDone ? "completed" : ""}`}
                aria-current={isActive ? "step" : undefined}
              >
                <span>Stage {stage.num}</span>
                <strong>{stage.name}</strong>
                <span style={{ fontSize: "11px", color: "var(--app-muted)" }}>
                  {stage.desc}
                </span>
              </div>
            );
          })}
        </div>

        <div className="live-stream-box">
          <div className="live-stream-header">
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Terminal size={14} aria-hidden="true" />
              <span>{progress.logTitle.toUpperCase()}</span>
              <span style={{ color: "var(--app-muted)" }}>·</span>
              <span style={{ color: "var(--app-muted)", fontWeight: "normal" }}>
                {events.length} event{events.length === 1 ? "" : "s"}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                color: "var(--app-muted)",
                fontSize: "11px",
              }}
            >
              <Radio size={12} aria-hidden="true" />
              <span>Polling every 2.5s</span>
            </div>
          </div>
          <ul className="live-event-list">
            {events.length > 0 ? (
              [...events].reverse().map((ev, index) => {
                const isLatest = index === 0;
                const isToolStart = ev.message.startsWith("Tool: ");
                const isToolDone = ev.message.startsWith("Tool completed: ");
                return (
                  <li
                    key={`${ev.created_at}-${events.length - index}`}
                    className={`live-event-item ${isLatest ? "is-latest" : ""}`}
                  >
                    <span className="live-event-time">
                      {new Date(ev.created_at).toLocaleTimeString()}
                    </span>
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      {ev.stage && (
                        <span className="tool-chip">{ev.stage}</span>
                      )}
                      {isToolStart ? (
                        <>
                          <span className="tool-chip">dispatch</span>
                          <code>{ev.message.slice(6)}</code>
                        </>
                      ) : isToolDone ? (
                        <>
                          <span className="tool-chip done">return</span>
                          <code>{ev.message.slice(16)}</code>
                        </>
                      ) : (
                        <span>{ev.message}</span>
                      )}
                      {isLatest && (
                        <span
                          className="status-badge running"
                          style={{ padding: "1px 6px", fontSize: "10px" }}
                        >
                          Latest
                        </span>
                      )}
                    </div>
                  </li>
                );
              })
            ) : (
              <li
                className="live-event-item"
                style={{ color: "var(--app-muted)", padding: "24px" }}
              >
                {progress.waitingMessage}
              </li>
            )}
          </ul>
        </div>

        <details className="content-panel" style={{ marginTop: "24px" }}>
          <summary
            style={{
              cursor: "pointer",
              fontWeight: 600,
              color: "var(--app-muted)",
              fontSize: "13px",
            }}
          >
            View submission record &amp; job configuration
          </summary>
          <div style={{ marginTop: "14px" }}>
            <h3>Submitted specification</h3>
            <pre className="readable-pre">{data.report || "None recorded."}</pre>
            <h3 style={{ marginTop: "14px" }}>Job manifest</h3>
            <pre>{JSON.stringify(data.manifest, null, 2)}</pre>
          </div>
        </details>
      </>
    );
  }

  // Case 3: Failed or Cancelled State
  return (
    <>
      <Link className="back-link" href="/workspace">
        <ArrowLeft size={15} aria-hidden="true" />
        {progress.backLabel}
      </Link>
      <div className="page-heading">
        <div>
          <div className="detail-label">
            <span className={`status-badge ${data.status}`}>
              {data.status === "cancelled" ? "Cancelled" : "Failed"}
            </span>
            <span>{formatDate(data.updated_at)}</span>
          </div>
          <h1>
            {data.status === "cancelled"
              ? progress.cancelledTitle
              : progress.failedTitle}
          </h1>
          <code className="detail-id">{id}</code>
        </div>
        <div className="entry-actions">
          <Link className="button primary-button" href={progress.retryHref}>
            {progress.retryLabel}
          </Link>
          <button
            type="button"
            className="subtle-button"
            disabled={loading}
            onClick={reload}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <div className="job-state-panel">
        <h2>
          {data.status === "cancelled"
            ? "Run halted by user request"
            : "Execution halted with an error"}
        </h2>
        <p>
          {data.status === "cancelled"
            ? "The cancellation request was recorded. Review the activity log below for the last completed stage."
            : "Review the recorded error and activity log below before retrying."}
        </p>
        {data.error && <pre className="recorded-error">{data.error}</pre>}
      </div>

      {events.length > 0 && (
        <div className="live-stream-box" style={{ marginTop: "20px" }}>
          <div className="live-stream-header">
            <span>
              {progress.logTitle.toUpperCase()} PRIOR TO HALT ({events.length} events)
            </span>
          </div>
          <ul className="live-event-list">
            {[...events].reverse().map((ev, i) => (
              <li
                key={`${ev.created_at}-${events.length - i}`}
                className="live-event-item"
              >
                <span className="live-event-time">
                  {new Date(ev.created_at).toLocaleTimeString()}
                </span>
                <span>{ev.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <InvestigationActions
        id={id}
        status={data.status}
        result={data.result}
        events={data.events || []}
        cancelRequested={data.cancel_requested}
        shared={data.shared}
        reload={reload}
      />
    </>
  );
}
