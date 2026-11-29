"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  FileSearch,
  FolderGit2,
  FolderKanban,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import { formatDate, verdictLabel } from "@/lib/reports";
import {
  formatProjectSourceKind,
  validateProjectInput,
  type ProjectSourceKind,
  type WorkspaceProject,
} from "@/lib/projects";

export function ProjectsView() {
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceKind, setSourceKind] = useState<ProjectSourceKind>("archive");
  const [repoName, setRepoName] = useState("");
  const [defaultRef, setDefaultRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const endpoint = includeArchived
    ? "/api/workspace/projects?include_archived=1"
    : "/api/workspace/projects";

  const { data, error, loading, reload } = useRemote<{
    items: WorkspaceProject[];
  }>(endpoint);

  const items = useMemo(() => {
    const raw = data?.items || [];
    const q = search.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.project_key.toLowerCase().includes(q) ||
        (p.repository_full_name || "").toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q),
    );
  }, [data, search]);

  const activeCount = (data?.items || []).filter((p) => !p.archived_at).length;
  const totalAudits = (data?.items || []).reduce(
    (sum, p) => sum + (Number(p.audit_count) || 0),
    0,
  );

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setFormError("");
    setNotice("");

    const check = validateProjectInput({
      name,
      description,
      defaultRef,
      repositoryFullName: sourceKind === "github_repository" ? repoName : "",
    });
    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: check.name,
          description: check.description,
          source_kind: sourceKind,
          repository_full_name:
            sourceKind === "github_repository" && check.repositoryFullName
              ? check.repositoryFullName
              : undefined,
          default_ref: check.defaultRef || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(
          body.message || body.error || "Could not create project.",
        );
        return;
      }
      setName("");
      setDescription("");
      setRepoName("");
      setDefaultRef("");
      setCreateOpen(false);
      setNotice(
        body.created
          ? `Created project "${body.project?.name || check.name}".`
          : `Project "${body.project?.name || check.name}" already exists and is ready for audits.`,
      );
      reload();
    } catch {
      setFormError("Unable to reach the project service. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Projects</h1>
          <p>
            Group repository commits and named source archives into persistent
            projects to track revision history, findings trends, and safe
            cross-revision comparisons.
          </p>
        </div>
        <div className="entry-actions">
          <button
            type="button"
            className="button primary-button"
            aria-expanded={createOpen}
            onClick={() => {
              setCreateOpen((open) => !open);
              setFormError("");
            }}
          >
            <Plus size={16} aria-hidden="true" />
            {createOpen ? "Close form" : "New project"}
          </button>
          <Link className="subtle-button" href="/workspace/audits/new">
            <FileSearch size={16} aria-hidden="true" />
            Audit a repository
          </Link>
        </div>
      </div>

      {notice && (
        <div className="notice" role="status">
          <p>{notice}</p>
        </div>
      )}

      {createOpen && (
        <section
          className="content-panel project-create-panel"
          aria-label="Create persistent project"
        >
          <h2>Create a persistent project</h2>
          <p className="field-hint">
            Audits assigned to the same project share a stable identity for
            chronological revision comparison and history tracking.
          </p>
          {formError && (
            <div className="inline-alert" role="alert">
              {formError}
            </div>
          )}
          <form className="project-form-grid" onSubmit={handleCreate}>
            <label>
              <span>Project name</span>
              <input
                type="text"
                required
                maxLength={120}
                placeholder="e.g. billing-api"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
              />
            </label>
            <label>
              <span>Primary source type</span>
              <select
                value={sourceKind}
                onChange={(e) =>
                  setSourceKind(e.target.value as ProjectSourceKind)
                }
                disabled={submitting}
              >
                <option value="archive">Source archive (.tar.gz)</option>
                <option value="github_repository">GitHub repository</option>
                <option value="mixed">Mixed archive &amp; repository</option>
              </select>
            </label>
            {sourceKind === "github_repository" && (
              <label>
                <span>GitHub repository (optional, owner/name)</span>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="org/service-name"
                  value={repoName}
                  onChange={(e) => setRepoName(e.target.value)}
                  disabled={submitting}
                />
              </label>
            )}
            <label>
              <span>Default branch or ref (optional)</span>
              <input
                type="text"
                maxLength={200}
                placeholder="main"
                value={defaultRef}
                onChange={(e) => setDefaultRef(e.target.value)}
                disabled={submitting}
              />
            </label>
            <label className="project-form-span">
              <span>Description (optional)</span>
              <textarea
                rows={2}
                maxLength={500}
                placeholder="Notes about this service, review scope, or ownership…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
              />
            </label>
            <div className="entry-actions project-form-span">
              <button
                type="submit"
                className="button primary-button"
                disabled={submitting}
              >
                {submitting ? "Creating…" : "Create project"}
              </button>
              <button
                type="button"
                className="subtle-button"
                disabled={submitting}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {(data?.items?.length || 0) > 0 && (
        <section className="workspace-kpis" aria-label="Projects summary">
          <div className="kpi-tile">
            <span>Active projects</span>
            <strong>{activeCount}</strong>
          </div>
          <div className="kpi-tile">
            <span>Linked audits</span>
            <strong>{totalAudits}</strong>
          </div>
          <div className="kpi-tile">
            <span>Displayed</span>
            <strong>{items.length}</strong>
          </div>
        </section>
      )}

      <div className="filter-bar">
        <label className="search-field">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Filter projects</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, repository, or project key…"
            maxLength={100}
          />
        </label>
        <label className="checkbox-inline-filter">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
          />
          <span>Show archived</span>
        </label>
        <button
          type="button"
          className="icon-button"
          onClick={reload}
          aria-label="Refresh projects"
          disabled={loading}
        >
          <RefreshCw size={17} />
        </button>
      </div>

      {error && (
        <div className="error-notice" role="alert">
          <strong>Couldn’t load projects</strong>
          <p>{error}</p>
          <button type="button" className="text-button" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="loading-state" role="status">
          Loading workspace projects…
        </div>
      ) : items.length > 0 ? (
        <div className="projects-grid">
          {items.map((project) => {
            const isArchived = Boolean(project.archived_at);
            const count = Number(project.audit_count) || 0;
            const latestFindings = Number(project.latest_findings_count) || 0;
            return (
              <article
                key={project.project_id}
                className={`project-card ${isArchived ? "is-archived" : ""}`}
              >
                <div className="project-card-head">
                  <div className="project-card-title-row">
                    <span className="provenance-chip">
                      {project.source_kind === "github_repository" ? (
                        <FolderGit2 size={12} aria-hidden="true" />
                      ) : (
                        <FolderKanban size={12} aria-hidden="true" />
                      )}
                      {formatProjectSourceKind(project.source_kind)}
                    </span>
                    {isArchived && (
                      <span className="status-badge neutral">
                        <Archive size={11} aria-hidden="true" /> Archived
                      </span>
                    )}
                  </div>
                  <h2>
                    <Link
                      href={`/workspace/projects/${encodeURIComponent(project.project_id)}`}
                    >
                      {project.name}
                    </Link>
                  </h2>
                  <code className="project-card-key">
                    {project.repository_full_name || project.project_key}
                    {project.default_ref ? ` · ${project.default_ref}` : ""}
                  </code>
                </div>

                {project.description && (
                  <p className="project-card-desc">{project.description}</p>
                )}

                <dl className="project-card-stats">
                  <div>
                    <dt>Audits</dt>
                    <dd>{count}</dd>
                  </div>
                  <div>
                    <dt>Latest outcome</dt>
                    <dd>
                      {project.latest_audit_outcome
                        ? verdictLabel(project.latest_audit_outcome)
                        : project.latest_audit_status || "No audits yet"}
                    </dd>
                  </div>
                  <div>
                    <dt>Latest findings</dt>
                    <dd>
                      {project.latest_audit_id ? latestFindings : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Last activity</dt>
                    <dd>
                      {formatDate(project.last_audit_at || project.updated_at)}
                    </dd>
                  </div>
                </dl>

                <div className="project-card-actions">
                  <Link
                    className="subtle-button"
                    href={`/workspace/projects/${encodeURIComponent(project.project_id)}`}
                  >
                    Open project <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  {!isArchived && (
                    <Link
                      className="text-button"
                      href={`/workspace/audits/new?project=${encodeURIComponent(project.project_id)}`}
                    >
                      Audit new revision
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : !error && search.trim() ? (
        <div className="empty-state">
          <Search size={28} aria-hidden="true" />
          <h2>No projects match “{search.trim()}”</h2>
          <p>Try a different name, repository, or key filter.</p>
          <button
            type="button"
            className="subtle-button"
            onClick={() => setSearch("")}
          >
            Clear filter
          </button>
        </div>
      ) : (
        !error && (
          <div className="empty-state">
            <FolderKanban size={30} aria-hidden="true" />
            <h2>No persistent projects yet</h2>
            <p>
              Create a project manually or run a named repository/archive audit
              — Cairn automatically creates a project so future revisions stay
              linked for comparison.
            </p>
            <div className="entry-actions">
              <button
                type="button"
                className="button primary-button"
                onClick={() => setCreateOpen(true)}
              >
                <Plus size={16} aria-hidden="true" /> Create project
              </button>
              <Link className="subtle-button" href="/workspace/audits/new">
                Audit a repository
              </Link>
            </div>
          </div>
        )
      )}
    </>
  );
}
