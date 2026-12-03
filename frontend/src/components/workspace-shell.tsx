"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Activity,
  BookOpen,
  ChevronDown,
  FileSearch,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import type { Account, Capabilities } from "@/lib/auth";
import {
  buildWorkbenchBreadcrumbs,
  formatAllowanceCompact,
} from "@/lib/workbench-overview";
import { ThemeToggle } from "./account-controls";
import { CairnMark, Wordmark } from "./brand";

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

const SIDEBAR_STORAGE_KEY = "cairn-sidebar-collapsed";

function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

function CompactThemeButton() {
  const dark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("cairn-theme", next);
    } catch {
      // Storage may be unavailable in restricted contexts
    }
  }
  return (
    <button
      type="button"
      className="wb-icon-btn"
      onClick={toggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      title={dark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {dark ? (
        <Sun size={15} aria-hidden="true" />
      ) : (
        <Moon size={15} aria-hidden="true" />
      )}
    </button>
  );
}

function accountInitials(account: Account | null, isLocal: boolean): string {
  const source =
    account?.display_name ||
    account?.email ||
    (isLocal ? "Local" : account?.identities?.[0]?.replace(/^[^:]+:/, "")) ||
    "C";
  const parts = source
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function accountPrimaryLabel(account: Account | null, isLocal: boolean): string {
  if (account?.display_name) return account.display_name;
  if (account?.email) return account.email;
  if (isLocal) return "Local workspace";
  const firstId = account?.identities?.[0];
  if (firstId) return firstId.replace(/^[^:]+:/, "");
  return "Signed in";
}

function accountSecondaryLabel(account: Account | null, isLocal: boolean): string {
  if (account?.display_name && account?.email) return account.email;
  if (isLocal) return "Loopback owner";
  return "Personal account";
}

export function WorkspaceShell({
  children,
  operator = false,
  local = false,
  initialAccount = null,
  initialCapabilities = null,
  initialCollapsed = false,
  previewMode = false,
}: {
  children: React.ReactNode;
  operator?: boolean;
  local?: boolean;
  initialAccount?: Account | null;
  initialCapabilities?: Capabilities | null;
  initialCollapsed?: boolean;
  previewMode?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();

  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const newMenuWrapRef = useRef<HTMLDivElement>(null);
  const newMenuBtnRef = useRef<HTMLButtonElement>(null);
  const accountWrapRef = useRef<HTMLDivElement>(null);
  const accountBtnRef = useRef<HTMLButtonElement>(null);

  const [previewCollapsed, setPreviewCollapsed] = useState(initialCollapsed);
  const storedCollapsed = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      window.addEventListener("storage", onStoreChange);
      window.addEventListener("cairn-sidebar-change", onStoreChange);
      return () => {
        window.removeEventListener("storage", onStoreChange);
        window.removeEventListener("cairn-sidebar-change", onStoreChange);
      };
    },
    () => {
      try {
        return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => initialCollapsed,
  );
  const collapsed = previewMode ? previewCollapsed : storedCollapsed;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [requestNotice, setRequestNotice] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);

  const [hasSession, setHasSession] = useState(operator || !!initialAccount);
  const [account, setAccount] = useState<Account | null>(initialAccount);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(
    initialCapabilities || initialAccount?.capabilities || null,
  );

  function toggleSidebarCollapse() {
    if (previewMode) {
      setPreviewCollapsed((prev) => !prev);
      return;
    }
    const next = !storedCollapsed;
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore storage errors
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("cairn-sidebar-change"));
    }
  }

  useEffect(() => {
    if (previewMode) return;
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
  }, [path, previewMode]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (!newMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNewMenuOpen(false);
        newMenuBtnRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!newMenuWrapRef.current?.contains(event.target as Node)) {
        setNewMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [newMenuOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountBtnRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!accountWrapRef.current?.contains(event.target as Node)) {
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
  const breadcrumbs = buildWorkbenchBreadcrumbs(path, isOperator);
  const allowance = formatAllowanceCompact(account, isLocal);

  async function handleSignOut() {
    if (previewMode) {
      setAccountOpen(false);
      return;
    }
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

  async function handleAllowanceRequest() {
    if (previewMode || requestBusy) return;
    setRequestBusy(true);
    setRequestNotice("");
    try {
      const res = await fetch("/api/workspace/account/allowance-requests", {
        method: "POST",
      });
      if (!res.ok) throw new Error();
      setRequestNotice("Request recorded.");
    } catch {
      setRequestNotice("Request failed. Try again.");
    } finally {
      setRequestBusy(false);
    }
  }

  function isNavActive(href: string): boolean {
    if (href === "/workspace") {
      return path === "/workspace" || path === "/design-preview/workbench";
    }
    return path === href || path.startsWith(`${href}/`);
  }

  // =========================================================================
  // AUTHENTICATED APPLICATION SHELL — PRECISION WORKBENCH
  // =========================================================================
  if (isOperator) {
    const primaryNav = [
      { href: "/workspace", label: "Overview", icon: LayoutGrid },
      { href: "/workspace/projects", label: "Projects", icon: FolderKanban },
      { href: "/workspace/audits", label: "Audits", icon: FileSearch },
      {
        href: "/workspace/verifications",
        label: "Verifications",
        icon: ShieldCheck,
      },
      { href: "/workspace/activity", label: "Activity", icon: Activity },
    ];

    const referenceNav = [
      { href: "/examples", label: "Recorded examples", icon: BookOpen },
    ];

    const accountNav = [
      { href: "/workspace/settings", label: "Settings", icon: SlidersHorizontal },
      ...(isAdmin
        ? [{ href: "/workspace/admin", label: "Administration", icon: Shield }]
        : []),
    ];

    return (
      <WorkspaceContext.Provider
        value={{
          authenticated: true,
          account,
          capabilities,
          local: isLocal,
        }}
      >
        <div className={`workbench ${collapsed ? "is-collapsed" : ""}`}>
          <a className="skip-link" href="#workspace-main">
            Skip to main content
          </a>

          {mobileOpen && (
            <div
              className="wb-mobile-backdrop"
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
            />
          )}

          <aside
            id="wb-sidebar"
            className={`wb-sidebar ${mobileOpen ? "is-mobile-open" : ""}`}
            aria-label="Workspace sidebar"
          >
            <div className="wb-sidebar-top">
              <Link
                href="/workspace"
                className="wb-brand"
                aria-label="Cairn workspace overview"
                onClick={() => setMobileOpen(false)}
              >
                <span className="wb-brand-mark">
                  <CairnMark />
                </span>
                {!collapsed && (
                  <span className="wb-brand-text">
                    <span className="wb-brand-wordmark">cairn</span>
                    <span className="wb-brand-context">
                      {isLocal ? "Local workspace" : "Personal workspace"}
                    </span>
                  </span>
                )}
              </Link>

              {!collapsed && (
                <button
                  type="button"
                  className="wb-collapse-btn"
                  onClick={toggleSidebarCollapse}
                  aria-label="Collapse sidebar"
                  aria-expanded="true"
                  title="Collapse sidebar"
                >
                  <PanelLeftClose size={15} aria-hidden="true" />
                </button>
              )}
            </div>

            {collapsed && (
              <div className="wb-expand-rail-wrap">
                <button
                  type="button"
                  className="wb-expand-rail-btn"
                  onClick={toggleSidebarCollapse}
                  aria-label="Expand sidebar"
                  aria-expanded="false"
                  data-tooltip="Expand sidebar"
                >
                  <PanelLeftOpen size={15} aria-hidden="true" />
                </button>
              </div>
            )}

            <nav className="wb-sidebar-scroll" aria-label="Workspace navigation">
              <div className="wb-nav-group">
                <span className="wb-nav-group-label">Workspace</span>
                {primaryNav.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="wb-nav-link"
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      data-tooltip={item.label}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="wb-nav-group">
                <span className="wb-nav-group-label">Reference</span>
                {referenceNav.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="wb-nav-link"
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      data-tooltip={item.label}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="wb-nav-group">
                <span className="wb-nav-group-label">Account</span>
                {accountNav.map((item) => {
                  const Icon = item.icon;
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="wb-nav-link"
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      data-tooltip={item.label}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>

            <div className="wb-sidebar-footer">
              {!collapsed && account && (
                <div
                  className="wb-allowance-compact"
                  aria-label="Investigation allowance"
                >
                  <div className="wb-allowance-row">
                    <span>{allowance.sublabel}</span>
                    <strong>{allowance.value}</strong>
                  </div>
                  {allowance.ratio !== null && (
                    <div
                      className="wb-allowance-bar"
                      role="meter"
                      aria-label="Runs remaining"
                      aria-valuemin={0}
                      aria-valuemax={account.allowance.limit || 0}
                      aria-valuenow={account.allowance.remaining || 0}
                    >
                      <span
                        style={{
                          width: `${Math.round(allowance.ratio * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                  {!isLocal && account.allowance?.remaining === 0 && (
                    <button
                      type="button"
                      className="wb-inline-link"
                      onClick={handleAllowanceRequest}
                      disabled={requestBusy || account.allowance.request_pending}
                    >
                      {account.allowance.request_pending
                        ? "Allowance request pending"
                        : "Request more runs"}
                    </button>
                  )}
                  {requestNotice && (
                    <span className="wb-account-sub" role="status">
                      {requestNotice}
                    </span>
                  )}
                </div>
              )}

              {!collapsed && (
                <Link
                  href="/workspace/settings"
                  className="wb-account-btn"
                  onClick={() => setMobileOpen(false)}
                >
                  <span className="wb-avatar" aria-hidden="true">
                    {accountInitials(account, isLocal)}
                  </span>
                  <span className="wb-account-meta">
                    <span className="wb-account-name">
                      {accountPrimaryLabel(account, isLocal)}
                    </span>
                    <span className="wb-account-sub">
                      {accountSecondaryLabel(account, isLocal)}
                    </span>
                  </span>
                </Link>
              )}
            </div>
          </aside>

          <div className="wb-body">
            <header className="wb-topbar">
              <div className="wb-topbar-left">
                <button
                  ref={mobileTriggerRef}
                  type="button"
                  className="wb-mobile-trigger"
                  aria-label={
                    mobileOpen ? "Close navigation sidebar" : "Open navigation sidebar"
                  }
                  aria-expanded={mobileOpen}
                  aria-controls="wb-sidebar"
                  onClick={() => setMobileOpen((open) => !open)}
                >
                  {mobileOpen ? (
                    <X size={16} aria-hidden="true" />
                  ) : (
                    <Menu size={16} aria-hidden="true" />
                  )}
                </button>

                <nav className="wb-breadcrumbs" aria-label="Breadcrumb">
                  {breadcrumbs.map((crumb, index) => (
                    <span
                      key={`${crumb.label}-${index}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        minWidth: 0,
                      }}
                    >
                      {index > 0 && (
                        <span className="wb-crumb-sep" aria-hidden="true">
                          /
                        </span>
                      )}
                      {crumb.href ? (
                        <Link href={crumb.href} className="wb-crumb-link">
                          {crumb.label}
                        </Link>
                      ) : (
                        <span
                          className={`wb-crumb-current ${
                            crumb.mono ? "wb-crumb-mono" : ""
                          }`}
                        >
                          {crumb.label}
                        </span>
                      )}
                    </span>
                  ))}
                </nav>
              </div>

              <div className="wb-topbar-right">
                <div className="wb-menu-wrap" ref={newMenuWrapRef}>
                  <button
                    ref={newMenuBtnRef}
                    type="button"
                    className="wb-btn wb-topbar-new"
                    aria-haspopup="menu"
                    aria-expanded={newMenuOpen}
                    aria-controls="wb-new-review-menu"
                    onClick={() => setNewMenuOpen((open) => !open)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span className="wb-btn-label-desktop">New review</span>
                    <ChevronDown size={13} aria-hidden="true" />
                  </button>

                  {newMenuOpen && (
                    <div
                      id="wb-new-review-menu"
                      className="wb-popover"
                      role="region"
                      aria-label="Start a review"
                    >
                      <Link
                        href="/workspace/verifications/new"
                        className="wb-popover-item"
                        onClick={() => setNewMenuOpen(false)}
                      >
                        <ShieldCheck size={15} aria-hidden="true" />
                        <span className="wb-popover-item-copy">
                          <strong>Verify a finding</strong>
                          <span>Single-claim source or CI check</span>
                        </span>
                      </Link>
                      <Link
                        href="/workspace/audits/new"
                        className="wb-popover-item"
                        onClick={() => setNewMenuOpen(false)}
                      >
                        <FileSearch size={15} aria-hidden="true" />
                        <span className="wb-popover-item-copy">
                          <strong>Audit a repository</strong>
                          <span>Static checks &amp; revision diff</span>
                        </span>
                      </Link>
                    </div>
                  )}
                </div>

                <CompactThemeButton />

                <div className="wb-menu-wrap" ref={accountWrapRef}>
                  <button
                    ref={accountBtnRef}
                    type="button"
                    className="wb-avatar-btn"
                    aria-label="Account controls"
                    aria-haspopup="menu"
                    aria-expanded={accountOpen}
                    aria-controls="wb-account-popover"
                    onClick={() => setAccountOpen((open) => !open)}
                  >
                    <span className="wb-avatar" aria-hidden="true">
                      {accountInitials(account, isLocal)}
                    </span>
                  </button>

                  {accountOpen && (
                    <div
                      id="wb-account-popover"
                      className="wb-popover"
                      role="region"
                      aria-label="Account menu"
                    >
                      <div className="wb-popover-header">
                        <strong>{accountPrimaryLabel(account, isLocal)}</strong>
                        <span>
                          {allowance.value} · {allowance.sublabel}
                        </span>
                      </div>

                      <Link
                        className="wb-popover-item"
                        href="/workspace/settings"
                        onClick={() => {
                          setAccountOpen(false);
                          setMobileOpen(false);
                        }}
                      >
                        <SlidersHorizontal size={15} aria-hidden="true" />
                        <span>Account &amp; security</span>
                      </Link>

                      <Link
                        className="wb-popover-item"
                        href="/guide"
                        onClick={() => {
                          setAccountOpen(false);
                          setMobileOpen(false);
                        }}
                      >
                        <BookOpen size={15} aria-hidden="true" />
                        <span>Using Cairn</span>
                      </Link>

                      <Link
                        className="wb-popover-item"
                        href="/privacy"
                        onClick={() => {
                          setAccountOpen(false);
                          setMobileOpen(false);
                        }}
                      >
                        <Shield size={15} aria-hidden="true" />
                        <span>Data &amp; privacy</span>
                      </Link>

                      {!isLocal && (
                        <>
                          <div className="wb-popover-divider" />
                          <button
                            type="button"
                            className="wb-popover-item wb-popover-danger"
                            onClick={handleSignOut}
                          >
                            <LogOut size={15} aria-hidden="true" />
                            <span>Sign out</span>
                          </button>
                        </>
                      )}

                      {signOutError && (
                        <p className="wb-account-sub" role="alert">
                          {signOutError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </header>

            <main id="workspace-main" className="wb-main" tabIndex={-1}>
              {children}
            </main>
          </div>
        </div>
      </WorkspaceContext.Provider>
    );
  }

  // =========================================================================
  // PUBLIC COMPANION SHELL (/examples, /guide, /privacy, /shared/*)
  // =========================================================================
  const publicNav = [
    { href: "/examples", label: "Examples" },
    { href: "/guide", label: "Using Cairn" },
    { href: "/workspace", label: "Workspace" },
  ];

  return (
    <WorkspaceContext.Provider
      value={{
        authenticated: false,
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
                onClick={() => setMobileOpen(false)}
              >
                <Wordmark />
              </Link>
              <nav
                className="workspace-primary-nav"
                aria-label="Workspace navigation"
              >
                {publicNav.map((item) => {
                  const active =
                    path === item.href || path.startsWith(`${item.href}/`);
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

              <button
                ref={mobileTriggerRef}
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
              {publicNav.map((item) => {
                const active =
                  path === item.href || path.startsWith(`${item.href}/`);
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
            </nav>
            <div className="workspace-mobile-utilities">
              <div className="workspace-mobile-buttons">
                <ThemeToggle />
                {path !== "/sign-in" && (
                  <Link
                    href="/sign-in"
                    className="subtle-button"
                    onClick={() => setMobileOpen(false)}
                  >
                    Sign in
                  </Link>
                )}
              </div>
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
            <span>Cairn</span>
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
