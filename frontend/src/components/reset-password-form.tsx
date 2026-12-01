"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Lock } from "lucide-react";
import styles from "@/app/sign-in/sign-in.module.css";
import {
  validateOpaqueTokenFormat,
  validatePasswordConfirmation,
} from "@/lib/auth-validation";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const tokenValid = validateOpaqueTokenFormat(token);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const validationErr = validatePasswordConfirmation(password, confirm);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim(), password }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          body.error ||
            "This password reset link is invalid or has expired. Request a new link.",
        );
        return;
      }
      router.replace("/sign-in?reset=1");
      router.refresh();
    } catch {
      setError("Network error while updating password. Retry shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`auth-card ${styles.formCard}`}>
      <h1 id="reset-heading">Choose a new password</h1>
      <p className={styles.subtitle}>
        Setting a new password immediately signs out all existing sessions on
        this account.
      </p>

      {!tokenValid ? (
        <div className="inline-alert" role="alert">
          This password reset link is missing or malformed. Request a fresh link
          to recover your account.
        </div>
      ) : (
        <form className="auth-form" onSubmit={onSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="reset-password">New password</label>
            <div className="auth-input-wrap">
              <Lock size={16} aria-hidden="true" />
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                name="password"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                placeholder="At least 10 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="auth-pw-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className={styles.helperText}>
              Use 10+ characters with letters and a number/symbol, or a 14+
              character passphrase.
            </p>
          </div>

          <div className="auth-field">
            <label htmlFor="reset-confirm">Confirm new password</label>
            <div className="auth-input-wrap">
              <Lock size={16} aria-hidden="true" />
              <input
                id="reset-confirm"
                type={showPassword ? "text" : "password"}
                name="confirm"
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
                placeholder="Re-enter your new password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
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
            {busy ? "Updating password…" : "Update password"}
          </button>
        </form>
      )}

      <Link className={styles.secondaryAction} href="/forgot-password">
        Request a new reset link
      </Link>
      <Link className={styles.secondaryAction} href="/sign-in">
        <ArrowLeft size={15} aria-hidden="true" />
        Back to sign in
      </Link>
    </div>
  );
}
