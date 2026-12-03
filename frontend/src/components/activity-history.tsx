"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Inbox, RefreshCw, Search } from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import { formatDate, verdictLabel } from "@/lib/reports";
import type { HistoryRow } from "./workspace-dashboard";

function workflowType(row: HistoryRow): "audit" | "verification" {
  if (row.runtime === "audit" || row.subject_type === "application_audit") {
    return "audit";
  }
  return "verification";
}

function workflowLabel(row: HistoryRow): string {
  if (workflowType(row) === "audit") return "Application audit";
  if (row.runtime === "revision_review") return "Revision review";
  return "Report verification";
}

function detailHref(row: HistoryRow): string {
  return workflowType(row) === "audit"
    ? `/workspace/audits/${row.investigation_id}`
    : `/workspace/verifications/${row.investigation_id}`;
}

function ActivityInner({
  lockedWorkflow,
  title = "Activity",
  description = "Search and filter all saved report verifications and application audits in your workspace.",
}: {
  lockedWorkflow?: "audit" | "verification";
  title?: string;
  description?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const qParam = searchParams.get("q") || "";
  const statusParam = searchParams.get("status") || "";
  const workflowParam = lockedWorkflow || searchParams.get("workflow") || "";
  const cursorParam = searchParams.get("cursor") || "";

  const [queryDraft, setQueryDraft] = useState<string | null>(null);
  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const queryInput = queryDraft ?? qParam;

  function pushParams(next: {
    q?: string;
    status?: string;
    workflow?: string;
    cursor?: string;
  }) {
    const updated = new URLSearchParams();
    const q = next.q !== undefined ? next.q : qParam;
    const status = next.status !== undefined ? next.status : statusParam;
    const workflow =
      lockedWorkflow ||
      (next.workflow !== undefined ? next.workflow : workflowParam);
    const cursor = next.cursor !== undefined ? next.cursor : "";
    if (q) updated.set("q", q);
    if (status) updated.set("status", status);
    if (workflow && !lockedWorkflow) updated.set("workflow", workflow);
    if (cursor) updated.set("cursor", cursor);
    const qs = updated.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }

  const apiParams = new URLSearchParams({
    q: qParam,
    status: statusParam,
    workflow: workflowParam,
    cursor: cursorParam,
  });

  const { data, error, loading, updated, reload } = useRemote<{
    items: HistoryRow[];
    next_cursor: string | null;
  }>(`/api/workspace/activity?${apiParams}`);

  const visibleItems = (data?.items || []).filter((row) => {
    if (!workflowParam) return true;
    return workflowType(row) === workflowParam;
  });

  const hasFilters = Boolean(qParam || statusParam || (!lockedWorkflow && workflowParam));

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="entry-actions">
          <Link
            className={lockedWorkflow === "verification" ? "subtle-button" : "button primary-button"}
            href="/workspace/audits/new"
          >
            Audit a repository
          </Link>
          <Link
            className={lockedWorkflow === "verification" ? "button primary-button" : "subtle-button"}
            href="/workspace/verifications/new"
          >
            Verify a finding
          </Link>
        </div>
      </div>

      <form
        className="filter-bar"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = queryInput.trim();
          setQueryDraft(null);
          setCursorHistory([]);
          pushParams({ q: trimmed, cursor: "" });
        }}
      >
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">
            Search by title, repository, or run ID
          </span>
          <input
            value={queryInput}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="Title, repository, or inv-…"
            maxLength={100}
          />
        </label>
        <button className="subtle-button">Search</button>
        {!lockedWorkflow && (
          <label>
            <span className="sr-only">Workflow type</span>
            <select
              value={workflowParam}
              onChange={(event) => {
                setCursorHistory([]);
                pushParams({ workflow: event.target.value, cursor: "" });
              }}
            >
              <option value="">All workflows</option>
              <option value="verification">Verify a report</option>
              <option value="audit">Audit an application</option>
            </select>
          </label>
        )}
        <label>
          <span className="sr-only">Execution state</span>
          <select
            value={statusParam}
            onChange={(event) => {
              setCursorHistory([]);
              pushParams({ status: event.target.value, cursor: "" });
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
          aria-label="Refresh activity"
          disabled={loading}
        >
          <RefreshCw size={17} />
        </button>
      </form>

      {error && (
        <div className="error-notice" role="alert">
          <strong>Activity could not be refreshed</strong>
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
      ) : visibleItems.length ? (
        <>
          <div
            className="table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Complete workspace run history"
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
                {visibleItems.map((row) => (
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
                        {row.status ? row.status.charAt(0).toUpperCase() + row.status.slice(1) : ""}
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
              disabled={!cursorHistory.length}
              onClick={() => {
                const previous = cursorHistory.at(-1) || "";
                setCursorHistory(cursorHistory.slice(0, -1));
                pushParams({ cursor: previous });
              }}
            >
              Previous
            </button>
            <span>{visibleItems.length} runs shown</span>
            <button
              className="subtle-button"
              disabled={!data?.next_cursor}
              onClick={() => {
                setCursorHistory([...cursorHistory, cursorParam]);
                pushParams({ cursor: data?.next_cursor || "" });
              }}
            >
              Next
            </button>
          </div>
        </>
      ) : !error && hasFilters ? (
        <div className="empty-state">
          <Search size={28} aria-hidden="true" />
          <h2>No runs match your filters</h2>
          <p>
            Try clearing the workflow or status filters, or search by run ID
            directly.
          </p>
          <button
            type="button"
            className="subtle-button"
            onClick={() => {
              setQueryDraft(null);
              setCursorHistory([]);
              router.push(pathname);
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        !error && (
          <div className="empty-state">
            <Inbox size={32} aria-hidden="true" />
            <h2>No activity recorded yet</h2>
            <p>
              Submitted report verifications and application audits stay
              accessible here, including failed or cancelled runs.
            </p>
            <div className="entry-actions">
              <Link
                href={lockedWorkflow === "verification" ? "/workspace/verifications/new" : "/workspace/audits/new"}
                className="button primary-button"
              >
                {lockedWorkflow === "verification" ? "Verify a finding" : "Audit a repository"}
              </Link>
              <Link href="/examples" className="subtle-button">
                Browse recorded examples
              </Link>
            </div>
          </div>
        )
      )}

      {updated && (
        <p className="workspace-disclaimer">
          Last refreshed {updated.toLocaleTimeString()}. Filter state stays in
          the page URL so browser Back restores your view.
        </p>
      )}
    </>
  );
}

export function ActivityHistory({
  lockedWorkflow,
  title,
  description,
}: {
  lockedWorkflow?: "audit" | "verification";
  title?: string;
  description?: string;
} = {}) {
  return (
    <Suspense
      fallback={
        <div className="loading-state" role="status">
          Loading activity filters…
        </div>
      }
    >
      <ActivityInner
        lockedWorkflow={lockedWorkflow}
        title={title}
        description={description}
      />
    </Suspense>
  );
}

