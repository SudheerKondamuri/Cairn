"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "@/app/sign-in/sign-in.module.css";
import { ArrowRight, Eye, EyeOff, Lock, Mail, UserCheck } from "lucide-react";

export function SignInForm({
  returnTo,
  passwordAuth,
  providers,
  entryError,
}: {
  returnTo: string;
  passwordAuth: boolean;
  providers: { github: boolean; google: boolean };
  entryError: string;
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (mode === "register" && password.length < 8) {
      setError("Use at least 8 characters for your workspace password.");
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
            <form className="auth-form" onSubmit={onSubmit}>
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
                <label htmlFor="auth-password">Password</label>
                <div className="auth-input-wrap">
                  <Lock size={16} aria-hidden="true" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    required
                    minLength={mode === "register" ? 8 : 1}
                    maxLength={128}
                    autoComplete={
                      mode === "register" ? "new-password" : "current-password"
                    }
                    placeholder={
                      mode === "register"
                        ? "At least 8 characters"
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
      {unavailable && (passwordAuth || oauthProviders.length > 0) && (
        <p className={styles.providerNote}>
          {unavailable} sign-in is unavailable on this deployment.
        </p>
      )}
    </div>
  );
}
