"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "@/app/sign-in/sign-in.module.css";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  validateEmailInput,
  validateMfaOrRecoveryCode,
  validatePasswordStrength,
} from "@/lib/auth-validation";

export function SignInForm({
  returnTo,
  passwordAuth,
  providers,
  entryError,
  entryNotice = "",
}: {
  returnTo: string;
  passwordAuth: boolean;
  providers: { github: boolean; google: boolean };
  entryError: string;
  entryNotice?: string;
}) {
  const router = useRouter();
  const oauthProviders = (["github", "google"] as const).filter(
    (provider) => providers[provider],
  );
  const unavailable = [
    !providers.github && "GitHub",
    !providers.google && "Google",
  ]
    .filter(Boolean)
    .join(" and ");

  const [mode, setMode] = useState<"login" | "register">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [challengeToken, setChallengeToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const emailError = validateEmailInput(email);
    if (emailError) {
      setError(emailError);
      return;
    }
    if (mode === "register") {
      const pwError = validatePasswordStrength(password);
      if (pwError) {
        setError(pwError);
        return;
      }
    } else if (!password) {
      setError("Enter your password.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          email: email.trim(),
          password,
          displayName: displayName.trim(),
          returnTo,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(body.error || "Unable to complete authentication.");
        return;
      }
      if (body.mfa_required && body.challenge_token) {
        setChallengeToken(String(body.challenge_token));
        setMfaCode("");
        setPassword("");
        setShowPassword(false);
        return;
      }
      router.replace(body.redirectTo || returnTo);
      router.refresh();
    } catch {
      setError(
        "Network error while reaching the sign-in service. Retry shortly.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onVerifyMfa(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const codeError = validateMfaOrRecoveryCode(mfaCode);
    if (codeError) {
      setError(codeError);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "mfa_verify",
          challengeToken,
          code: mfaCode.trim(),
          returnTo,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (
          body.code === "mfa_challenge_locked" ||
          body.code === "invalid_or_expired_token"
        ) {
          setChallengeToken("");
          setMfaCode("");
        }
        setError(
          body.error || "Verification code was not accepted. Try again.",
        );
        return;
      }
      router.replace(body.redirectTo || returnTo);
      router.refresh();
    } catch {
      setError(
        "Network error while verifying two-factor code. Retry shortly.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (challengeToken) {
    return (
      <div className={`auth-card ${styles.formCard}`}>
        <h1 id="signin-heading">Two-factor verification</h1>
        <p className={styles.subtitle}>
          Enter the 6-digit code from your authenticator app or an unused
          recovery code for <strong>{email.trim().toLowerCase()}</strong>.
        </p>

        <form className="auth-form" onSubmit={onVerifyMfa}>
          <div className="auth-field">
            <label htmlFor="auth-mfa-code">
              Authenticator or recovery code
            </label>
            <div className="auth-input-wrap">
              <ShieldCheck size={16} aria-hidden="true" />
              <input
                id="auth-mfa-code"
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                required
                maxLength={16}
                placeholder="123456 or XXXX-XXXX"
                className={styles.codeInput}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
              />
            </div>
            <p className={styles.helperText}>
              Each recovery code can be used once if you lose access to your
              authenticator app.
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
            {busy ? "Verifying…" : "Verify and sign in"}
          </button>

          <button
            type="button"
            className={styles.secondaryAction}
            disabled={busy}
            onClick={() => {
              setChallengeToken("");
              setMfaCode("");
              setError("");
            }}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Use a different account
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className={`auth-card ${styles.formCard}`}>
      <h1 id="signin-heading">
        {mode === "login" ? "Sign in to Cairn" : "Create your account"}
      </h1>
      <p className={styles.subtitle}>
        {mode === "register"
          ? "Create a private workspace for your security reviews."
          : returnTo.startsWith("/workspace/audits/new")
            ? "Sign in to audit a repository."
            : returnTo.startsWith("/workspace/verifications/new")
              ? "Sign in to verify a reported finding."
              : "Open your private security workspace."}
      </p>
      {entryNotice && (
        <div className={styles.statusNotice} role="status">
          {entryNotice}
        </div>
      )}
      {entryError && (
        <p className="inline-alert" role="alert">
          {entryError}
        </p>
      )}
      {oauthProviders.length > 0 && (
        <div className={styles.providers}>
          {oauthProviders.map((provider) => {
            const href =
              "/api/auth/" +
              provider +
              (returnTo === "/workspace"
                ? ""
                : "?returnTo=" + encodeURIComponent(returnTo));
            return (
              <a key={provider} href={href}>
                Continue with {provider === "github" ? "GitHub" : "Google"}
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            );
          })}
        </div>
      )}
      {!passwordAuth && !providers.google && !providers.github && (
        <p>
          No sign-in methods are configured for this deployment. Contact the
          workspace administrator.
        </p>
      )}
      {passwordAuth && (
        <>
          {oauthProviders.length > 0 && (
            <div className={styles.divider}>or use email</div>
          )}
          <div
            className={styles.tabs}
            role="tablist"
            aria-label="Email authentication"
          >
            {(["login", "register"] as const).map((value, index) => (
              <button
                key={value}
                id={"auth-tab-" + value}
                aria-controls="credentials-panel"
                type="button"
                role="tab"
                aria-selected={mode === value}
                tabIndex={mode === value ? 0 : -1}
                disabled={busy}
                onClick={() => {
                  if (mode !== value) {
                    setMode(value);
                    setError("");
                    setPassword("");
                    setShowPassword(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                  )
                    return;
                  e.preventDefault();
                  const next =
                    e.key === "Home" ? 0 : e.key === "End" ? 1 : 1 - index;
                  const tab =
                    e.currentTarget.parentElement?.querySelectorAll("button")[
                      next
                    ];
                  tab?.focus();
                  tab?.click();
                }}
              >
                {value === "login" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>
          <div
            id="credentials-panel"
            role="tabpanel"
            aria-labelledby={"auth-tab-" + mode}
          >
            <form className="auth-form" onSubmit={onSubmit} noValidate>
              {mode === "register" && (
                <div className="auth-field">
                  <label htmlFor="auth-display-name">Full name or handle</label>
                  <div className="auth-input-wrap">
                    <UserCheck size={16} aria-hidden="true" />
                    <input
                      id="auth-display-name"
                      type="text"
                      name="name"
                      autoComplete="name"
                      maxLength={80}
                      placeholder="Alex Rivera"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="auth-field">
                <label htmlFor="auth-email">Work email</label>
                <div className="auth-input-wrap">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    id="auth-email"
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
              </div>

              <div className="auth-field">
                <div className={styles.auxRow}>
                  <label htmlFor="auth-password">Password</label>
                  {mode === "login" && (
                    <Link className={styles.auxLink} href="/forgot-password">
                      Forgot password?
                    </Link>
                  )}
                </div>
                <div className="auth-input-wrap">
                  <Lock size={16} aria-hidden="true" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    required
                    minLength={mode === "register" ? 10 : 1}
                    maxLength={128}
                    autoComplete={
                      mode === "register" ? "new-password" : "current-password"
                    }
                    placeholder={
                      mode === "register"
                        ? "At least 10 characters"
                        : "Enter your password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="auth-pw-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {mode === "register" && (
                  <p className={styles.helperText}>
                    Use 10+ characters with letters and a number/symbol, or a
                    14+ character passphrase.
                  </p>
                )}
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
                {busy
                  ? mode === "register"
                    ? "Creating workspace…"
                    : "Signing in…"
                  : mode === "register"
                    ? "Create workspace account"
                    : "Sign in to workspace"}
              </button>
            </form>
          </div>
        </>
      )}
      {((unavailable && (passwordAuth || oauthProviders.length > 0)) ||
        passwordAuth) && (
        <div className={styles.providerNote}>
          {unavailable && (passwordAuth || oauthProviders.length > 0) && (
            <p>{unavailable} sign-in is unavailable on this deployment.</p>
          )}
          {passwordAuth && (
            <p>
              <KeyRound
                size={13}
                aria-hidden="true"
                className={styles.inlineIcon}
              />
              Optional authenticator-app two-factor authentication can be enabled
              in Settings after sign-in.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
