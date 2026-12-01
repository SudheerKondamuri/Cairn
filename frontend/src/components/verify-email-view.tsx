"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, MailCheck } from "lucide-react";
import styles from "@/app/sign-in/sign-in.module.css";
import { validateOpaqueTokenFormat } from "@/lib/auth-validation";

export function VerifyEmailView({ token }: { token: string }) {
  const tokenValid = validateOpaqueTokenFormat(token);
  const [busy, setBusy] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [error, setError] = useState("");

  async function confirmVerification() {
    if (busy || !tokenValid) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          body.error ||
            "This verification link is invalid or has expired. Request a new verification email from Settings.",
        );
        return;
      }
      setVerifiedEmail(String(body.email || "your email address"));
    } catch {
      setError("Network error while verifying email address. Retry shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`auth-card ${styles.formCard}`}>
      <h1 id="verify-heading">Verify your email</h1>
      <p className={styles.subtitle}>
        Confirm ownership of your email address to enable recovery and security
        notifications for your Cairn workspace.
      </p>

      {verifiedEmail ? (
        <>
          <div className={styles.statusNotice} role="status">
            <strong>
              <CheckCircle2
                size={15}
                aria-hidden="true"
                className={styles.inlineIcon}
              />
              Email address verified
            </strong>
            <code>{verifiedEmail}</code> is now verified on your workspace
            account.
          </div>
          <Link
            className={`button primary-button auth-submit ${styles.primaryLink}`}
            href="/sign-in?verified=1"
          >
            Continue to workspace
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : !tokenValid ? (
        <>
          <div className="inline-alert" role="alert">
            This email verification link is missing or incomplete. Open the full
            link from your inbox or request a fresh verification email from
            Workspace Settings.
          </div>
          <Link className={styles.secondaryAction} href="/sign-in">
            Go to sign in
          </Link>
        </>
      ) : (
        <>
          <div className={styles.infoBanner}>
            <MailCheck
              size={15}
              aria-hidden="true"
              className={styles.inlineIcon}
            />
            Click below to consume this single-use verification link. Requiring
            explicit confirmation prevents automated email scanners from
            invalidating your link before you open it.
          </div>

          {error && (
            <p className="inline-alert" role="alert">
              {error}
            </p>
          )}

          <button
            type="button"
            className={`button primary-button auth-submit ${styles.fullWidth}`}
            disabled={busy}
            onClick={() => void confirmVerification()}
          >
            {busy ? "Verifying email…" : "Verify email address"}
          </button>

          <Link className={styles.secondaryAction} href="/sign-in">
            Back to sign in
          </Link>
        </>
      )}
    </div>
  );
}
