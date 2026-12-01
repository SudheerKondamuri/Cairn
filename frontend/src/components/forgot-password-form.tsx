"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import styles from "@/app/sign-in/sign-in.module.css";
import { validateEmailInput } from "@/lib/auth-validation";

export function ForgotPasswordForm({
  passwordAuth,
  emailDeliveryAvailable,
}: {
  passwordAuth: boolean;
  emailDeliveryAvailable: boolean;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setSubmittedMessage("");
    const emailErr = validateEmailInput(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          body.error ||
            "Unable to start a password reset right now. Retry shortly.",
        );
        return;
      }
      setSubmittedMessage(
        body.message ||
          "If an active workspace account matches that email address, a password reset link has been sent.",
      );
    } catch {
      setError("Network error while reaching the recovery service. Retry shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`auth-card ${styles.formCard}`}>
      <h1 id="forgot-heading">Reset your password</h1>
      <p className={styles.subtitle}>
        Enter the email address associated with your Cairn workspace password to
        receive a single-use recovery link.
      </p>

      {!passwordAuth ? (
        <div className="inline-alert" role="alert">
          Email and password authentication is disabled on this deployment. Sign
          in with your configured OAuth provider instead.
        </div>
      ) : (
        <>
          {!emailDeliveryAvailable && (
            <div className={styles.infoBanner} role="status">
              <strong>Outbound email delivery is not configured</strong> on this
              deployment. Password reset links require{" "}
              <code>CAIRN_EMAIL_PROVIDER</code> and SMTP settings configured by
              your administrator.
            </div>
          )}

          {submittedMessage ? (
            <div className={styles.statusNotice} role="status">
              <strong>Check your inbox</strong>
              {submittedMessage}
            </div>
          ) : (
            <form className="auth-form" onSubmit={onSubmit} noValidate>
              <div className="auth-field">
                <label htmlFor="forgot-email">Work email</label>
                <div className="auth-input-wrap">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    id="forgot-email"
                    type="email"
                    name="email"
                    required
                    autoComplete="email"
                    maxLength={254}
                    placeholder="you@organization.dev"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <p className={styles.helperText}>
                  Reset links expire after 60 minutes and sign out all active
                  sessions when completed.
                </p>
              </div>

              {error && (
                <p className="inline-alert" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="button primary-button auth-submit"
                disabled={busy}
              >
                {busy ? "Sending reset link…" : "Send reset link"}
              </button>
            </form>
          )}
        </>
      )}

      <Link className={styles.secondaryAction} href="/sign-in">
        <ArrowLeft size={15} aria-hidden="true" />
        Back to sign in
      </Link>
    </div>
  );
}
