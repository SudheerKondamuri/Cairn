"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useRemote } from "@/lib/use-remote";
import { safeRandomUUID } from "@/lib/reports";
type Repo = { id: number; full_name: string; default_branch: string };
const stopPolling = () => true;
export function RevisionIntake({
  githubAvailable,
}: {
  githubAvailable: boolean;
}) {
  const { data, error, loading, reload } = useRemote<{
    connected: boolean;
    install: string | null;
    repositories: Repo[];
  }>("/api/repositories", 15000, stopPolling);
  const [selected, select] = useState(0),
    [ref, setRef] = useState(""),
    [claim, setClaim] = useState("");
  const [issue, setIssue] = useState(""),
    [busy, setBusy] = useState(false);
  const submission = useRef({ body: "", key: "" });
  const router = useRouter();
  return (
    <section className="content-panel workspace-entry">
      <h2>Review a GitHub revision</h2>
      {loading && !data && <p role="status">Loading repositories…</p>}
      {error && (
        <p role="alert">
          {error} <button onClick={reload}>Retry</button>
        </p>
      )}
      {githubAvailable && ((data && !data.connected) || error) && (
        <a
          className="subtle-button"
          href={["/api/auth/github", "link=1"].join("?")}
        >
          Connect GitHub
        </a>
      )}
      {!githubAvailable && (
        <p>GitHub App access is unavailable on this deployment.</p>
      )}
      {data?.connected && <button className="subtle-button" type="button" disabled={loading} onClick={reload}>Refresh repositories</button>}
      {data?.install && (
        <a href={data.install}>Manage repository access on GitHub</a>
      )}
      {data?.connected && !data.repositories.length && (
        <p>
          No repositories are available. Select repositories in the GitHub App
          installation and refresh.
        </p>
      )}
      {data?.connected && !!data.repositories.length && (
        <form
          className="workspace-entry"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setIssue("");
            try {
              const body = JSON.stringify({ repo: selected, ref, claim });
              if (submission.current.body !== body)
                submission.current = { body, key: safeRandomUUID() };
              const response = await fetch("/api/repositories", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Idempotency-Key": submission.current.key,
                },
                body,
              });
              const result = await response.json();
              if (!response.ok) throw Error(result.error);
              router.push(
                "/operator/investigations/" + result.investigation_id,
              );
            } catch (err) {
              setIssue(
                err instanceof Error ? err.message : "Unable to save review.",
              );
              setBusy(false);
            }
          }}
        >
          <label>
            Repository
            <select
              required
              value={selected || ""}
              onChange={(e) => {
                select(Number(e.target.value));
                setRef("");
              }}
            >
              <option value="">Select a repository</option>
              {data.repositories.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.full_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Revision
            <input
              value={ref}
              maxLength={200}
              placeholder={
                data.repositories.find((r) => r.id === selected)
                  ?.default_branch || "Default branch"
              }
              onChange={(e) => setRef(e.target.value)}
            />
          </label>
          <label>
            Security report
            <textarea
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
              required
              maxLength={20000}
              rows={4}
            />
          </label>
          <p>
            Save the claim with its exact commit and recorded GitHub checks for
            evidence review.
          </p>
          <button disabled={busy} className="button primary-button">
            {busy ? "Saving…" : "Save revision review"}
          </button>
        </form>
      )}
      {issue && <p role="alert">{issue}</p>}
    </section>
  );
}
