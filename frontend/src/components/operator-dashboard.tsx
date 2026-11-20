"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileSearch,
  Inbox,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import { formatDate, verdictLabel } from "@/lib/reports";
import { AccountControls } from "./account-controls";
import { useWorkspaceSession } from "./workspace-shell";

export type HistoryRow = {
  repository: string | null;
  commit: string | null;
  investigation_id: string;
  status: string;
  verdict: string | null;
  created_at: string;
  updated_at: string;
  runtime: string;
  subject_type: string;
  title: string;
};

function workflowLabel(row: HistoryRow): string {
  if (row.runtime === "audit" || row.subject_type === "application_audit") {
    return "Application audit";
  }
  if (row.runtime === "revision_review") {
    return "Revision review";
  }
  return "Report verification";
}

function detailHref(row: HistoryRow): string {
  if (row.runtime === "audit" || row.subject_type === "application_audit") {
    return `/operator/audits/${row.investigation_id}`;
  }
  return `/operator/investigations/${row.investigation_id}`;
}

export function OperatorDashboard() {
  const router = useRouter();
  const { capabilities } = useWorkspaceSession();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [cursor, setCursor] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const params = new URLSearchParams({ q: search, status, cursor });
  const { data, error, loading, updated, reload } = useRemote<{
    items: HistoryRow[];
    next_cursor: string | null;
  }>(`/api/operator/investigations?${params}`);
  const health = useRemote<{ status: string }>("/api/operator/ready", 60_000);
  const [lookup, setLookup] = useState("");

  const auditEnabled = !!capabilities?.features.application_audit;
  const hasActiveFilter = Boolean(search || status);
  const items = data?.items || [];
  const auditCount = items.filter((r) => r.runtime === "audit" || r.subject_type === "application_audit").length;
  const verifyCount = items.length - auditCount;
  const completedCount = items.filter((r) => r.status === "completed").length;

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Workspace</h1>
          <p>
            Audit application source archives or pinned GitHub commits, verify
            security claims, and compare findings across revisions.
          </p>
        </div>
        <div className="entry-actions">
          <Link className="subtle-button" href="/operator/activity">
            Full activity <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {items.length > 0 && (
        <section className="workspace-kpis" aria-label="Workspace summary">
          <div className="kpi-tile">
            <span>Shown runs</span>
            <strong>{items.length}</strong>
          </div>
          <div className="kpi-tile">
            <span>Application audits</span>
            <strong>{auditCount}</strong>
          </div>
          <div className="kpi-tile">
            <span>Claim verifications</span>
            <strong>{verifyCount}</strong>
          </div>
          <div className="kpi-tile">
            <span>Completed results</span>
            <strong>{completedCount}</strong>
          </div>
        </section>
      )}

      <section
        className="workspace-entry-grid"
        aria-label="Start a workspace task"
      >
        <div className="workspace-task-card">
          <div>
            <h2>Verify a report</h2>
            <p>
              Check a submitted claim or revision against recorded checks,
              fixtures, or source evidence.
            </p>
          </div>
          <div className="workspace-task-footer">
            <Link
              className="button primary-button"
              href="/operator/investigations/new"
            >
              <ShieldCheck size={17} aria-hidden="true" />
              Verify a report
            </Link>
            <span className="workspace-task-flag">Active workflow</span>
          </div>
        </div>

        <div className="workspace-task-card">
          <div>
            <h2>Audit an application</h2>
            <p>
              Inspect an uploaded archive or pinned repository commit with
              read-only static checks and coverage tracking.
            </p>
          </div>
          <div className="workspace-task-footer">
            <Link className="subtle-button" href="/operator/audits/new">
              <FileSearch size={17} aria-hidden="true" />
              Audit an application
            </Link>
            <span className="workspace-task-flag">
              {auditEnabled
                ? "Scanner enabled"
                : "Scanner gated · view setup"}
            </span>
          </div>
        </div>
      </section>

      <AccountControls />

      {health.error && (
        <div className="connection-strip error" role="alert">
          <span className="mode-dot error" />
          <strong>Service connection lost: unable to reach API or ledger.</strong>
        </div>
      )}

      <div className="activity-heading-row">
        <h2>Recent work</h2>
        <Link className="text-button" href="/operator/activity">
          View and filter all runs
        </Link>
      </div>

      <form
        className="filter-bar"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(query);
          setCursor("");
          setHistory([]);
        }}
      >
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search private investigations</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search ID, repository, or report…"
            maxLength={100}
          />
        </label>
        <button className="subtle-button">Search</button>
        <label>
          <span className="sr-only">Job status</span>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setCursor("");
              setHistory([]);
            }}
          >
            <option value="">All job states</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <button
          type="button"
          className="icon-button"
          onClick={reload}
          aria-label="Refresh investigations"
          disabled={loading}
        >
          <RefreshCw size={17} />
        </button>
      </form>

      {error && (
        <div className="error-notice" role="alert">
          <strong>Couldn’t refresh workspace history</strong>
          <p>{error}</p>
          <button type="button" className="text-button" onClick={() => reload()}>
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="loading-state" role="status">
          Loading workspace activity…
        </div>
      ) : data?.items.length ? (
        <>
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Private investigation history"
          >
            <table className="run-table">
              <thead>
                <tr>
                  <th>Title &amp; source</th>
                  <th>Workflow</th>
                  <th>Job state</th>
                  <th>Outcome</th>
                  <th>Created</th>
                  <th>
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.investigation_id}>
                    <td>
                      <Link href={detailHref(row)}>
                        <strong>{row.title || "Untitled investigation"}</strong>
                        <code>
                          {row.repository
                            ? `${row.repository} · ${row.commit?.slice(0, 12) || ""}`
                            : row.investigation_id}
                        </code>
                      </Link>
                    </td>
                    <td data-label="Workflow">
                      <span className="run-workflow-tag">
                        {workflowLabel(row)}
                      </span>
                    </td>
                    <td data-label="Job state">
                      <span className={`status-badge ${row.status}`}>
                        {row.status}
                      </span>
                    </td>
                    <td data-label="Outcome">
                      {row.verdict
                        ? verdictLabel(row.verdict)
                        : "Not available yet"}
                    </td>
                    <td data-label="Created">{formatDate(row.created_at)}</td>
                    <td data-label="Open">
                      <Link
                        href={detailHref(row)}
                        aria-label={`Open ${row.investigation_id}`}
                      >
                        <ArrowRight size={18} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <button
              className="subtle-button"
              disabled={!history.length}
              onClick={() => {
                setCursor(history.at(-1) || "");
                setHistory(history.slice(0, -1));
              }}
            >
              Previous
            </button>
            <span>{data.items.length} runs on this page</span>
            <button
              className="subtle-button"
              disabled={!data.next_cursor}
              onClick={() => {
                setHistory([...history, cursor]);
                setCursor(data.next_cursor || "");
              }}
            >
              Next
            </button>
          </div>
        </>
      ) : !error && hasActiveFilter ? (
        <div className="empty-state">
          <Search size={28} aria-hidden="true" />
          <h2>No matching runs</h2>
          <p>
            No workspace records matched your active search or status filter.
          </p>
          <button
            type="button"
            className="subtle-button"
            onClick={() => {
              setQuery("");
              setSearch("");
              setStatus("");
              setCursor("");
              setHistory([]);
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        !error && (
          <div className="empty-state">
            <Inbox size={32} aria-hidden="true" />
            <h2>A clean workspace.</h2>
            <p>
              Verify a report claim, prepare an application audit, or inspect a
              recorded example report first.
            </p>
            <div className="entry-actions">
              <Link
                href="/operator/investigations/new"
                className="button primary-button"
              >
                <Plus size={16} aria-hidden="true" /> Verify a report
              </Link>
              <Link href="/investigations/northstar-patched" className="subtle-button">
                Read a recorded example
              </Link>
            </div>
          </div>
        )
      )}

      <div className="lookup-panel">
        <div>
          <h2>Have an investigation ID?</h2>
          <p>Open a private record directly.</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (/^inv-[a-zA-Z0-9-]{1,100}$/.test(lookup))
              router.push(
                `/operator/investigations/${encodeURIComponent(lookup)}`,
              );
          }}
        >
          <label className="sr-only" htmlFor="lookup">
            Investigation ID
          </label>
          <input
            id="lookup"
            required
            pattern={"inv-[a-zA-Z0-9\\-]{1,100}"}
            placeholder="inv-…"
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
          />
          <button className="subtle-button">
            Open <ArrowRight size={15} />
          </button>
        </form>
      </div>

      {updated && (
        <p className="workspace-disclaimer">
          Last refreshed {updated.toLocaleTimeString()}. Updates pause while
          this tab is hidden.
        </p>
      )}
    </>
  );
}
