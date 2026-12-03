"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  isApplicationAudit,
  isClaimReview,
  isReport,
  isRevisionReview,
  formatDate,
} from "@/lib/reports";
import { reportMarkdown } from "@/lib/export-report";
export function InvestigationActions({
  id,
  status,
  result,
  sharePreview,
  expiresAt,
  events,
  cancelRequested,
  shared,
  reload,
}: {
  id: string;
  status: string;
  result: unknown;
  sharePreview?: unknown;
  expiresAt?: string;
  events: { message: string; created_at: string }[];
  cancelRequested: boolean;
  shared: boolean;
  reload: () => void;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [shareOpen, setShareOpen] = useState(false),
    [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false),
    [shareUrl, setShareUrl] = useState("");
  const router = useRouter();
  const [clock,setClock]=useState(()=>Date.now());
  useEffect(()=>{if(!["queued","running"].includes(status))return;const timer=setInterval(()=>setClock(Date.now()),1000);return ()=>clearInterval(timer);},[status]);
  async function act(action: string) {
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(`/api/workspace/investigations/${id}/${action}`, {
        method: "POST",
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      if (action === "share") {
        setShareUrl(`${location.origin}/shared/${data.token}`);
        setShareOpen(false);
      }
      if (action === "revoke") setShareUrl("");
      if (action === "delete") {
        router.push("/workspace");
        return;
      }
      setMessage(
        action === "cancel"
          ? "Cancellation recorded."
          : action === "revoke"
            ? "Sharing link revoked."
            : "Sharing link created.",
      );
      reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Action failed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      if (isReport(result) || isApplicationAudit(result) || isClaimReview(result)) {
        await navigator.clipboard.writeText(reportMarkdown(result, id));
        setMessage("Engineering report copied.");
      }
    } catch {
      setMessage("Clipboard access failed. Download Markdown instead.");
    }
  }
  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            app_version: "cairn-next",
            investigation_id: id,
            status,
            timestamp: new Date().toISOString(),
          },
          null,
          2,
        ),
      );
      setMessage("Nonsecret diagnostics copied.");
    } catch {
      setMessage("Clipboard unavailable for diagnostics copy.");
    }
  }
  const active = ["queued", "running"].includes(status);
  return (
    <section id="report-actions" className="investigation-utilities">
      <div className="utility-panel-head">
        <h2>Exports, sharing &amp; retention</h2>
        {!active && (expiresAt || events.length > 0) && (
          <p className="elapsed-time">
            {expiresAt
              ? `Retained until ${formatDate(expiresAt)}.`
              : "Investigation activity retained below."}
          </p>
        )}
      </div>
      {active && events.length > 0 && (
        <p className="elapsed-time">
          Elapsed since acceptance: {Math.max(0, Math.floor((clock - new Date(events[0].created_at).getTime()) / 1000))}s
        </p>
      )}
      <div className="report-actions">
        {active ? (
          <button
            className="subtle-button"
            disabled={busy || cancelRequested}
            onClick={() => act("cancel")}
          >
            {cancelRequested ? "Cancellation pending" : "Cancel investigation"}
          </button>
        ) : null}
        {status === "completed" && (isReport(result) || isApplicationAudit(result) || isClaimReview(result)) && (
          <>
            <a
              className="subtle-button"
              href={`/api/workspace/investigations/${id}/markdown`}
            >
              Download Markdown
            </a>
            <a
              className="subtle-button"
              href={`/api/workspace/investigations/${id}/pdf`}
            >
              Download PDF
            </a>
            <button className="subtle-button" onClick={copy}>
              Copy engineering summary
            </button>
          </>
        )}
        {status === "completed" && (isReport(result) || isRevisionReview(result) || isApplicationAudit(result) || isClaimReview(result)) && <>
            <button
              className="subtle-button"
              onClick={() => setShareOpen(!shareOpen)}
            >
              Share report
            </button>
            {shared && (
              <button
                className="text-button"
                disabled={busy}
                onClick={() => act("revoke")}
              >
                Revoke sharing link
              </button>
            )}
          </>}
        <button type="button" className="text-button" onClick={copyDiagnostics}>
          Copy diagnostics
        </button>
        {!active && (
          <button
            type="button"
            className="text-button danger-text-button"
            disabled={busy}
            aria-expanded={deleteConfirmOpen}
            onClick={() => setDeleteConfirmOpen((open) => !open)}
          >
            Delete report
          </button>
        )}
      </div>
      {deleteConfirmOpen && !active && (
        <div className="inline-alert" role="region" aria-label="Confirm report deletion">
          <p>
            Delete this private report and revoke its sharing link? This does not
            restore investigation allowance.
          </p>
          <div className="entry-actions">
            <button
              type="button"
              className="button primary-button"
              disabled={busy}
              onClick={() => void act("delete")}
            >
              {busy ? "Deleting…" : "Confirm delete"}
            </button>
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {shareOpen && (
        <div className="share-preview">
          <h2>Review before sharing</h2>
          <p>
            Anyone with the link can read the exact redacted projection shown below
            {expiresAt ? ` until ${formatDate(expiresAt)}` : " until revoked or expired"}.
            Your private conversation and source uploads remain outside shared links.
          </p>
          <details>
            <summary>Preview the exact report data</summary>
            <pre>{JSON.stringify(sharePreview || result, null, 2)}</pre>
          </details>
          <button
            className="button primary-button"
            disabled={busy}
            onClick={() => act("share")}
          >
            Create sharing link
          </button>
        </div>
      )}
      {shareUrl && (
        <label className="share-link">
          Sharing link
          <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
        </label>
      )}
      {message && <p role="status">{message}</p>}
      <details className="activity-log" open={active}>
        <summary>Investigation activity · {events.length} events</summary>
        {events.length ? (
          <ol>
            {events.map((event, i) => (
              <li key={i}>
                <time>{formatDate(event.created_at)}</time>
                <span>{event.message}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p>No worker activity has been recorded yet.</p>
        )}
      </details>
    </section>
  );
}
