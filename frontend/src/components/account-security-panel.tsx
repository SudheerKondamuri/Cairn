"use client";
import { useState } from "react";
import type { Account, Capabilities } from "@/lib/auth";
import {
  validateEmailInput,
  validateMfaOrRecoveryCode,
  validatePasswordConfirmation,
  validateTotpCode,
} from "@/lib/auth-validation";

type MfaEnrollmentDraft = {
  secret: string;
  otpauth_uri: string;
  digits: number;
  period: number;
};

export function AccountSecurityPanel({
  account,
  capabilities,
  onSessionsChanged,
}: {
  account: Account;
  capabilities: Capabilities;
  onSessionsChanged?: () => void;
}) {
  const isLocal = !!(account.local || account.allowance?.unlimited);
  const passwordAuth = capabilities.features.password_auth !== false;
  const emailDeliveryAvailable =
    capabilities.dependencies.email_delivery === "available";

  const [email, setEmail] = useState(account.email || "");
  const [hasPassword, setHasPassword] = useState(Boolean(account.has_password));
  const [emailVerified] = useState(Boolean(account.email_verified));
  const [mfaEnabled, setMfaEnabled] = useState(Boolean(account.mfa_enabled));
  const [recoveryRemaining, setRecoveryRemaining] = useState(
    account.recovery_codes_remaining ?? 0,
  );

  // Email verification resend state
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState("");
  const [verifyErr, setVerifyErr] = useState("");

  // Password change / setup state
  const [pwEmail, setPwEmail] = useState(account.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");

  // MFA enrollment / management state
  const [enrollDraft, setEnrollDraft] = useState<MfaEnrollmentDraft | null>(
    null,
  );
  const [enrollCode, setEnrollCode] = useState("");
  const [freshCodes, setFreshCodes] = useState<string[]>([]);
  const [mfaActionMode, setMfaActionMode] = useState<
    null | "disable" | "rotate"
  >(null);
  const [mfaConfirmPassword, setMfaConfirmPassword] = useState("");
  const [mfaConfirmCode, setMfaConfirmCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaMsg, setMfaMsg] = useState("");
  const [mfaErr, setMfaErr] = useState("");
  const [copiedNote, setCopiedNote] = useState("");

  if (isLocal) {
    return (
      <section className="setting-section" aria-labelledby="settings-security">
        <h2 id="settings-security">Account security</h2>
        <p>
          Local single-owner mode authenticates via the local process boundary
          and does not use workspace passwords, email verification, or
          two-factor authentication.
        </p>
      </section>
    );
  }

  async function resendVerification() {
    if (verifyBusy) return;
    setVerifyBusy(true);
    setVerifyMsg("");
    setVerifyErr("");
    try {
      const res = await fetch("/api/workspace/account/verify-email/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVerifyErr(
          body.error || "Unable to send a verification email right now.",
        );
        return;
      }
      if (body.already_verified) {
        setVerifyMsg("Your email address is already verified.");
      } else {
        setVerifyMsg(
          `Verification link sent to ${email}. Check your inbox and open the link within 24 hours.`,
        );
      }
    } catch {
      setVerifyErr("Network error while requesting a verification email.");
    } finally {
      setVerifyBusy(false);
    }
  }

  async function submitPasswordUpdate(event: React.FormEvent) {
    event.preventDefault();
    if (pwBusy) return;
    setPwMsg("");
    setPwErr("");
    if (!hasPassword) {
      const emailErr = validateEmailInput(pwEmail);
      if (emailErr) {
        setPwErr(emailErr);
        return;
      }
    } else if (!currentPassword) {
      setPwErr("Enter your current password.");
      return;
    }
    const pwError = validatePasswordConfirmation(newPassword, confirmPassword);
    if (pwError) {
      setPwErr(pwError);
      return;
    }

    setPwBusy(true);
    try {
      const res = await fetch("/api/workspace/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          email: hasPassword ? undefined : pwEmail.trim(),
          revoke_other_sessions: revokeOthers,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwErr(body.error || "Unable to update your password.");
        return;
      }
      setHasPassword(true);
      if (body.email) setEmail(String(body.email));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const revoked = Number(body.revoked_other_sessions || 0);
      setPwMsg(
        body.created_credential
          ? `Workspace password set for ${body.email}.${body.verification_email_sent ? " A verification email was sent." : ""}`
          : `Password updated.${revoked > 0 ? ` Signed out ${revoked} other ${revoked === 1 ? "session" : "sessions"}.` : ""}`,
      );
      if (revoked > 0) onSessionsChanged?.();
    } catch {
      setPwErr("Network error while updating your password.");
    } finally {
      setPwBusy(false);
    }
  }

  async function startMfaEnrollment() {
    if (mfaBusy) return;
    setMfaBusy(true);
    setMfaMsg("");
    setMfaErr("");
    setFreshCodes([]);
    try {
      const res = await fetch("/api/workspace/account/mfa/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.secret) {
        setMfaErr(
          body.error || "Unable to start two-factor authentication setup.",
        );
        return;
      }
      setEnrollDraft(body as MfaEnrollmentDraft);
      setEnrollCode("");
    } catch {
      setMfaErr("Network error while starting two-factor setup.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function confirmMfaEnrollment(event: React.FormEvent) {
    event.preventDefault();
    if (mfaBusy) return;
    setMfaErr("");
    setMfaMsg("");
    const codeErr = validateTotpCode(enrollCode);
    if (codeErr) {
      setMfaErr(codeErr);
      return;
    }
    setMfaBusy(true);
    try {
      const res = await fetch("/api/workspace/account/mfa/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: enrollCode.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMfaErr(body.error || "Verification code was not accepted.");
        return;
      }
      setMfaEnabled(true);
      setEnrollDraft(null);
      setEnrollCode("");
      const codes = Array.isArray(body.recovery_codes)
        ? body.recovery_codes.map(String)
        : [];
      setFreshCodes(codes);
      setRecoveryRemaining(
        typeof body.recovery_codes_remaining === "number"
          ? body.recovery_codes_remaining
          : codes.length,
      );
      setMfaMsg(
        "Two-factor authentication is now enabled. Store your recovery codes in a safe place—they are shown only once.",
      );
    } catch {
      setMfaErr("Network error while confirming two-factor setup.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function submitMfaManagementAction(event: React.FormEvent) {
    event.preventDefault();
    if (mfaBusy || !mfaActionMode) return;
    setMfaErr("");
    setMfaMsg("");
    if (!mfaConfirmPassword && !mfaConfirmCode.trim()) {
      setMfaErr(
        "Enter either your current password or an active authenticator/recovery code to confirm.",
      );
      return;
    }
    if (mfaConfirmCode.trim()) {
      const codeErr = validateMfaOrRecoveryCode(mfaConfirmCode);
      if (codeErr) {
        setMfaErr(codeErr);
        return;
      }
    }
    setMfaBusy(true);
    try {
      const endpoint =
        mfaActionMode === "disable"
          ? "/api/workspace/account/mfa/disable"
          : "/api/workspace/account/mfa/recovery-codes";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: mfaConfirmPassword || undefined,
          code: mfaConfirmCode.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMfaErr(
          body.error || "Unable to complete two-factor security change.",
        );
        return;
      }
      if (mfaActionMode === "disable") {
        setMfaEnabled(false);
        setRecoveryRemaining(0);
        setFreshCodes([]);
        setMfaMsg("Two-factor authentication was disabled on this account.");
      } else {
        const codes = Array.isArray(body.recovery_codes)
          ? body.recovery_codes.map(String)
          : [];
        setFreshCodes(codes);
        setRecoveryRemaining(codes.length);
        setMfaMsg(
          "Previous recovery codes were invalidated and replaced with the new set below.",
        );
      }
      setMfaActionMode(null);
      setMfaConfirmPassword("");
      setMfaConfirmCode("");
    } catch {
      setMfaErr("Network error while updating two-factor settings.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(`${label} copied to clipboard.`);
    } catch {
      setCopiedNote("Copy unavailable in this browser context.");
    }
  }

  function downloadRecoveryCodes() {
    if (!freshCodes.length) return;
    const content = [
      "Cairn Workspace Two-Factor Recovery Codes",
      `Account: ${account.account_id}`,
      "Each code can be used once if you lose access to your authenticator app.",
      "",
      ...freshCodes,
      "",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cairn-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="setting-section" aria-labelledby="settings-security">
      <h2 id="settings-security">Account security</h2>
      <p>
        Manage email verification, your workspace password, and optional
        authenticator-app two-factor authentication without affecting your
        projects or historical audit records.
      </p>

      <dl className="capability-list">
        <div>
          <dt>Primary email</dt>
          <dd>{email || "No email credential attached"}</dd>
        </div>
        <div>
          <dt>Email verification</dt>
          <dd>
            <span
              className={
                emailVerified
                  ? "status-pill is-ok"
                  : email
                    ? "status-pill is-warn"
                    : "status-pill is-muted"
              }
            >
              {emailVerified
                ? "Verified"
                : email
                  ? "Not yet verified"
                  : "Not set"}
            </span>
          </dd>
        </div>
        <div>
          <dt>Outbound email delivery</dt>
          <dd>
            <span
              className={
                emailDeliveryAvailable
                  ? "status-pill is-ok"
                  : "status-pill is-muted"
              }
            >
              {emailDeliveryAvailable
                ? "Available"
                : "Not configured on this deployment"}
            </span>
          </dd>
        </div>
        <div>
          <dt>Two-factor authentication</dt>
          <dd>
            <span
              className={
                mfaEnabled ? "status-pill is-ok" : "status-pill is-muted"
              }
            >
              {mfaEnabled
                ? `Enabled (${recoveryRemaining} recovery ${recoveryRemaining === 1 ? "code" : "codes"} left)`
                : "Not enabled"}
            </span>
          </dd>
        </div>
      </dl>

      {email && !emailVerified && (
        <div className="security-subsection">
          <h3>Verify your email address</h3>
          <p className="field-hint">
            {emailDeliveryAvailable
              ? "Send a single-use verification link to confirm ownership of your email address."
              : "Outbound email delivery is not configured on this deployment. Ask your administrator to configure CAIRN_EMAIL_PROVIDER before requesting verification emails."}
          </p>
          <div className="entry-actions">
            <button
              type="button"
              className="subtle-button"
              disabled={verifyBusy || !emailDeliveryAvailable}
              onClick={() => void resendVerification()}
            >
              {verifyBusy ? "Sending…" : "Resend verification email"}
            </button>
          </div>
          {verifyMsg && (
            <p className="notice" role="status">
              {verifyMsg}
            </p>
          )}
          {verifyErr && (
            <p className="inline-alert" role="alert">
              {verifyErr}
            </p>
          )}
        </div>
      )}

      {passwordAuth && (
        <div className="security-subsection">
          <h3>
            {hasPassword ? "Change workspace password" : "Set workspace password"}
          </h3>
          <p className="field-hint">
            {hasPassword
              ? "Use at least 10 characters with letters and a number/symbol, or a 14+ character passphrase."
              : "Attach an email and password to this account alongside your linked OAuth sign-in."}
          </p>
          <form className="security-form" onSubmit={submitPasswordUpdate} noValidate>
            {!hasPassword ? (
              <label htmlFor="sec-pw-email">
                Work email
                <input
                  id="sec-pw-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={pwEmail}
                  onChange={(e) => setPwEmail(e.target.value)}
                  placeholder="you@organization.dev"
                />
              </label>
            ) : (
              <label htmlFor="sec-pw-current">
                Current password
                <input
                  id="sec-pw-current"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
            )}
            <div className="security-form-row">
              <label htmlFor="sec-pw-new">
                New password
                <input
                  id="sec-pw-new"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <label htmlFor="sec-pw-confirm">
                Confirm new password
                <input
                  id="sec-pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>
            </div>
            {hasPassword && (
              <label className="checkbox-inline-filter" style={{ padding: 0 }}>
                <input
                  type="checkbox"
                  checked={revokeOthers}
                  onChange={(e) => setRevokeOthers(e.target.checked)}
                />
                Sign out all other active sessions after changing password
              </label>
            )}
            <div className="entry-actions">
              <button
                type="submit"
                className="subtle-button"
                disabled={pwBusy}
              >
                {pwBusy
                  ? "Saving…"
                  : hasPassword
                    ? "Update password"
                    : "Set workspace password"}
              </button>
            </div>
          </form>
          {pwMsg && (
            <p className="notice" role="status">
              {pwMsg}
            </p>
          )}
          {pwErr && (
            <p className="inline-alert" role="alert">
              {pwErr}
            </p>
          )}
        </div>
      )}

      <div className="security-subsection">
        <h3>Two-factor authentication (TOTP)</h3>
        <p className="field-hint">
          Protect email/password sign-ins with time-based 6-digit codes from any
          standard authenticator app (1Password, Bitwarden, Google
          Authenticator, Authy) plus single-use recovery codes.
        </p>

        {!mfaEnabled && !enrollDraft && (
          <div className="entry-actions">
            <button
              type="button"
              className="subtle-button"
              disabled={mfaBusy}
              onClick={() => void startMfaEnrollment()}
            >
              {mfaBusy
                ? "Preparing setup…"
                : "Enable two-factor authentication"}
            </button>
          </div>
        )}

        {enrollDraft && (
          <div className="mfa-setup-card">
            <p>
              Add a new TOTP account in your authenticator app using the setup
              key below, then enter the current 6-digit code to activate
              protection.
            </p>
            <div className="mfa-secret-row">
              <div>
                <span className="mfa-field-label">Manual setup key (Base32)</span>
                <code className="font-mono mfa-secret-code">
                  {enrollDraft.secret}
                </code>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => void copyText(enrollDraft.secret, "Setup key")}
              >
                Copy key
              </button>
            </div>
            <details className="mfa-uri-details">
              <summary>Show otpauth:// provisioning URI</summary>
              <code className="font-mono mfa-uri-code">
                {enrollDraft.otpauth_uri}
              </code>
            </details>
            <form
              className="security-form"
              onSubmit={confirmMfaEnrollment}
              noValidate
            >
              <label htmlFor="mfa-enroll-code">
                6-digit verification code
                <input
                  id="mfa-enroll-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={10}
                  placeholder="123456"
                  value={enrollCode}
                  onChange={(e) => setEnrollCode(e.target.value)}
                />
              </label>
              <div className="entry-actions">
                <button
                  type="submit"
                  className="button primary-button"
                  disabled={mfaBusy}
                >
                  {mfaBusy ? "Verifying…" : "Activate two-factor authentication"}
                </button>
                <button
                  type="button"
                  className="text-button"
                  disabled={mfaBusy}
                  onClick={() => {
                    setEnrollDraft(null);
                    setEnrollCode("");
                    setMfaErr("");
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {mfaEnabled && !mfaActionMode && (
          <div className="entry-actions">
            <button
              type="button"
              className="subtle-button"
              disabled={mfaBusy}
              onClick={() => {
                setMfaActionMode("rotate");
                setMfaErr("");
                setMfaMsg("");
              }}
            >
              Regenerate recovery codes
            </button>
            <button
              type="button"
              className="subtle-button"
              disabled={mfaBusy}
              onClick={() => {
                setMfaActionMode("disable");
                setMfaErr("");
                setMfaMsg("");
              }}
            >
              Disable two-factor authentication
            </button>
          </div>
        )}

        {mfaActionMode && (
          <form
            className="mfa-setup-card security-form"
            onSubmit={submitMfaManagementAction}
            noValidate
          >
            <strong>
              {mfaActionMode === "disable"
                ? "Confirm disabling two-factor authentication"
                : "Confirm regenerating recovery codes"}
            </strong>
            <p className="field-hint">
              Verify with either your current workspace password or a valid
              authenticator/recovery code.
            </p>
            <div className="security-form-row">
              {hasPassword && (
                <label htmlFor="mfa-reconfirm-pw">
                  Current password
                  <input
                    id="mfa-reconfirm-pw"
                    type="password"
                    autoComplete="current-password"
                    value={mfaConfirmPassword}
                    onChange={(e) => setMfaConfirmPassword(e.target.value)}
                  />
                </label>
              )}
              <label htmlFor="mfa-reconfirm-code">
                Authenticator or recovery code
                <input
                  id="mfa-reconfirm-code"
                  type="text"
                  autoComplete="one-time-code"
                  maxLength={16}
                  placeholder="123456 or XXXX-XXXX"
                  value={mfaConfirmCode}
                  onChange={(e) => setMfaConfirmCode(e.target.value)}
                />
              </label>
            </div>
            <div className="entry-actions">
              <button
                type="submit"
                className="button primary-button"
                disabled={mfaBusy}
              >
                {mfaBusy
                  ? "Confirming…"
                  : mfaActionMode === "disable"
                    ? "Disable two-factor"
                    : "Generate new recovery codes"}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={mfaBusy}
                onClick={() => {
                  setMfaActionMode(null);
                  setMfaConfirmPassword("");
                  setMfaConfirmCode("");
                  setMfaErr("");
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {freshCodes.length > 0 && (
          <div className="recovery-codes-box" role="region" aria-label="One-time recovery codes">
            <strong>Save your one-time recovery codes</strong>
            <p className="field-hint">
              These codes are displayed once. Store them in your password
              manager before leaving this page.
            </p>
            <ul className="recovery-codes-grid">
              {freshCodes.map((code) => (
                <li key={code}>
                  <code className="font-mono">{code}</code>
                </li>
              ))}
            </ul>
            <div className="entry-actions">
              <button
                type="button"
                className="subtle-button"
                onClick={() =>
                  void copyText(freshCodes.join("\n"), "Recovery codes")
                }
              >
                Copy all codes
              </button>
              <button
                type="button"
                className="subtle-button"
                onClick={downloadRecoveryCodes}
              >
                Download .txt
              </button>
            </div>
          </div>
        )}

        {copiedNote && (
          <p className="field-hint" role="status">
            {copiedNote}
          </p>
        )}
        {mfaMsg && (
          <p className="notice" role="status">
            {mfaMsg}
          </p>
        )}
        {mfaErr && (
          <p className="inline-alert" role="alert">
            {mfaErr}
          </p>
        )}
      </div>
    </section>
  );
}
