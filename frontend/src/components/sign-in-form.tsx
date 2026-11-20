"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, UserCheck } from "lucide-react";

export function SignInForm({
  returnTo,
  passwordAuth,
  providers,
}: {
  returnTo: string;
  passwordAuth: boolean;
  providers: Array<[string, boolean]>;
}) {
  const router = useRouter();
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
      setError("Network error while reaching the sign-in service. Retry shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-card">
      {passwordAuth && (
        <>
          <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`auth-mode-tab ${mode === "login" ? "is-active" : ""}`}
              onClick={() => {
                setMode("login");
                setError("");
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`auth-mode-tab ${mode === "register" ? "is-active" : ""}`}
              onClick={() => {
                setMode("register");
                setError("");
              }}
            >
              Create account
            </button>
          </div>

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
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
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
            </div>

            {error && (
              <p className="inline-alert" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="button primary-button auth-submit" disabled={busy}>
              {busy
                ? mode === "register"
                  ? "Creating workspace…"
                  : "Signing in…"
                : mode === "register"
                  ? "Create workspace account"
                  : "Sign in to workspace"}
            </button>
          </form>
        </>
      )}

      {providers.length > 0 && (
        <>
          {passwordAuth && (
            <div className="auth-divider">
              <span>Or continue with identity provider</span>
            </div>
          )}
          <div className="auth-oauth-stack">
            {providers.map(([provider]) => {
              const href =
                returnTo !== "/operator"
                  ? `/api/auth/${provider}?returnTo=${encodeURIComponent(returnTo)}`
                  : `/api/auth/${provider}`;
              return (
                <a className="subtle-button auth-oauth-btn" href={href} key={provider}>
                  Continue with {provider === "github" ? "GitHub" : "Google"}
                </a>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

