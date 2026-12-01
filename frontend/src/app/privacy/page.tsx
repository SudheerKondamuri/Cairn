import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { signedIn, localAccessEnabled } from "@/lib/auth";
export const metadata = { title: "Data & trial access · Cairn" };
export default async function Page() {
  const isAuth = await signedIn();
  const isLocal = await localAccessEnabled();
  return (
    <WorkspaceShell operator={isAuth} local={isLocal}>
      <article className="content-panel policy-page">
        <h1>Your source. Your evidence.</h1>
        <p>
          Cairn is an evidence-first application security workspace for auditing
          source snapshots you own or have permission to inspect and reviewing
          specific security claims across revisions.
        </p>
        <h2>Accounts and authentication</h2>
        <p>
          You can sign in with email and password, or link GitHub or Google
          identities when enabled on this deployment. Passwords are stored only
          as salted hashes, email verification and password reset tokens are
          stored as single-use expiring hashes, and optional authenticator-app
          two-factor secrets are encrypted at rest. OAuth provider passwords are
          never stored, and GitHub App repository permissions are authorized and
          revoked separately from workspace sign-in.
        </p>
        <h2>Source analysis and processing boundaries</h2>
        <p>
          Submitted <code>.tar.gz</code> source archives and pinned GitHub
          repository revisions are validated against archive traversal limits
          and inspected by an isolated, read-only, offline static scanner
          (no outbound network access). Opt-in dependency advisory lookups query
          pinned package versions only when explicitly enabled for a run and
          cache results per account for 7 days. Sensitive tokens matched during
          analysis are redacted before storage or export.
        </p>
        <p>
          Core audits, claim reviews, revision comparisons, and report Q&amp;A
          work with AI completely disabled using deterministic local evidence
          lookup. Optional model-assisted Q&amp;A or isolated microVM
          verification runs only when explicitly configured on the deployment
          and invoked by the owner; custom endpoint credentials are never stored
          in Cairn. Remove production secrets before uploading source archives.
        </p>
        <h2>Run allowances</h2>
        <p>
          Hosted deployments enforce configurable per-account and shared run
          allowances (local single-owner deployments run without trial caps).
          Invalid submissions consume no allowance, and failed or cancelled jobs
          that never started release their reservation automatically.
        </p>
        <h2>Retention, deletion &amp; backups</h2>
        <p>
          Uploaded source archives are removed once analysis finishes. Saved
          reports expire after 30 days unless deleted earlier, and owners can
          export their workspace data or delete individual reports or their
          entire workspace from{" "}
          <Link href="/workspace/settings">Settings</Link>. Workspace deletion
          revokes active sessions and share links immediately, cancels active
          runs, purges projects, reports, findings, triage history, credentials,
          MFA records, and conversation turns, and records a nonsecret deletion
          receipt. Pre-deletion database backups retain snapshot-era records
          until backup expiry or a post-restore sweep.
        </p>
        <h2>Administration</h2>
        <p>
          Authorized deployment administrators can inspect account IDs,
          allowance usage, and job states to operate the service. The admin
          interface does not expose private report contents or credentials.
        </p>
        <p>
          <Link href="/workspace">Open your workspace</Link> ·{" "}
          <a href="https://github.com/SudheerKondamuri/Cairn">
            Source and local setup
          </a>
        </p>
      </article>
    </WorkspaceShell>
  );
}
