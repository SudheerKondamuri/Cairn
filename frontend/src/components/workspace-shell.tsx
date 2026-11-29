"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ChevronDown,
  Menu,
  Plus,
  Shield,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import type { Account, Capabilities } from "@/lib/auth";
import { ThemeToggle } from "./account-controls";
import { Wordmark } from "./brand";

type SessionState = {
  authenticated: boolean;
  account: Account | null;
  capabilities: Capabilities | null;
  local: boolean;
};

const WorkspaceContext = createContext<SessionState>({
  authenticated: false,
  account: null,
  capabilities: null,
  local: false,
});

export function useWorkspaceSession() {
  return useContext(WorkspaceContext);
}

function allowanceSummary(account: Account | null, local: boolean): string {
  if (!account) return "";
  if (local || account.local || account.allowance?.unlimited) {
    return "Local workspace · unlimited runs";
  }
  const { remaining, limit } = account.allowance || {};
  if (typeof remaining === "number" && typeof limit === "number") {
    return `${remaining} of ${limit} runs available`;
  }
  return "Account active";
}

function buildBreadcrumbs(
  path: string,
  isOperator: boolean,
): Array<{ href: string | null; label: string; mono?: boolean }> {
  if (path === "/workspace" || path === "/") return [];
  if (path === "/workspace/activity") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Activity" },
    ];
  }
  if (path === "/workspace/projects") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Projects" },
    ];
  }
  if (path.startsWith("/workspace/projects/")) {
    const id = path.replace("/workspace/projects/", "");
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/projects", label: "Projects" },
      { href: null, label: id, mono: true },
    ];
  }
  if (path === "/workspace/settings") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Settings" },
    ];
  }
  if (path === "/workspace/audits") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Audits" },
    ];
  }
  if (path === "/workspace/audits/new") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/audits", label: "Audits" },
      { href: null, label: "Audit a repository" },
    ];
  }
  if (path.startsWith("/workspace/audits/")) {
    const id = path.replace("/workspace/audits/", "");
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/audits", label: "Audits" },
      { href: null, label: id, mono: true },
    ];
  }
  if (path === "/workspace/verifications") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Verifications" },
    ];
  }
  if (path === "/workspace/verifications/new") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/verifications", label: "Verifications" },
      { href: null, label: "Verify a finding" },
    ];
  }
  if (path.startsWith("/workspace/verifications/")) {
    const id = path.replace("/workspace/verifications/", "");
    return [
      { href: "/workspace", label: "Workspace" },
      { href: "/workspace/verifications", label: "Verifications" },
      { href: null, label: id, mono: true },
    ];
  }
  if (path === "/workspace/admin") {
    return [
      { href: "/workspace", label: "Workspace" },
      { href: null, label: "Administration" },
    ];
  }
  if (path.startsWith("/examples/")) {
    const slug = path.replace("/examples/", "");
    return [
      { href: "/examples", label: "Examples" },
      { href: null, label: slug, mono: true },
    ];
  }
  if (path === "/examples") {
    return [{ href: null, label: "Examples" }];
  }
  if (path === "/guide") {
    return [{ href: null, label: "Using Cairn" }];
  }
  if (path === "/privacy") {
    return [{ href: null, label: "Privacy & data handling" }];
  }
  if (path === "/sign-in") {
    return [{ href: null, label: "Sign in" }];
  }
  if (path.startsWith("/shared/")) {
    return [{ href: null, label: "Shared report" }];
  }
  return isOperator ? [{ href: "/workspace", label: "Workspace" }] : [];
}

export function WorkspaceShell({
  children,
  operator = false,
  local = false,
  initialAccount = null,
  initialCapabilities = null,
}: {
  children: React.ReactNode;
  operator?: boolean;
  local?: boolean;
  initialAccount?: Account | null;
  initialCapabilities?: Capabilities | null;
}) {
  const path = usePathname();
  const router = useRouter();
  const mobileBtn = useRef<HTMLButtonElement>(null);
  const accountBtn = useRef<HTMLButtonElement>(null);
  const accountWrap = useRef<HTMLDivElement>(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [hasSession, setHasSession] = useState(operator || !!initialAccount);
  const [account, setAccount] = useState<Account | null>(initialAccount);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(
    initialCapabilities || initialAccount?.capabilities || null,
  );

  useEffect(() => {
    let active = true;
    fetch("/api/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setHasSession(!!data.authenticated);
        setAccount(data.account || null);
        setCapabilities(data.capabilities || data.account?.capabilities || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [path]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileBtn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountBtn.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!accountWrap.current?.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [accountOpen]);

  const isOperator = operator || hasSession;
  const isLocal = local || !!account?.local || capabilities?.mode === "local";
  const isAdmin = !!account?.admin;

  const navLinks = isOperator
    ? [
        { href: "/workspace", label: "Workspace" },
        { href: "/workspace/projects", label: "Projects" },
        { href: "/workspace/audits", label: "Audits" },
        { href: "/workspace/verifications", label: "Verifications" },
        { href: "/workspace/activity", label: "Activity" },
        { href: "/examples", label: "Examples" },
      ]
    : [
        { href: "/examples", label: "Examples" },
        { href: "/guide", label: "Using Cairn" },
        { href: "/workspace", label: "Workspace" },
      ];

  const accountBadge = account?.display_name
    ? account.display_name
    : isLocal
      ? "Local owner"
      : account?.identities?.[0]?.startsWith("email:")
        ? account.identities[0].slice(6)
        : account?.identities?.[0] || "Signed in";

  const breadcrumbs = buildBreadcrumbs(path, isOperator);

  async function handleSignOut() {
    setSignOutError("");
    try {
      const response = await fetch("/api/session", { method: "DELETE" });
      if (!response.ok) throw new Error();
      setAccountOpen(false);
      setMobileOpen(false);
      router.replace("/sign-in");
      router.refresh();
    } catch {
      setSignOutError("Sign-out failed. Please try again.");
    }
  }

  return (
    <WorkspaceContext.Provider
      value={{
        authenticated: isOperator,
        account,
        capabilities,
        local: isLocal,
      }}
    >
      <div className="workspace">
        <a className="skip-link" href="#workspace-main">
          Skip to content
        </a>

        <header className="workspace-header">
          <div className="workspace-header-inner">
            <div className="workspace-header-left">
              <Link
                href="/"
                className="workspace-wordmark-link"
                aria-label="Cairn home"
                onClick={() => {
                  setMobileOpen(false);
                  setAccountOpen(false);
                }}
              >
                <Wordmark />
              </Link>
              <nav
                className="workspace-primary-nav"
                aria-label="Workspace navigation"
              >
                {navLinks.map((item) => {
                  const active =
                    item.href === "/workspace"
                      ? path === "/workspace"
                      : path === item.href || path.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="workspace-header-right">
              {isOperator ? (
                <>
                  <Link
                    href="/workspace/audits/new"
                    className="header-quick-cta"
                  >
                    <Plus size={15} aria-hidden="true" />
                    <span>New audit</span>
                  </Link>
                  <div className="account-menu-wrap" ref={accountWrap}>
                    <button
                      ref={accountBtn}
                      type="button"
                      className="account-menu-trigger"
                      aria-label="Account"
                      aria-haspopup="menu"
                      aria-expanded={accountOpen}
                      aria-controls="workspace-account-menu"
                      onClick={() => setAccountOpen((open) => !open)}
                    >
                      <span className={`mode-dot ${isLocal ? "connected" : "operator-dot"}`} aria-hidden="true" />
                      <User size={15} aria-hidden="true" />
                      <span>{isLocal ? "Local workspace" : "Account"}</span>
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                    {accountOpen && (
                      <div
                        id="workspace-account-menu"
                        className="account-menu-panel"
                        role="region"
                        aria-label="Account menu"
                      >
                        {account && (
                          <div className="account-menu-meta">
                            <strong>{allowanceSummary(account, isLocal)}</strong>
                            <span>{accountBadge}</span>
                          </div>
                        )}
                      <div className="account-menu-links">
                        <Link
                          className="account-menu-item"
                          href="/workspace/settings"
                          onClick={() => setAccountOpen(false)}
                        >
                          <SlidersHorizontal size={15} aria-hidden="true" />
                          Connections &amp; settings
                        </Link>
                        <Link
                          className="account-menu-item"
                          href="/guide"
                          onClick={() => setAccountOpen(false)}
                        >
                          Using Cairn
                        </Link>
                        <Link
                          className="account-menu-item"
                          href="/examples"
                          onClick={() => setAccountOpen(false)}
                        >
                          Recorded examples
                        </Link>
                        {isAdmin && (
                          <Link
                            className="account-menu-item"
                            href="/workspace/admin"
                            onClick={() => setAccountOpen(false)}
                          >
                            <Shield size={15} aria-hidden="true" />
                            Administration
                          </Link>
                        )}
                      </div>
                      <div className="account-menu-footer">
                        <ThemeToggle />
                        {isOperator && !isLocal && (
                          <button
                            type="button"
                            className="account-menu-item account-signout"
                            onClick={handleSignOut}
                          >
                            Sign out
                          </button>
                        )}
                      </div>
                      {signOutError && (
                        <p className="account-menu-error" role="alert">
                          {signOutError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
                </>
              ) : (
                <div className="workspace-public-actions">
                  <ThemeToggle />
                  {path !== "/sign-in" && (
                    <Link
                      href="/sign-in"
                      className="subtle-button header-signin-link"
                    >
                      Sign in
                    </Link>
                  )}
                </div>
              )}

              <button
                ref={mobileBtn}
                type="button"
                className="workspace-menu icon-button"
                aria-label={
                  mobileOpen
                    ? "Close workspace navigation"
                    : "Open workspace navigation"
                }
                aria-expanded={mobileOpen}
                aria-controls="workspace-mobile-drawer"
                onClick={() => setMobileOpen((open) => !open)}
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          <div
            id="workspace-mobile-drawer"
            className={`workspace-mobile-drawer ${mobileOpen ? "is-open" : ""}`}
            hidden={!mobileOpen}
          >
            <nav aria-label="Mobile workspace navigation">
              {navLinks.map((item) => {
                const active =
                  item.href === "/workspace"
                    ? path === "/workspace"
                    : path === item.href || path.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    {item.label}
                  </Link>
                );
              })}
              {isOperator && (
                <>
                  <Link
                    href="/workspace/audits/new"
                    aria-current={path === "/workspace/audits/new" ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    + Audit a repository
                  </Link>
                  <Link
                    href="/workspace/verifications/new"
                    aria-current={path === "/workspace/verifications/new" ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    + Verify a finding
                  </Link>
                  <Link
                    href="/workspace/settings"
                    aria-current={path === "/workspace/settings" ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    Connections &amp; settings
                  </Link>
                  <Link href="/guide" onClick={() => setMobileOpen(false)}>
                    Using Cairn
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/workspace/admin"
                      aria-current={path === "/workspace/admin" ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                    >
                      Administration
                    </Link>
                  )}
                </>
              )}
            </nav>
            <div className="workspace-mobile-utilities">
              {account && (
                <p className="workspace-mobile-usage">
                  {allowanceSummary(account, isLocal)}
                </p>
              )}
              <div className="workspace-mobile-buttons">
                <ThemeToggle />
                {isOperator && !isLocal ? (
                  <button
                    type="button"
                    className="subtle-button"
                    onClick={handleSignOut}
                  >
                    Sign out
                  </button>
                ) : (
                  !isOperator &&
                  path !== "/sign-in" && (
                    <Link
                      href="/sign-in"
                      className="subtle-button"
                      onClick={() => setMobileOpen(false)}
                    >
                      Sign in
                    </Link>
                  )
                )}
              </div>
              {signOutError && <p role="alert">{signOutError}</p>}
            </div>
          </div>
        </header>

        <main id="workspace-main" className="workspace-main">
          {breadcrumbs.length > 0 && (
            <nav aria-label="Breadcrumb" className="workspace-breadcrumb">
              {breadcrumbs.map((crumb, index) => (
                <span key={`${crumb.label}-${index}`} className="crumb-segment">
                  {index > 0 && (
                    <span className="breadcrumb-sep" aria-hidden="true">
                      /
                    </span>
                  )}
                  {crumb.href ? (
                    <Link href={crumb.href} className="breadcrumb-link">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      className={`breadcrumb-current ${
                        crumb.mono ? "breadcrumb-mono" : ""
                      }`}
                    >
                      {crumb.label}
                    </span>
                  )}
                </span>
              ))}
            </nav>
          )}
          {children}
        </main>

        <footer className="workspace-footer">
          <div className="workspace-footer-inner">
            <span>Cairn workspace</span>
            <nav aria-label="Workspace footer">
              <Link href="/examples">Examples</Link>
              <Link href="/guide">Guide</Link>
              <Link href="/privacy">Privacy</Link>
              <a
                href="https://github.com/SudheerKondamuri/Cairn"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
            </nav>
          </div>
        </footer>
      </div>
    </WorkspaceContext.Provider>
  );
}
