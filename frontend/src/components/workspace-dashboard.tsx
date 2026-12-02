"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  FileSearch,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import {
  formatProjectSourceKind,
  type WorkspaceProject,
} from "@/lib/projects";
import {
  classifyExecutionStatus,
  classifyOutcome,
  classifyWorkflow,
  computeOverviewMetrics,
  formatCompactTimestamp,
  formatRevisionRef,
  isEmptyWorkspaceState,
  reviewDetailHref,
  type HistoryRow,
} from "@/lib/workbench-overview";
import { useWorkspaceSession } from "./workspace-shell";

export type { HistoryRow };

export type WorkbenchPreviewFixture = {
  items: HistoryRow[];
  projects: WorkspaceProject[];
  next_cursor?: string | null;
};

function capabilityStatusLabel(state?: string): { text: string; ready: boolean } {
  if (state === "available") return { text: "Ready", ready: true };
  if (state === "disabled_by_policy") return { text: "Disabled by policy", ready: false };
  return { text: "Not configured", ready: false };
}

function LiveWorkspaceDashboard() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [cursor, setCursor] = useState("");
  const [history, setHistory] = useState<string[]>([]);

  const params = new URLSearchParams({ q: search, status, cursor });
  const activity = useRemote<{
    items: HistoryRow[];
    next_cursor: string | null;
  }>(`/api/workspace/activity?${params}`);
  const projects = useRemote<{ items: WorkspaceProject[] }>(
    "/api/workspace/projects",
    30_000,
  );
  const health = useRemote<{ status: string }>("/api/workspace/ready", 60_000);

  return (
    <WorkspaceOverviewContent
      items={activity.data?.items || []}
      nextCursor={activity.data?.next_cursor || null}
      projects={projects.data?.items || []}
      loading={activity.loading && !activity.data}
      refreshing={activity.loading}
      error={activity.error}
      healthError={health.error}
      updated={activity.updated}
      query={query}
      search={search}
      status={status}
      cursor={cursor}
      history={history}
      onQueryChange={setQuery}
      onSubmitSearch={() => {
        setSearch(query.trim());
        setCursor("");
        setHistory([]);
      }}
      onStatusChange={(nextStatus) => {
        setStatus(nextStatus);
        setCursor("");
        setHistory([]);
      }}
      onClearFilters={() => {
        setQuery("");
        setSearch("");
        setStatus("");
        setCursor("");
        setHistory([]);
      }}
      onReload={() => {
        activity.reload();
        projects.reload();
      }}
      onPrevPage={() => {
        setCursor(history.at(-1) || "");
        setHistory(history.slice(0, -1));
      }}
      onNextPage={() => {
        if (!activity.data?.next_cursor) return;
        setHistory([...history, cursor]);
        setCursor(activity.data.next_cursor);
      }}
    />
  );
}

function PreviewWorkspaceDashboard({
  fixture,
}: {
  fixture: WorkbenchPreviewFixture;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fixture.items.filter((row) => {
      if (status && row.status !== status) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.investigation_id.toLowerCase().includes(q) ||
        (row.repository || "").toLowerCase().includes(q)
      );
    });
  }, [fixture.items, search, status]);

  return (
    <WorkspaceOverviewContent
      items={filteredItems}
      nextCursor={fixture.next_cursor ?? null}
      projects={fixture.projects}
      loading={false}
      refreshing={false}
      error=""
      healthError=""
      updated={null}
      query={query}
      search={search}
      status={status}
      cursor=""
      history={[]}
      onQueryChange={setQuery}
      onSubmitSearch={() => setSearch(query.trim())}
      onStatusChange={(nextStatus) => setStatus(nextStatus)}
      onClearFilters={() => {
        setQuery("");
        setSearch("");
        setStatus("");
      }}
      onReload={() => {}}
      onPrevPage={() => {}}
      onNextPage={() => {}}
    />
  );
}

export function WorkspaceDashboard({
  previewFixture,
}: {
  previewFixture?: WorkbenchPreviewFixture;
}) {
  if (previewFixture) {
    return <PreviewWorkspaceDashboard fixture={previewFixture} />;
  }
  return <LiveWorkspaceDashboard />;
}

function WorkspaceOverviewContent({
  items,
  nextCursor,
  projects,
  loading,
  refreshing,
  error,
  healthError,
  updated,
  query,
  search,
  status,
  history,
  onQueryChange,
  onSubmitSearch,
  onStatusChange,
  onClearFilters,
  onReload,
  onPrevPage,
  onNextPage,
}: {
  items: HistoryRow[];
  nextCursor: string | null;
  projects: WorkspaceProject[];
  loading: boolean;
  refreshing: boolean;
  error: string;
  healthError: string;
  updated: Date | null;
  query: string;
  search: string;
  status: string;
  cursor: string;
  history: string[];
  onQueryChange: (value: string) => void;
  onSubmitSearch: () => void;
  onStatusChange: (value: string) => void;
  onClearFilters: () => void;
  onReload: () => void;
  onPrevPage: () => void;
  onNextPage: () => void;
}) {
  const router = useRouter();
  const { account, capabilities, local } = useWorkspaceSession();
  const [lookup, setLookup] = useState("");

  const hasActiveFilter = Boolean(search || status);
  const auditEnabled = !!capabilities?.features.application_audit;
  const activeProjects = projects.filter((p) => !p.archived_at);

  const metrics = computeOverviewMetrics({
    items,
    projects,
    account,
    local,
  });

  const isFirstTimeEmpty = isEmptyWorkspaceState({
    itemsCount: items.length,
    projectsCount: activeProjects.length,
    hasActiveFilter,
    loading,
    error,
  });

  function handleLookupSubmit(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = lookup.trim();
    if (/^inv-[a-zA-Z0-9-]{1,100}$/.test(cleaned)) {
      router.push(`/workspace/verifications/${encodeURIComponent(cleaned)}`);
    }
  }

  // =========================================================================
  // INTENTIONAL FIRST-TIME EMPTY WORKSPACE STATE
  // =========================================================================
  if (isFirstTimeEmpty) {
    return (
      <div className="wb-empty-canvas">
        {healthError && (
          <div className="wb-alert" role="alert">
            <span>Service connection lost: unable to reach API or ledger.</span>
          </div>
        )}

        <header className="wb-empty-hero">
          <span className="wb-empty-kicker">Personal workspace</span>
          <h1>Start your first security review</h1>
          <p>
            Run deterministic static checks against a source archive or pinned
            GitHub commit, or verify a specific reported security claim with
            reproducible evidence.
          </p>
        </header>

        <section
          className="wb-empty-grid"
          aria-label="Primary workspace starting workflows"
        >
          <div className="wb-empty-primary">
            <div className="wb-empty-primary-head">
              <h2>Audit a repository</h2>
              <p>
                Inspect source snapshots in an isolated read-only scanner with
                explicit coverage bounds, finding triage, and revision diffs.
              </p>
            </div>

            <ul className="wb-empty-checklist">
              <li>Accepts uploaded .tar.gz source archives or pinned commits</li>
              <li>Reports assessed, partial, skipped, and failed rule checks</li>
              <li>Tracks changes safely across revisions inside a project</li>
            </ul>

            <div className="wb-empty-primary-actions">
              <Link
                href="/workspace/audits/new"
                className="wb-btn wb-btn-primary"
              >
                <FileSearch size={15} aria-hidden="true" />
                <span>Audit a repository</span>
              </Link>
              <span className="wb-empty-status-note">
                {auditEnabled
                  ? "Offline static scanner ready"
                  : "Scanner gated · review setup"}
              </span>
            </div>
          </div>

          <div className="wb-empty-secondary">
            <div className="wb-empty-option">
              <h3>Verify a finding</h3>
              <p>
                Evaluate a single security claim against source predicates, a
                saved audit finding, or recorded CI evidence with clear
                provenance.
              </p>
              <Link
                href="/workspace/verifications/new"
                className="wb-empty-option-link"
              >
                <span>Open claim verification</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="wb-empty-option">
              <h3>Inspect recorded examples</h3>
              <p>
                Review sanitized static audit reports and Firecracker proof
                bundles before submitting private source code.
              </p>
              <Link href="/examples" className="wb-empty-option-link">
                <span>Browse recorded examples</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <footer className="wb-empty-footer">
          <div className="wb-empty-footer-links">
            <Link href="/workspace/projects">Create a project</Link>
            <Link href="/workspace/settings">Account &amp; security</Link>
            <Link href="/guide">How Cairn reviews code</Link>
          </div>

          <form className="wb-empty-lookup" onSubmit={handleLookupSubmit}>
            <label className="sr-only" htmlFor="wb-empty-id-lookup">
              Open investigation by ID
            </label>
            <input
              id="wb-empty-id-lookup"
              className="wb-input"
              required
              pattern={"inv-[a-zA-Z0-9\\-]{1,100}"}
              placeholder="Open by ID (inv-…)"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
            />
            <button type="submit" className="wb-btn wb-btn-secondary">
              Open
            </button>
          </form>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // POPULATED WORKSPACE OVERVIEW
  // =========================================================================
  const localScannerStatus = capabilityStatusLabel(
    capabilities?.dependencies.local_scanner,
  );
  const cloudIsolationStatus = capabilityStatusLabel(
    capabilities?.dependencies.cloud_isolation,
  );
  const claimReviewReady = Boolean(capabilities?.features.claim_review ?? true);

  return (
    <div>
      {healthError && (
        <div className="wb-alert" role="alert">
          <span>Service connection lost: unable to reach API or ledger.</span>
        </div>
      )}

      <header className="wb-page-intro">
        <div>
          <h1>Overview</h1>
          <p>
            Recent static audits, single-claim verifications, and tracked
            projects in your personal workbench.
          </p>
        </div>
        <div className="wb-intro-actions">
          <Link href="/workspace/audits/new" className="wb-btn wb-btn-primary">
            <FileSearch size={14} aria-hidden="true" />
            <span>Audit a repository</span>
          </Link>
          <Link
            href="/workspace/verifications/new"
            className="wb-btn wb-btn-secondary"
          >
            <ShieldCheck size={14} aria-hidden="true" />
            <span>Verify a finding</span>
          </Link>
        </div>
      </header>

      <section className="wb-summary-strip" aria-label="Workspace summary">
        <div className="wb-summary-cell">
          <span className="wb-summary-label">Projects</span>
          <div className="wb-summary-value-row">
            <strong className="wb-summary-value">
              {metrics.activeProjects}
            </strong>
            <span className="wb-summary-sub">Active tracked</span>
          </div>
        </div>
        <div className="wb-summary-cell">
          <span className="wb-summary-label">Recent reviews</span>
          <div className="wb-summary-value-row">
            <strong className="wb-summary-value">
              {metrics.recentReviews}
            </strong>
            <span className="wb-summary-sub">Loaded on page</span>
          </div>
        </div>
        <div className="wb-summary-cell">
          <span className="wb-summary-label">Needs attention</span>
          <div className="wb-summary-value-row">
            <strong
              className={`wb-summary-value ${
                metrics.needsAttention > 0 ? "is-attention" : ""
              }`}
            >
              {metrics.needsAttention}
            </strong>
            <span className="wb-summary-sub">Findings or failed runs</span>
          </div>
        </div>
        <div className="wb-summary-cell">
          <span className="wb-summary-label">Allowance</span>
          <div className="wb-summary-value-row">
            <strong className="wb-summary-value">
              {metrics.allowanceValue}
            </strong>
            <span className="wb-summary-sub">{metrics.allowanceSublabel}</span>
          </div>
        </div>
      </section>

      {error && (
        <div className="wb-alert" role="alert">
          <span>Could not refresh workspace history: {error}</span>
          <button
            type="button"
            className="wb-btn wb-btn-secondary"
            onClick={onReload}
          >
            Retry
          </button>
        </div>
      )}

      <div className="wb-overview-grid">
        {/* PRIMARY COLUMN: RECENT REVIEWS */}
        <section aria-label="Recent reviews">
          <div className="wb-section-head">
            <h2>Recent reviews</h2>
            <Link href="/workspace/activity" className="wb-inline-link">
              <span>All activity</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <form
            className="wb-table-toolbar"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmitSearch();
            }}
          >
            <label className="wb-search-box">
              <Search size={14} aria-hidden="true" />
              <span className="sr-only">Search recent reviews</span>
              <input
                className="wb-input"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Filter by ID, repository, or title…"
                maxLength={100}
              />
            </label>
            <div className="wb-toolbar-controls">
              <button type="submit" className="wb-btn wb-btn-secondary">
                Search
              </button>
              <label>
                <span className="sr-only">Execution status</span>
                <select
                  className="wb-select"
                  value={status}
                  onChange={(e) => onStatusChange(e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="queued">Queued</option>
                  <option value="running">Running</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              <button
                type="button"
                className="wb-icon-btn"
                onClick={onReload}
                aria-label="Refresh workspace reviews"
                disabled={refreshing}
              >
                <RefreshCw size={14} aria-hidden="true" />
              </button>
            </div>
          </form>

          {loading ? (
            <div
              className="wb-skeleton-wrap"
              role="status"
              aria-label="Loading workspace activity"
            >
              {[0, 1, 2, 3, 4].map((idx) => (
                <div key={idx} className="wb-skeleton-row">
                  <span className="wb-skeleton-bar" style={{ width: "36%" }} />
                  <span className="wb-skeleton-bar" style={{ width: "12%" }} />
                  <span className="wb-skeleton-bar" style={{ width: "16%" }} />
                  <span className="wb-skeleton-bar" style={{ width: "18%" }} />
                </div>
              ))}
            </div>
          ) : items.length > 0 ? (
            <div className="wb-table-frame">
              <div
                className="wb-table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Recent workspace reviews"
              >
                <table className="wb-table">
                  <thead>
                    <tr>
                      <th>Review</th>
                      <th>Revision</th>
                      <th>Workflow</th>
                      <th>Execution</th>
                      <th>Outcome</th>
                      <th>Updated</th>
                      <th>
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => {
                      const href = reviewDetailHref(row);
                      const wf = classifyWorkflow(row);
                      const exec = classifyExecutionStatus(row.status);
                      const outcome = classifyOutcome(row.verdict, row.status);
                      const revision = formatRevisionRef(
                        row.commit,
                        row.repository,
                      );

                      return (
                        <tr key={row.investigation_id}>
                          <td className="wb-cell-review">
                            <Link href={href} className="wb-review-link">
                              <span className="wb-review-title">
                                {row.title || "Untitled review"}
                              </span>
                              <span className="wb-review-meta">
                                <span className="wb-mono">
                                  {row.investigation_id}
                                </span>
                                {row.repository && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="wb-review-repo">
                                      {row.repository}
                                    </span>
                                  </>
                                )}
                              </span>
                            </Link>
                          </td>
                          <td>
                            <span className="wb-rev-chip">{revision}</span>
                          </td>
                          <td>
                            <span className="wb-workflow-text">
                              {wf.shortLabel}
                            </span>
                          </td>
                          <td>
                            <span className={`wb-status-text tone-${exec.tone}`}>
                              {exec.isLive && (
                                <span
                                  className="wb-live-dot"
                                  aria-hidden="true"
                                />
                              )}
                              {exec.label}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`wb-outcome-text tone-${outcome.tone}`}
                            >
                              {outcome.label}
                            </span>
                          </td>
                          <td className="wb-time-cell">
                            {formatCompactTimestamp(
                              row.updated_at || row.created_at,
                            )}
                          </td>
                          <td>
                            <Link
                              href={href}
                              className="wb-row-arrow"
                              aria-label={`Open ${row.investigation_id}`}
                            >
                              <ArrowUpRight size={15} aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul
                className="wb-mobile-review-list"
                aria-label="Recent workspace reviews list"
              >
                {items.map((row) => {
                  const href = reviewDetailHref(row);
                  const wf = classifyWorkflow(row);
                  const exec = classifyExecutionStatus(row.status);
                  const outcome = classifyOutcome(row.verdict, row.status);
                  const revision = formatRevisionRef(
                    row.commit,
                    row.repository,
                  );

                  return (
                    <li
                      key={row.investigation_id}
                      className="wb-mobile-review-item"
                    >
                      <Link href={href} className="wb-mobile-review-link">
                        <div className="wb-mobile-review-head">
                          <span className="wb-review-title">
                            {row.title || "Untitled review"}
                          </span>
                          <span className="wb-rev-chip">{revision}</span>
                        </div>
                        <div className="wb-mobile-review-sub">
                          <span className="wb-mono">{row.investigation_id}</span>
                          <span aria-hidden="true">·</span>
                          <span>{wf.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatCompactTimestamp(
                              row.updated_at || row.created_at,
                            )}
                          </span>
                        </div>
                        <div className="wb-mobile-review-states">
                          <span className={`wb-status-text tone-${exec.tone}`}>
                            {exec.isLive && (
                              <span
                                className="wb-live-dot"
                                aria-hidden="true"
                              />
                            )}
                            {exec.label}
                          </span>
                          <span aria-hidden="true" style={{ color: "var(--wb-text-tertiary)" }}>
                            ·
                          </span>
                          <span
                            className={`wb-outcome-text tone-${outcome.tone}`}
                          >
                            {outcome.label}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {(history.length > 0 || nextCursor || items.length > 0) && (
                <div className="wb-table-footer">
                  <span>
                    Showing {items.length}{" "}
                    {items.length === 1 ? "review" : "reviews"}
                  </span>
                  {(history.length > 0 || nextCursor) && (
                    <div className="wb-table-footer-actions">
                      <button
                        type="button"
                        className="wb-btn wb-btn-secondary"
                        disabled={!history.length}
                        onClick={onPrevPage}
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-secondary"
                        disabled={!nextCursor}
                        onClick={onNextPage}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="wb-table-frame">
              <div className="wb-filter-empty">
                <h3>
                  {hasActiveFilter
                    ? "No matching reviews"
                    : "No recent reviews yet"}
                </h3>
                <p>
                  {hasActiveFilter
                    ? "No workspace reviews matched your current search or execution status filter."
                    : "Run a static audit or claim verification on one of your projects to record evidence here."}
                </p>
                {hasActiveFilter ? (
                  <button
                    type="button"
                    className="wb-btn wb-btn-secondary"
                    onClick={onClearFilters}
                  >
                    Clear filters
                  </button>
                ) : (
                  <Link
                    href="/workspace/audits/new"
                    className="wb-btn wb-btn-primary"
                  >
                    Audit a repository
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>

        {/* CONTEXTUAL RIGHT RAIL: PROJECTS, DIRECT LOOKUP & READINESS */}
        <aside className="wb-rail" aria-label="Workspace context">
          <section aria-label="Projects">
            <div className="wb-section-head">
              <h2>Projects</h2>
              <Link href="/workspace/projects" className="wb-inline-link">
                <span>All projects</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>

            <div className="wb-panel">
              {activeProjects.length > 0 ? (
                <ul className="wb-project-list">
                  {activeProjects.slice(0, 5).map((project) => {
                    const latestOutcome = project.latest_audit_outcome
                      ? classifyOutcome(
                          project.latest_audit_outcome,
                          project.latest_audit_status || undefined,
                        )
                      : null;
                    return (
                      <li key={project.project_id} className="wb-project-item">
                        <Link
                          href={`/workspace/projects/${encodeURIComponent(
                            project.project_id,
                          )}`}
                          className="wb-project-link"
                        >
                          <div className="wb-project-top">
                            <span className="wb-project-name">
                              {project.name}
                            </span>
                            <span className="wb-project-count">
                              {project.audit_count ?? 0}{" "}
                              {(project.audit_count ?? 0) === 1
                                ? "audit"
                                : "audits"}
                            </span>
                          </div>
                          <span className="wb-project-meta">
                            <span>
                              {project.repository_full_name ||
                                formatProjectSourceKind(project.source_kind)}
                            </span>
                            {project.default_ref && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="wb-mono">
                                  {project.default_ref}
                                </span>
                              </>
                            )}
                          </span>
                          {latestOutcome && (
                            <span
                              className={`wb-outcome-text wb-project-outcome tone-${latestOutcome.tone}`}
                            >
                              {latestOutcome.label}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="wb-rail-empty">
                  <span>
                    Group audits under a project to track findings cleanly
                    across revisions.
                  </span>
                  <Link href="/workspace/projects" className="wb-inline-link">
                    <span>Create first project</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          </section>

          <section aria-label="Direct record lookup">
            <div className="wb-section-head">
              <h2>Open by ID</h2>
            </div>
            <div className="wb-panel">
              <form className="wb-lookup-form" onSubmit={handleLookupSubmit}>
                <label className="sr-only" htmlFor="wb-direct-lookup">
                  Investigation ID
                </label>
                <input
                  id="wb-direct-lookup"
                  className="wb-input"
                  required
                  pattern={"inv-[a-zA-Z0-9\\-]{1,100}"}
                  placeholder="inv-…"
                  value={lookup}
                  onChange={(e) => setLookup(e.target.value)}
                />
                <button type="submit" className="wb-btn wb-btn-secondary">
                  Open
                </button>
              </form>
            </div>
          </section>

          <section aria-label="Environment readiness">
            <div className="wb-section-head">
              <h2>Environment</h2>
              <Link href="/workspace/settings" className="wb-inline-link">
                <span>Settings</span>
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
            <div className="wb-panel">
              <dl className="wb-cap-list">
                <div className="wb-cap-row">
                  <dt>Offline static scanner</dt>
                  <dd
                    className={
                      localScannerStatus.ready ? "is-ready" : "is-muted"
                    }
                  >
                    {localScannerStatus.text}
                  </dd>
                </div>
                <div className="wb-cap-row">
                  <dt>Claim review</dt>
                  <dd className={claimReviewReady ? "is-ready" : "is-muted"}>
                    {claimReviewReady ? "Ready" : "Disabled"}
                  </dd>
                </div>
                <div className="wb-cap-row">
                  <dt>Cloud isolation</dt>
                  <dd
                    className={
                      cloudIsolationStatus.ready ? "is-ready" : "is-muted"
                    }
                  >
                    {cloudIsolationStatus.text}
                  </dd>
                </div>
              </dl>
            </div>
          </section>
        </aside>
      </div>

      {updated && (
        <p className="wb-foot-meta">
          Synced {updated.toLocaleTimeString()}. Polling pauses while this tab
          is hidden.
        </p>
      )}
    </div>
  );
}
