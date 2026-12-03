"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { Capabilities } from "@/lib/auth";
import { safeRandomUUID } from "@/lib/reports";
import type { WorkspaceProject } from "@/lib/projects";

type RepoOption = {
  id: number;
  full_name: string;
  default_branch: string;
};

export function AuditIntake({
  capabilities,
  hasGitHub,
}: {
  capabilities: Capabilities;
  hasGitHub: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialProjectParam = searchParams.get("project") || "";
  const [sourceMode, setSourceMode] = useState<"archive" | "github">("archive");
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(
    /^prj-[a-zA-Z0-9-]{4,64}$/.test(initialProjectParam)
      ? initialProjectParam
      : "",
  );
  const [archiveProject, setArchiveProject] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [osvConsent, setOsvConsent] = useState(false);

  const [repos, setRepos] = useState<RepoOption[]>([]);
  const [repoConnected, setRepoConnected] = useState(false);
  const [installUrl, setInstallUrl] = useState<string | null>(null);
  const [reposLoaded, setReposLoaded] = useState(false);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [gitRef, setGitRef] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const submissionKeyRef = useRef<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const enabled = capabilities.features.application_audit;

  useEffect(() => {
    let active = true;
    fetch("/api/workspace/projects", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active || !res.ok) return;
        const list = Array.isArray(body.items) ? (body.items as WorkspaceProject[]) : [];
        setProjects(list);
        if (initialProjectParam) {
          const matched = list.find((p) => p.project_id === initialProjectParam);
          if (matched) {
            setSelectedProjectId(matched.project_id);
            if (matched.source_kind === "github_repository" && matched.repository_id) {
              setSourceMode("github");
              setSelectedRepo(String(matched.repository_id));
              if (matched.default_ref) setGitRef(matched.default_ref);
            }
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialProjectParam]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch("/api/repositories", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active) return;
        setReposLoaded(true);
        if (res.ok) {
          setRepoConnected(!!body.connected);
          setInstallUrl(body.install || null);
          const list = Array.isArray(body.repositories) ? body.repositories : [];
          setRepos(list);
          if (list.length > 0 && !selectedRepo) {
            setSelectedRepo(String(list[0].id));
            setGitRef(list[0].default_branch || "main");
          }
        }
      })
      .catch(() => {
        if (active) setReposLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [enabled, selectedRepo]);

  function resetKey() {
    submissionKeyRef.current = "";
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!enabled || submitting) return;
    setError("");

    const key = submissionKeyRef.current || safeRandomUUID();
    submissionKeyRef.current = key;

    if (sourceMode === "archive") {
      if (!file) {
        setError("Select a .tar.gz source archive before starting the audit.");
        fileInputRef.current?.focus();
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError("Source archive exceeds the 10 MiB compressed upload limit.");
        fileInputRef.current?.focus();
        return;
      }
      setSubmitting(true);
      try {
        const form = new FormData();
        form.set("source", file, file.name);
        if (selectedProjectId) {
          form.set("project_id", selectedProjectId);
        } else if (archiveProject.trim()) {
          form.set("archive_project", archiveProject.trim());
        }
        form.set("rule_profile", "v1");
        if (osvConsent) form.set("osv_consent", "1");

        const res = await fetch("/api/workspace/audits", {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body: form,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(body.message || body.error || "Audit could not be started.");
          return;
        }
        resetKey();
        router.push(`/workspace/audits/${encodeURIComponent(body.investigation_id)}`);
      } catch {
        setError("Audit request failed to reach the server. You can retry with the same inputs.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const repoId = Number(selectedRepo);
    if (!Number.isSafeInteger(repoId) || repoId <= 0) {
      setError("Select an authorized GitHub repository before starting the audit.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/repositories/audit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          repo: repoId,
          ref: gitRef.trim(),
          osv_consent: osvConsent,
          project_id: selectedProjectId || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || body.error || "Repository audit could not be started.");
        return;
      }
      resetKey();
      router.push(`/workspace/audits/${encodeURIComponent(body.investigation_id)}`);
    } catch {
      setError("Repository import failed to reach the server. You can retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="claim-intake">
    <div className="page-heading">
      <div>
        <h1>Audit a repository</h1>
        <p>
          Analyze an uploaded source archive or pinned GitHub commit strictly as
          untrusted data inside an isolated non-root scanner with outbound
          networking disabled.
        </p>
      </div>
    </div>
    <div className="submission-layout">
      <section className="content-panel workspace-entry">

        {!enabled && (
          <div className="inline-warning" role="status">
            <strong>Static audit scanner is not active on this server</strong>
            <p>
              Server capability check reported{" "}
              <code>local_scanner: {capabilities.dependencies.local_scanner}</code>
              {" "}and{" "}
              <code>cloud_isolation: {capabilities.dependencies.cloud_isolation}</code>.
              You can still{" "}
              <Link href="/workspace/verifications/new">verify a finding</Link>{" "}
              or{" "}
              <Link href="/examples">inspect recorded examples</Link>.
            </p>
          </div>
        )}

        {error && (
          <div className="inline-alert" role="alert">
            <strong>Cannot start audit</strong>
            <p>{error}</p>
          </div>
        )}

        <form className="submission-form" onSubmit={handleSubmit}>
          <fieldset>
            <legend>Source snapshot</legend>
            <label>
              <span>Snapshot source</span>
              <select
                value={sourceMode}
                onChange={(event) => {
                  resetKey();
                  setError("");
                  setSourceMode(
                    event.target.value === "github" ? "github" : "archive",
                  );
                }}
                disabled={!enabled || submitting}
              >
                <option value="archive">Upload source archive (.tar.gz)</option>
                <option value="github">Connected GitHub repository</option>
              </select>
            </label>

            {sourceMode === "archive" ? (
              <>
                {projects.length > 0 && (
                  <label>
                    <span>Persistent project (optional, links revision history)</span>
                    <select
                      value={selectedProjectId}
                      onChange={(event) => {
                        resetKey();
                        setSelectedProjectId(event.target.value);
                      }}
                      disabled={!enabled || submitting}
                    >
                      <option value="">Create from project label or one-off snapshot</option>
                      {projects.map((p) => (
                        <option key={p.project_id} value={p.project_id}>
                          {p.name} ({p.project_key})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!selectedProjectId && (
                  <label>
                    <span>New project label (optional, enables revision comparison)</span>
                    <input
                      type="text"
                      placeholder="e.g. billing-api"
                      value={archiveProject}
                      maxLength={120}
                      onChange={(event) => {
                        resetKey();
                        setArchiveProject(event.target.value);
                      }}
                      disabled={!enabled || submitting}
                    />
                    <span className="field-hint">
                      Leaving both project fields blank runs an isolated snapshot
                      that will not be paired with unrelated archives during
                      revision comparison.
                    </span>
                  </label>
                )}
                <div className="file-drop">
                  <label htmlFor="audit-archive">
                    Source tar archive (10 MiB compressed limit, 250 MiB
                    expanded, 10,000 entries max)
                  </label>
                  <input
                    ref={fileInputRef}
                    id="audit-archive"
                    type="file"
                    accept=".tar,.tar.gz,.tgz,application/gzip,application/x-tar"
                    onChange={(event) => {
                      resetKey();
                      setFile(event.target.files?.[0] || null);
                    }}
                    disabled={!enabled || submitting}
                  />
                  {file && (
                    <p className="field-hint">
                      Selected <code>{file.name}</code> ({Math.max(1, Math.round(file.size / 1024))} KiB)
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="github-fields">
                {!hasGitHub && !repoConnected && reposLoaded && (
                  <p>
                    No GitHub App installation token is active yet. Manage
                    repository access in{" "}
                    <Link href="/workspace/settings">Settings</Link> or upload an
                    archive instead.
                  </p>
                )}
                <label>
                  <span>Authorized repository</span>
                  <select
                    value={selectedRepo}
                    onChange={(event) => {
                      resetKey();
                      const nextId = event.target.value;
                      setSelectedRepo(nextId);
                      const found = repos.find((r) => String(r.id) === nextId);
                      if (found) setGitRef(found.default_branch || "main");
                    }}
                    disabled={!enabled || submitting || !repos.length}
                  >
                    {repos.length ? (
                      repos.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.full_name}
                        </option>
                      ))
                    ) : (
                      <option value="">
                        {reposLoaded
                          ? "No authorized repositories connected"
                          : "Loading repositories…"}
                      </option>
                    )}
                  </select>
                </label>
                <label>
                  <span>Branch, tag, or commit SHA (resolved on submit)</span>
                  <input
                    type="text"
                    placeholder="main"
                    value={gitRef}
                    maxLength={200}
                    onChange={(event) => {
                      resetKey();
                      setGitRef(event.target.value);
                    }}
                    disabled={!enabled || submitting || !repoConnected}
                  />
                </label>
                {installUrl && (
                  <p className="field-hint">
                    Missing a repository?{" "}
                    <a
                      href={installUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Configure GitHub App access
                    </a>
                    .
                  </p>
                )}
              </div>
            )}
          </fieldset>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={osvConsent}
              onChange={(event) => {
                resetKey();
                setOsvConsent(event.target.checked);
              }}
              disabled={!enabled || submitting}
            />
            <span>
              Allow exact-version package lookup against the OSV advisory
              database after static analysis finishes (drops private registries
              and local file paths by default).
            </span>
          </label>

          <div className="entry-actions">
            <button
              type="submit"
              className="button primary-button"
              disabled={!enabled || submitting}
            >
              {submitting ? "Starting audit…" : "Start audit"}
            </button>
            <Link
              className="subtle-button"
              href="/workspace/verifications/new"
            >
              Verify a finding instead
            </Link>
          </div>
        </form>
      </section>

      <aside className="context-panel submission-aside">
        <h2>Declared audit checks</h2>
        <p>
          Checks publish observed locations and explicit coverage gaps rather
          than an aggregate security score:
        </p>
        <ul>
          <li>
            <code>CFG-ENV-FILE</code> — included non-template environment
            filenames
          </li>
          <li>
            <code>SRC-FLASK-COOKIE</code> — literal false{" "}
            <code>SESSION_COOKIE_SECURE</code> / <code>HTTPONLY</code>
          </li>
          <li>
            <code>SRC-EXPRESS-COOKIE</code> — literal false cookie flags in
            Express session setup
          </li>
          <li>
            <code>CFG-TLS-VERIFY</code> — Python Requests{" "}
            <code>verify=False</code>
          </li>
          <li>
            <code>CFG-KEY-MATERIAL</code> — private-key header locations
            (redacted before persistence)
          </li>
          <li>
            <code>DEP-ADVISORY</code> — pinned npm / PyPI advisory match
          </li>
        </ul>
      </aside>
    </div>
    </div>
  );
}
