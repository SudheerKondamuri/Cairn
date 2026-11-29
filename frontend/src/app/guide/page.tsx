import Link from "next/link";
import { WorkspaceShell } from "@/components/workspace-shell";
import { signedIn, localAccessEnabled } from "@/lib/auth";

export const metadata = { title: "Reading a Cairn report" };

export default async function Page() {
  const [operator, local] = await Promise.all([
    signedIn(),
    localAccessEnabled(),
  ]);
  return (
    <WorkspaceShell operator={operator} local={local}>
      <article className="content-panel workspace-entry">
        <h1>Using Cairn</h1>
        <p>
          Cairn provides two distinct workflows:{" "}
          <strong>Audit a repository</strong> (inspect a supplied archive or
          pinned repository revision for supported findings and coverage gaps)
          and <strong>Verify a finding</strong> (check a specific security
          claim against saved audit observations, recorded CI checks, or
          isolated reproduction evidence).
        </p>
        <h2>Reading a Cairn report</h2>
        <p>
          Start with the audit summary or submitted claim, then check the
          provenance label and coverage status. Cairn distinguishes{" "}
          <strong>static analysis observations</strong>,{" "}
          <strong>provider-fetched evidence</strong>,{" "}
          <strong>user-supplied evidence</strong>, and{" "}
          <strong>historical recorded evidence</strong>, and never marks a run
          clean when applicable checks were partial or failed.
        </p>
        <h2>What the finding means</h2>
        <dl className="fact-list">
          <div>
            <dt>Vulnerability verified</dt>
            <dd>
              The investigation records evidence for the specific claim and a
              separate controller recheck.
            </dd>
          </div>
          <div>
            <dt>Not reproduced</dt>
            <dd>
              The tested conditions did not reproduce the claim. Check the
              route, observed HTTP statuses and application configuration.
            </dd>
          </div>
          <div>
            <dt>Inconclusive</dt>
            <dd>
              The available evidence leaves the claim open. Review missing
              checks or setup failures before making a release decision.
            </dd>
          </div>
        </dl>
        <h2>Two ways to attach evidence</h2>
        <p>
          <strong>Audit a repository</strong> unpacks a bounded archive or
          pinned GitHub commit into an isolated offline, non-root scanner and
          evaluates six deterministic rules:{" "}
          <code>CFG-ENV-FILE</code>, <code>SRC-FLASK-COOKIE</code>,{" "}
          <code>SRC-EXPRESS-COOKIE</code>, <code>CFG-TLS-VERIFY</code>,{" "}
          <code>CFG-KEY-MATERIAL</code>, and exact-pin{" "}
          <code>DEP-ADVISORY</code> (with optional per-run OSV consent and a
          7-day account cache). <strong>Verify a finding</strong> checks one
          explicit claim against a saved audit finding or submitted CI checks
          (explicitly tagged as user-supplied unless fetched via an
          authenticated provider API), settling honestly as{" "}
          <strong>Supported</strong>, <strong>Contradicted</strong>, or{" "}
          <strong>Insufficient evidence</strong>.
        </p>
        <h2>Follow up privately &amp; compare revisions</h2>
        <p>
          Compare two audits of the same project to separate newly introduced,
          still observed, no longer observed, and uncomparable findings alongside
          rule coverage regressions. Ask questions using offline deterministic lookup
          by default, an administrator-configured model, or your own OpenAI-compatible
          endpoint (switching destinations never forwards prior unapproved questions).
        </p>
        <h2>Retention, deletion &amp; diagnostics</h2>
        <p>
          Staged uploads are purged as soon as a run reaches a terminal state;
          completed reports remain readable for 30 days and display their exact
          expiration date next to Share and Download buttons. Visit{" "}
          <Link href="/workspace/settings">Settings</Link> to export workspace data
          as JSON, sign out other sessions, or permanently delete your workspace
          with an operational deletion receipt. Use <strong>Copy diagnostics</strong>{" "}
          on any run to share nonsecret IDs and status codes without customer data.
        </p>
        <div className="entry-actions">
          <Link href="/examples/northstar-patched" className="subtle-button">
            Read the patched example
          </Link>
          <Link href="/examples/northstar-config-audit" className="subtle-button">
            Inspect the sanitized static audit example
          </Link>
        </div>
      </article>
    </WorkspaceShell>
  );
}
