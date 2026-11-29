"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  FileSearch,
  FolderGit2,
  FolderKanban,
  GitCompare,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import { formatDate, verdictLabel } from "@/lib/reports";
import {
  buildProjectCompareHref,
  formatProjectSourceKind,
  summarizeProjectDelta,
  validateProjectInput,
  type ProjectDetail,
} from "@/lib/projects";

export function ProjectDetailView({ id }: { id: string }) {
  const { data, error, loading, reload } = useRemote<{
    project: ProjectDetail;
  }>(`/api/workspace/projects/${encodeURIComponent(id)}`);

  const project = data?.project || null;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [refDraft, setRefDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");

  function toggleSettings() {
    setSettingsOpen((open) => {
      const next = !open;
      if (next && project) {
        setNameDraft(project.name || "");
        setDescDraft(project.description || "");
        setRefDraft(project.default_ref || "");
      }
      return next;
    });
    setSaveError("");
  }

  async function handleSaveSettings(event: React.FormEvent) {
    event.preventDefault();
    if (!project || saving) return;
    setSaveError("");
    setSaveNotice("");

    const check = validateProjectInput({
      name: nameDraft,
      description: descDraft,
      defaultRef: refDraft,
    });
    if (!check.valid) {
      setSaveError(check.error);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(
        `/api/workspace/projects/${encodeURIComponent(project.project_id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: check.name,
            description: check.description,
            default_ref: check.defaultRef,
          }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(
          body.message || body.error || "Could not update project settings.",
        );
        return;
      }
      setSaveNotice("Project settings updated.");
      setSettingsOpen(false);
      reload();
    } catch {
      setSaveError("Unable to reach the project service.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchive(archived: boolean) {
    if (!project || saving) return;
    setSaveError("");
    setSaveNotice("");
    setSaving(true);
    try {
      const res = await fetch(
        `/api/workspace/projects/${encodeURIComponent(project.project_id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ archived }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(
          body.message || body.error || "Could not update archive status.",
        );
        return;
      }
      setSaveNotice(
        archived
          ? "Project archived. Existing audit evidence remains accessible."
          : "Project restored to active projects.",
      );
      reload();
    } catch {
      setSaveError("Unable to reach the project service.");
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return (
      <div className="error-notice" role="alert">
        <strong>Couldn’t load project</strong>
        <p>{error}</p>
        <div className="entry-actions">
          <button type="button" className="subtle-button" onClick={reload}>
            Retry
          </button>
          <Link className="text-button" href="/workspace/projects">
            Back to projects
          </Link>
        </div>
      </div>
    );
  }

  if (!project && loading) {
    return (
      <div className="loading-state" role="status">
        Loading project {id}…
      </div>
    );
  }

  if (!project) return null;

  const audits = project.audits || [];
  const delta = summarizeProjectDelta(audits);
  const isArchived = Boolean(project.archived_at);

  return (
    <>
      <Link className="back-link" href="/workspace/projects">
        <ArrowLeft size={15} aria-hidden="true" />
        Back to projects
      </Link>

      <div className="report-hero">
        <div className="report-hero-meta">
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
          <span className="hero-meta-dot">·</span>
          <span className="font-mono">{project.project_key}</span>
          {project.default_ref && (
            <>
              <span className="hero-meta-dot">·</span>
              <span className="font-mono">ref: {project.default_ref}</span>
            </>
          )}
        </div>

        <div className="report-hero-row">
          <div>
            <h1>{project.name}</h1>
            <code className="detail-id">{project.project_id}</code>
          </div>
          <div className="entry-actions">
            {!isArchived && (
              <Link
                className="button primary-button"
                href={`/workspace/audits/new?project=${encodeURIComponent(project.project_id)}`}
              >
                <FileSearch size={16} aria-hidden="true" />
                Audit a new revision
              </Link>
            )}
            {delta.latestCompleted && delta.previousCompleted && (
              <Link
                className="subtle-button"
                href={buildProjectCompareHref(
                  delta.latestCompleted.investigation_id,
                  delta.previousCompleted.investigation_id,
                )}
              >
                <GitCompare size={15} aria-hidden="true" />
                Compare latest revisions
              </Link>
            )}
            <button
              type="button"
              className="subtle-button"
              aria-expanded={settingsOpen}
              onClick={toggleSettings}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Settings
            </button>
          </div>
        </div>

        {project.description && (
          <p className="report-hero-summary">{project.description}</p>
        )}

        <div className="finding-metrics-grid">
          <div>
            <span className="metric-label">Total audits</span>
            <span className="metric-value">{audits.length}</span>
          </div>
          <div>
            <span className="metric-label">Completed revisions</span>
            <span className="metric-value">{delta.completedCount}</span>
          </div>
          <div>
            <span className="metric-label">Latest findings</span>
            <span className="metric-value">
              {delta.latestCompleted
                ? delta.latestCompleted.findings_count
                : "None yet"}
              {delta.findingDelta !== null && (
                <span className="project-delta-note">
                  {" "}
                  ({delta.findingDelta > 0 ? `+${delta.findingDelta}` : delta.findingDelta} vs. prior)
                </span>
              )}
            </span>
          </div>
          <div>
            <span className="metric-label">Created</span>
            <span className="metric-value">{formatDate(project.created_at)}</span>
          </div>
        </div>
      </div>

      {saveNotice && (
        <div className="notice" role="status">
          <p>{saveNotice}</p>
        </div>
      )}
      {saveError && (
        <div className="inline-alert" role="alert">
          {saveError}
        </div>
      )}

      {settingsOpen && (
        <section
          className="content-panel project-settings-panel"
          aria-label="Project settings"
        >
          <h2>Project settings</h2>
          <form className="project-form-grid" onSubmit={handleSaveSettings}>
            <label>
              <span>Project name</span>
              <input
                type="text"
                required
                maxLength={120}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                disabled={saving}
              />
            </label>
            <label>
              <span>Default branch or ref</span>
              <input
                type="text"
                maxLength={200}
                placeholder="main"
                value={refDraft}
                onChange={(e) => setRefDraft(e.target.value)}
                disabled={saving}
              />
            </label>
            <label className="project-form-span">
              <span>Description</span>
              <textarea
                rows={2}
                maxLength={500}
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                disabled={saving}
              />
            </label>
            <div className="entry-actions project-form-span">
              <button
                type="submit"
                className="button primary-button"
                disabled={saving}
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                className="subtle-button"
                disabled={saving}
                onClick={() => void toggleArchive(!isArchived)}
              >
                {isArchived ? (
                  <>
                    <ArchiveRestore size={15} aria-hidden="true" /> Restore
                    project
                  </>
                ) : (
                  <>
                    <Archive size={15} aria-hidden="true" /> Archive project
                  </>
                )}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={saving}
                onClick={() => setSettingsOpen(false)}
              >
                Close
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="activity-heading-row" style={{ marginTop: "24px" }}>
        <h2>Revision history ({audits.length})</h2>
        <button
          type="button"
          className="icon-button"
          onClick={reload}
          aria-label="Refresh revision history"
          disabled={loading}
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {audits.length === 0 ? (
        <div className="empty-state">
          <FileSearch size={28} aria-hidden="true" />
          <h2>No audits recorded for this project yet</h2>
          <p>
            Run an archive or repository audit linked to this project to begin
            tracking revision history and evidence diffs.
          </p>
          {!isArchived && (
            <Link
              className="button primary-button"
              href={`/workspace/audits/new?project=${encodeURIComponent(project.project_id)}`}
            >
              Audit first revision
            </Link>
          )}
        </div>
      ) : (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Project audit revision history"
        >
          <table className="run-table">
            <thead>
              <tr>
                <th>Revision &amp; digest</th>
                <th>Job state</th>
                <th>Outcome</th>
                <th>Findings</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {audits.map((audit, index) => {
                const previousCompleted = audits
                  .slice(index + 1)
                  .find((a) => a.status === "completed");
                return (
                  <tr key={audit.investigation_id}>
                    <td>
                      <Link
                        href={`/workspace/audits/${encodeURIComponent(audit.investigation_id)}`}
                      >
                        <strong>
                          {audit.display_name || audit.investigation_id}
                        </strong>
                        <code>
                          {audit.resolved_sha
                            ? audit.resolved_sha.slice(0, 12)
                            : audit.source_digest
                              ? audit.source_digest.slice(0, 14)
                              : audit.investigation_id}
                          {audit.submitted_ref ? ` · ${audit.submitted_ref}` : ""}
                        </code>
                      </Link>
                    </td>
                    <td data-label="Job state">
                      <span className={`status-badge ${audit.status}`}>
                        {audit.status}
                      </span>
                    </td>
                    <td data-label="Outcome">
                      {audit.outcome
                        ? verdictLabel(audit.outcome)
                        : "Not available yet"}
                    </td>
                    <td data-label="Findings">
                      {audit.status === "completed"
                        ? audit.findings_count
                        : "—"}
                    </td>
                    <td data-label="Created">{formatDate(audit.created_at)}</td>
                    <td data-label="Actions">
                      <div className="project-row-actions">
                        <Link
                          className="text-button"
                          href={`/workspace/audits/${encodeURIComponent(audit.investigation_id)}`}
                        >
                          Inspect <ArrowRight size={13} aria-hidden="true" />
                        </Link>
                        {audit.status === "completed" && previousCompleted && (
                          <Link
                            className="text-button"
                            href={buildProjectCompareHref(
                              audit.investigation_id,
                              previousCompleted.investigation_id,
                            )}
                          >
                            Diff prior
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
