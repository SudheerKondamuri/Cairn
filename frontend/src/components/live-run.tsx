"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowLeft, Check, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import { formatDate } from "@/lib/reports";
import type { JobProgressModel } from "@/lib/job-progress";

type RunEvent = { message: string; stage?: string | null; created_at: string };

export type LiveRunData = {
  investigation_id: string;
  status: string;
  stage_name?: string | null;
  report: string;
  manifest: unknown;
  error: string | null;
  created_at: string;
  updated_at: string;
  events: RunEvent[];
  cancel_requested: boolean;
};

function formatElapsed(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function eventKind(message: string): { kind: "dispatch" | "return" | "info"; text: string } {
  if (message.startsWith("Tool completed: ")) return { kind: "return", text: message.slice(16) };
  if (message.startsWith("Tool: ")) return { kind: "dispatch", text: message.slice(6) };
  return { kind: "info", text: message };
}

export function LiveRun({
  id,
  data,
  progress,
  elapsedSeconds,
  loading,
  cancelling,
  cancelError,
  onCancel,
  onReload,
}: {
  id: string;
  data: LiveRunData;
  progress: JobProgressModel;
  elapsedSeconds: number;
  loading: boolean;
  cancelling: boolean;
  cancelError: string;
  onCancel: () => void;
  onReload: () => void;
}) {
  const live = data.status === "queued" || data.status === "running";
  const halted = !live;
  const events = data.events || [];
  const legacy = progress.workflowKind === "legacy_verification";
  const depMode = (data.manifest as { dependency_mode?: string } | null)?.dependency_mode;
  const networkLabel =
    depMode === "controlled_network"
      ? "Open for the whole run"
      : "Off for the whole run";
  const sandbox = [...events]
    .reverse()
    .map((e) => e.message.match(/\bsbx-[a-z0-9-]+/i)?.[0])
    .find(Boolean);
  const guestDeleted = events.some((e) => /guest deleted|sandbox deleted/i.test(e.message));
  const currentStep = progress.currentStep;

  const statusLabel =
    data.status === "queued"
      ? "Queued"
      : data.status === "running"
        ? "Running"
        : data.status === "cancelled"
          ? "Cancelled"
          : "Failed";
  const title =
    data.status === "queued"
      ? progress.queuedHeadline
      : data.status === "running"
        ? progress.runningHeadline
        : data.status === "cancelled"
          ? progress.cancelledTitle
          : progress.failedTitle;

  // Keep the console pinned to the newest line unless the reader scrolled up.
  const consoleRef = useRef<HTMLOListElement>(null);
  const pinned = useRef(true);
  useEffect(() => {
    const el = consoleRef.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [events.length]);

  return (
    <div className="lr" data-state={data.status}>
      <Link className="back-link" href="/workspace">
        <ArrowLeft size={15} aria-hidden="true" />
        {progress.backLabel}
      </Link>

      <header className="lr-head">
        <div className="lr-head-copy">
          <p className="lr-status">
            <span className="lr-status-mark" aria-hidden="true" />
            {statusLabel}
            {data.stage_name && live && <span className="lr-status-stage">· {data.stage_name}</span>}
          </p>
          <h1>{title}</h1>
          <p className="lr-sub">{halted ? (data.status === "cancelled"
            ? "The cancellation was recorded. The console shows the last completed step."
            : "The run stopped with an error. Review the recorded error and console before retrying.") : progress.subtitle}</p>
        </div>
        <div className="lr-head-side">
          <div className="lr-clock" aria-label={`Elapsed time ${elapsedSeconds} seconds`}>
            <span className="lr-clock-label">{live ? "Elapsed" : "Ran for"}</span>
            <span className="lr-clock-value">{formatElapsed(elapsedSeconds)}</span>
          </div>
          <div className="lr-head-actions">
            <button type="button" className="subtle-button" disabled={loading} onClick={onReload}>
              <RefreshCw size={15} aria-hidden="true" />
              Refresh
            </button>
            {live ? (
              <button
                type="button"
                className="subtle-button danger-button"
                disabled={cancelling || data.cancel_requested}
                onClick={onCancel}
              >
                <XCircle size={15} aria-hidden="true" />
                {data.cancel_requested || cancelling ? "Cancelling…" : progress.cancelLabel}
              </button>
            ) : (
              <Link className="button primary-button" href={progress.retryHref}>
                <RotateCcw size={15} aria-hidden="true" />
                {progress.retryLabel}
              </Link>
            )}
          </div>
        </div>
      </header>

      {cancelError && (
        <div className="inline-alert" role="alert">
          <p>{cancelError}</p>
        </div>
      )}

      <ol className="lr-track" aria-label="Execution stages" style={{ ["--lr-steps" as string]: progress.stages.length }}>
        {progress.stages.map((stage, idx) => {
          const n = idx + 1;
          const done = currentStep > n || (data.status === "completed");
          const active = currentStep === n;
          const state = done ? "done" : active ? (halted ? "halted" : "active") : "pending";
          return (
            <li key={stage.key} className="lr-node" data-state={state} aria-current={active && live ? "step" : undefined}>
              <span className="lr-node-dot" aria-hidden="true">
                {done ? <Check size={12} strokeWidth={3} /> : stage.num}
              </span>
              <span className="lr-node-name">{stage.name}</span>
              <span className="lr-node-desc">{stage.desc}</span>
            </li>
          );
        })}
      </ol>

      {halted && data.error && (
        <section className="lr-error" aria-label="Recorded error">
          <h2>Recorded error</h2>
          <pre>{data.error}</pre>
        </section>
      )}

      <div className="lr-body">
        <section className="lr-console" aria-label={progress.logTitle}>
          <header className="lr-console-bar">
            <span className="lr-console-lights" aria-hidden="true"><i /><i /><i /></span>
            <span className="lr-console-title">{progress.logTitle}</span>
            <span className="lr-console-meta">
              {events.length} event{events.length === 1 ? "" : "s"}
              {live && <> · <span className="lr-console-live">live</span></>}
            </span>
          </header>
          <ol
            className="lr-console-lines"
            ref={consoleRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            }}
            aria-live={live ? "polite" : undefined}
          >
            {events.length === 0 ? (
              <li className="lr-line is-muted">
                <span className="lr-time">--:--:--</span>
                <span className="lr-msg">{progress.waitingMessage}</span>
              </li>
            ) : (
              events.map((ev, i) => {
                const k = eventKind(ev.message);
                const latest = i === events.length - 1;
                return (
                  <li key={`${ev.created_at}-${i}`} className={`lr-line is-${k.kind}${latest && live ? " is-latest" : ""}`}>
                    <span className="lr-time">
                      {new Date(ev.created_at).toLocaleTimeString([], { hour12: false })}
                    </span>
                    <span className="lr-msg">
                      {k.kind === "dispatch" && <span className="lr-tag">call</span>}
                      {k.kind === "return" && <span className="lr-tag is-ok">done</span>}
                      {ev.stage && k.kind === "info" && <span className="lr-tag">{ev.stage}</span>}
                      <span className={k.kind === "info" ? "" : "lr-tool"}>{k.text}</span>
                      {latest && live && <span className="lr-caret" aria-hidden="true" />}
                    </span>
                  </li>
                );
              })
            )}
          </ol>
        </section>

        <aside className="lr-facts" aria-label="Run facts">
          <h2>Run facts</h2>
          <dl>
            {legacy && (
              <>
                <div><dt>Isolation</dt><dd>Celesto Firecracker microVM</dd></div>
                <div><dt>Network</dt><dd>{networkLabel}</dd></div>
                <div><dt>Guest</dt><dd className="lr-mono">{sandbox || "Not created yet"}</dd></div>
                <div>
                  <dt>Cleanup</dt>
                  <dd>{guestDeleted ? "Guest deleted" : live ? "After the run" : "Not confirmed"}</dd>
                </div>
              </>
            )}
            <div><dt>Started</dt><dd>{formatDate(data.created_at)}</dd></div>
            <div><dt>Run ID</dt><dd className="lr-mono">{id}</dd></div>
            {live && <div><dt>Updates</dt><dd>Every 2.5 s</dd></div>}
          </dl>
          <details className="lr-record">
            <summary>Submission record</summary>
            <h3>Report</h3>
            <pre>{data.report || "None recorded."}</pre>
            <h3>Job manifest</h3>
            <pre>{JSON.stringify(data.manifest, null, 2)}</pre>
          </details>
        </aside>
      </div>
    </div>
  );
}
