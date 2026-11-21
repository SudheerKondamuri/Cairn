import Link from "next/link";
import { redirect } from "next/navigation";
import { FileCheck2, GitCompare, ShieldCheck } from "lucide-react";
import {
  configuredProviders,
  currentAccount,
  passwordAuthEnabled,
  sanitizeReturnTo,
} from "@/lib/auth";
import { SignInForm } from "@/components/sign-in-form";
import { WorkspaceShell } from "@/components/workspace-shell";

export const metadata = { title: "Sign in · Cairn", robots: { index: false } };

const ERROR_MESSAGES: Record<string, string> = {
  denied: "Sign-in was cancelled with the identity provider. Choose an option below when ready.",
  expired: "Your sign-in window expired before completion. Start sign-in again below.",
  provider_unavailable: "That OAuth provider is not configured on this deployment. Sign in with workspace credentials or browse recorded examples.",
  invited: "This workspace requires an invited account. Confirm access with your administrator before retrying.",
  session_expired: "Your previous session ended. Sign in again to continue to your workspace.",
  session_required: "Sign in to open your private workspace, static audits, and claim reviews.",
  signin: "Sign-in could not be completed. Check your credentials or invitation and try again.",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string }>;
}) {
  const params = await searchParams;
  const returnTo = sanitizeReturnTo(params.returnTo);
  if (await currentAccount()) redirect(returnTo);
  const providers = Object.entries(configuredProviders()).filter(
    ([, enabled]) => enabled,
  );
  const passwordAuth = passwordAuthEnabled();
  const errorMessage = params.error
    ? ERROR_MESSAGES[params.error] || ERROR_MESSAGES.signin
    : "";

  return (
    <WorkspaceShell>
      <section className="auth-gateway" aria-labelledby="signin-heading">
        <div className="auth-pitch">
          <span className="auth-eyebrow">Private AppSec Workbench</span>
          <h1 id="signin-heading">Sign in to your workspace</h1>
          <p className="auth-lead">
            Audit uploaded snapshots and pinned commits as data, verify security
            claims against source predicates, and export traceable team reports.
          </p>
          <ul className="auth-highlights">
            <li>
              <ShieldCheck size={18} aria-hidden="true" />
              <div>
                <strong>Isolated read-only checks</strong>
                <span>AST cookie, TLS, key-material, env exposure, and exact OSV advisory analysis.</span>
              </div>
            </li>
            <li>
              <GitCompare size={18} aria-hidden="true" />
              <div>
                <strong>Revision diffing &amp; triage</strong>
                <span>Track Open, Acknowledged, and Dismissed findings across snapshots without losing history.</span>
              </div>
            </li>
            <li>
              <FileCheck2 size={18} aria-hidden="true" />
              <div>
                <strong>Zero-trust evidence boundaries</strong>
                <span>Owner-isolated storage, redacted shares, and offline Q&amp;A with no mandatory API key.</span>
              </div>
            </li>
          </ul>
          <div className="entry-secondary-links">
            <Link href="/investigations">Browse recorded examples</Link>
            <Link href="/guide">Using Cairn</Link>
            <Link href="/privacy">Data use &amp; privacy</Link>
          </div>
        </div>

        <div className="auth-card-col">
          {errorMessage && (
            <p className="inline-alert" role="alert">
              {errorMessage}
            </p>
          )}
          {passwordAuth || providers.length > 0 ? (
            <SignInForm
              returnTo={returnTo}
              passwordAuth={passwordAuth}
              providers={providers}
            />
          ) : (
            <div className="auth-card">
              <p>
                No interactive sign-in methods are enabled on this deployment. Check the{" "}
                <Link href="/guide">guide</Link> for configuration details.
              </p>
            </div>
          )}
        </div>
      </section>
    </WorkspaceShell>
  );
}
