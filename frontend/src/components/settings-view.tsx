"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Account, Capabilities } from "@/lib/auth";
import { AccountSecurityPanel } from "@/components/account-security-panel";

type SessionRow = {
  session_id: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  current: boolean;
};

type DeletionReceipt = {
  receipt_id: string;
  jobs_deleted: number;
  status: string;
  deleted_at?: string;
};

type RepoPayload = {
  connected: boolean;
  install: string | null;
  repositories: Array<{
    id: number;
    full_name: string;
    default_branch: string;
  }>;
  error?: string;
};

const ERROR_TEXT: Record<string, string> = {
  connection_denied: "GitHub repository authorization was cancelled before linking finished.",
  identity_conflict: "That provider identity is already linked to another Cairn account.",
  connection: "Provider linking failed cleanly. Your existing workspace session was kept intact.",
};

function capabilityTone(value: string | undefined): string {
  if (value === "available") return "status-pill is-ok";
  if (value === "disabled_by_policy") return "status-pill is-warn";
  return "status-pill is-muted";
}

function labelCapability(value: string | undefined): string {
  if (value === "available") return "Available";
  if (value === "disabled_by_policy") return "Disabled by deployment policy";
  if (value === "unavailable") return "Not configured on this deployment";
  return "Unknown";
}

function authLink(provider: "github" | "google"): string {
  return `/api/auth/${provider}?link=1&returnTo=${encodeURIComponent("/workspace/settings")}`;
}

export function SettingsView({
  account,
  capabilities,
  providers,
  connectedProvider,
  errorCode,
}: {
  account: Account;
  capabilities: Capabilities;
  providers: { github: boolean; google: boolean };
  connectedProvider?: string;
  errorCode?: string;
}) {
  const [repoState, setRepoState] = useState<RepoPayload | null>(null);
  const [repoError, setRepoError] = useState("");
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [lifecycleMsg, setLifecycleMsg] = useState("");
  const [lifecycleErr, setLifecycleErr] = useState("");
  const [reauthNeeded, setReauthNeeded] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [receipt, setReceipt] = useState<DeletionReceipt | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/repositories", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setRepoError(body.error || "Repository status could not be loaded.");
          return;
        }
        setRepoState(body);
      })
      .catch(() => {
        if (active) setRepoError("Repository status could not be loaded.");
      });
    fetch("/api/workspace/sessions", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (active && res.ok && Array.isArray(body.sessions)) {
          setSessions(body.sessions);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  async function refreshSessions() {
    const res = await fetch("/api/workspace/sessions", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const body = await res.json().catch(() => ({}));
    if (Array.isArray(body.sessions)) setSessions(body.sessions);
  }

  async function revokeOtherSessions() {
    setLifecycleErr("");
    setLifecycleMsg("");
    const res = await fetch("/api/workspace/sessions/revoke-others", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => null);
    if (!res) {
      setLifecycleErr("Unable to reach session revocation endpoint.");
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLifecycleErr(body.error || "Unable to revoke other sessions.");
      return;
    }
    const revokedCount = body.revoked ?? 0;
    setLifecycleMsg(
      `Signed out ${revokedCount} other active ${revokedCount === 1 ? "session" : "sessions"}.`,
    );
    void refreshSessions();
  }

  async function revokeSingleSession(sessionId: string) {
    setLifecycleErr("");
    setLifecycleMsg("");
    const res = await fetch(`/api/workspace/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }).catch(() => null);
    if (!res || !res.ok) {
      setLifecycleErr("Unable to revoke that session.");
      return;
    }
    setLifecycleMsg(`Revoked session ${sessionId}.`);
    void refreshSessions();
  }

  async function confirmWorkspaceDelete() {
    if (deleteBusy) return;
    setDeleteBusy(true);
    setLifecycleErr("");
    setReauthNeeded(false);
    try {
      const res = await fetch("/api/workspace/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: deleteConfirm.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 403 && body.code === "reauth_required") {
        setReauthNeeded(true);
        setLifecycleErr(body.error || "Re-authenticate cleanly before deleting your workspace.");
        return;
      }
      if (!res.ok) {
        setLifecycleErr(body.error || "Workspace deletion failed.");
        return;
      }
      setReceipt(body as DeletionReceipt);
      setDeleteOpen(false);
    } catch {
      setLifecycleErr("Network error while confirming workspace deletion.");
    } finally {
      setDeleteBusy(false);
    }
  }

  const isLocal = !!(account.local || account.allowance?.unlimited);

  return (
    <div className="settings-grid">
      <div className="page-heading">
        <div>
          <h1>Settings</h1>
          <p>
            Manage sign-in connections, repository access, model privacy
            boundaries, and workspace usage.
          </p>
        </div>
      </div>

      {connectedProvider && (
        <div className="notice" role="status">
          <strong>Provider connected</strong>
          <p>
            {connectedProvider === "github"
              ? "GitHub is connected to your workspace."
              : "Google is connected to your workspace."}
          </p>
        </div>
      )}

      {errorCode && (
        <div className="inline-alert" role="alert">
          {ERROR_TEXT[errorCode] || ERROR_TEXT.connection}
        </div>
      )}

      <section className="setting-section" aria-labelledby="settings-account">
        <h2 id="settings-account">Account</h2>
        <p>
          Workspaces stay scoped to one owner account with explicit sign-in
          providers.
        </p>
        <dl className="capability-list">
          <div>
            <dt>Owner account ID</dt>
            <dd>{account.account_id}</dd>
          </div>
          <div>
            <dt>Deployment mode</dt>
            <dd>{isLocal ? "local single-owner" : "hosted multi-user"}</dd>
          </div>
          <div>
            <dt>Linked login identities</dt>
            <dd>
              {account.identities?.length
                ? account.identities.join(", ")
                : "None"}
            </dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{account.admin ? "Workspace administrator" : "Owner"}</dd>
          </div>
        </dl>
      </section>

      <AccountSecurityPanel
        account={account}
        capabilities={capabilities}
        onSessionsChanged={() => void refreshSessions()}
      />

      <section
        className="setting-section"
        aria-labelledby="settings-connections"
      >
        <h2 id="settings-connections">Connections</h2>
        <p>
          Repository access via GitHub App installations is authorized and
          revoked separately from workspace sign-in.
        </p>
        <dl className="capability-list">
          <div>
            <dt>GitHub repository token</dt>
            <dd>
              {repoError
                ? "Status unavailable"
                : repoState
                  ? repoState.connected
                    ? `Connected (${repoState.repositories.length} accessible repositories)`
                    : "Not connected"
                  : "Checking…"}
            </dd>
          </div>
          <div>
            <dt>GitHub App capability</dt>
            <dd>{labelCapability(capabilities.dependencies.github_app)}</dd>
          </div>
        </dl>
        {repoError && <p role="alert">{repoError}</p>}
        <div className="entry-actions">
          {!isLocal && providers.github && (
            <a className="subtle-button" href={authLink("github")}>
              {repoState?.connected
                ? "Reconnect GitHub access"
                : "Connect GitHub"}
            </a>
          )}
          {!isLocal && providers.google && (
            <a className="subtle-button" href={authLink("google")}>
              Link Google identity
            </a>
          )}
          {repoState?.install && (
            <a
              className="subtle-button"
              href={repoState.install}
              target="_blank"
              rel="noopener noreferrer"
            >
              Manage GitHub App installations
            </a>
          )}
        </div>
      </section>

      <section className="setting-section" aria-labelledby="settings-privacy">
        <h2 id="settings-privacy">Model and privacy</h2>
        <p>
          Core audits and report reads work without any AI key using local fact
          lookup. Optional model assistance transfers only bounded redacted
          facts unless you explicitly attach excerpts for a single question.
        </p>
        <dl className="capability-list">
          <div>
            <dt>Local deterministic lookup</dt>
            <dd>
              <span className={capabilityTone(capabilities.dependencies.local_lookup)}>
                {labelCapability(capabilities.dependencies.local_lookup)}
              </span>
            </dd>
          </div>
          <div>
            <dt>Administrator-configured model</dt>
            <dd>
              <span className={capabilityTone(capabilities.dependencies.configured_model)}>
                {labelCapability(capabilities.dependencies.configured_model)}
              </span>
            </dd>
          </div>
          <div>
            <dt>Local isolated static scanner</dt>
            <dd>
              <span className={capabilityTone(capabilities.dependencies.local_scanner)}>
                {labelCapability(capabilities.dependencies.local_scanner)}
              </span>
            </dd>
          </div>
          <div>
            <dt>Cloud microVM isolation</dt>
            <dd>
              <span className={capabilityTone(capabilities.dependencies.cloud_isolation)}>
                {labelCapability(capabilities.dependencies.cloud_isolation)}
              </span>
            </dd>
          </div>
        </dl>
        <div className="entry-actions">
          <Link className="subtle-button" href="/privacy">
            Review privacy &amp; credential boundaries
          </Link>
        </div>
      </section>

      <section className="setting-section" aria-labelledby="settings-usage">
        <h2 id="settings-usage">Usage and data</h2>
        <p>
          Saved reports follow the standard 30-day retention window unless
          deleted earlier. Staged source snapshots are purged once a run reaches
          a terminal state.
        </p>
        <dl className="capability-list">
          <div>
            <dt>Run allowance</dt>
            <dd>
              {isLocal
                ? "Unlimited local runs"
                : typeof account.allowance.remaining === "number" &&
                    typeof account.allowance.limit === "number"
                  ? `${account.allowance.remaining} remaining of ${account.allowance.limit} (${account.allowance.used} used)`
                  : "Unlimited"}
            </dd>
          </div>
          <div>
            <dt>Submission status</dt>
            <dd>{account.allowance.paused ? "Paused" : "Open"}</dd>
          </div>
        </dl>
        <div className="entry-actions">
          <a
            className="subtle-button"
            href="/api/workspace/account/export"
            download="cairn-workspace-export.json"
          >
            Export my data
          </a>
          <button
            type="button"
            className="subtle-button"
            onClick={() => void revokeOtherSessions()}
          >
            Sign out other sessions
          </button>
          <button
            type="button"
            className="subtle-button danger-button"
            onClick={() => {
              setDeleteOpen(!deleteOpen);
              setLifecycleErr("");
            }}
          >
            Delete my workspace
          </button>
        </div>

        {!isLocal && (
          <div>
            <h3>Active sessions ({sessions.length})</h3>
            {sessions.length === 0 ? (
              <p className="field-hint">Only your current session was loaded.</p>
            ) : (
              <ul className="plain-list">
                {sessions.map((s) => (
                  <li key={s.session_id} style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                    <code className="font-mono">{s.session_id}</code>
                    <span>{s.current ? "Current session" : "Active session"}</span>
                    {!s.current && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => void revokeSingleSession(s.session_id)}
                      >
                        Revoke
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {lifecycleMsg && (
          <p role="status" className="notice">
            {lifecycleMsg}
          </p>
        )}

        {lifecycleErr && (
          <div className="inline-alert" role="alert">
            <p>{lifecycleErr}</p>
            {reauthNeeded && (
              <Link
                className="subtle-button"
                href={`/sign-in?returnTo=${encodeURIComponent("/workspace/settings")}`}
              >
                Sign in again to confirm deletion
              </Link>
            )}
          </div>
        )}

        {deleteOpen && (
          <div className="inline-alert">
            <strong>Confirm permanent workspace deletion</strong>
            <p>
              Revokes all sessions and share links immediately, cancels pending runs,
              and purges your private reports, findings, and chat history. Pre-deletion
              database backups remain immutable until natural backup expiration or
              a post-restore maintenance sweep.
            </p>
            <label htmlFor="confirm-workspace-delete">
              Type <code>DELETE MY WORKSPACE</code> to confirm
              <input
                id="confirm-workspace-delete"
                type="text"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder="DELETE MY WORKSPACE"
              />
            </label>
            <div className="entry-actions" style={{ marginTop: "10px" }}>
              <button
                type="button"
                className="button primary-button"
                disabled={deleteBusy || deleteConfirm.trim() !== "DELETE MY WORKSPACE"}
                onClick={() => void confirmWorkspaceDelete()}
              >
                {deleteBusy ? "Deleting…" : "Confirm workspace deletion"}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => setDeleteOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {receipt && (
          <div className="notice" role="status">
            <strong>Workspace deleted cleanly</strong>
            <p>
              Deletion receipt <code>{receipt.receipt_id}</code> ({receipt.jobs_deleted}{" "}
              {receipt.jobs_deleted === 1 ? "record" : "records"} removed, status:{" "}
              <code>{receipt.status}</code>). All active sessions and shared links were revoked immediately.
            </p>
            <Link className="subtle-button" href="/sign-in">
              Return to sign-in
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

