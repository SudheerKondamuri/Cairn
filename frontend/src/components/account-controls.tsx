"use client";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import type { Account } from "@/lib/auth";
function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme === "dark", () => false);
  function toggle() {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("cairn-theme", theme);
  }
  return (
    <button
      type="button"
      className="sidebar-utility account-menu-item"
      onClick={toggle}
      aria-label={dark ? "Use light theme" : "Use dark theme"}
    >
      {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}{" "}
      {dark ? "Light theme" : "Dark theme"}
    </button>
  );
}
export function AccountControls() {
  const { data, error, reload } = useRemote<Account>("/api/workspace/account", 15000);
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const isLocal = !!(data?.local || data?.allowance?.unlimited);
  async function request() {
    setBusy(true);
    try {
      const r = await fetch("/api/workspace/account/allowance-requests", {
        method: "POST",
      });
      if (!r.ok) throw new Error();
      setMessage("Request sent. Your existing reports remain available.");
      reload();
    } catch {
      setMessage("Request could not be sent. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="allowance-strip" aria-label={isLocal ? "Workspace status" : "Trial allowance"}>
      <span className="allowance-label">{isLocal ? "Workspace" : "Investigation allowance"}</span>
      <div>
        <strong>
          {!data
            ? "Checking status…"
            : isLocal
              ? "Unlimited investigations"
              : typeof data.allowance.remaining === "number" && typeof data.allowance.limit === "number"
                ? `${data.allowance.remaining} of ${data.allowance.limit} investigations available`
                : "Unlimited investigations"}
        </strong>
        {data && !isLocal && typeof data.allowance.limit === "number" && typeof data.allowance.remaining === "number" && (
          <div className="allowance-meter" role="meter" aria-label="Investigations remaining" aria-valuemin={0} aria-valuemax={data.allowance.limit} aria-valuenow={data.allowance.remaining}>
            <span style={{width:`${Math.min(100, Math.max(0, (data.allowance.remaining / Math.max(1, data.allowance.limit)) * 100))}%`}} />
          </div>
        )}
        <p>
          {isLocal
            ? "Single-owner local mode. Run limits do not apply on loopback."
            : data?.allowance.paused
              ? "New submissions are temporarily paused. Your saved reports and exports remain accessible."
              : data?.allowance.trial_remaining === 0
                ? "The hosted trial has reached capacity. Explore recorded cases or run Cairn locally."
                : "Each newly admitted verification or audit uses one run unit. Viewing, triage, comparison, and chat are always free."}
        </p>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="allowance-actions">
        {data?.admin && (
          <Link className="subtle-button" href="/workspace/admin">
            Administration
          </Link>
        )}
        {!isLocal && data?.allowance.remaining === 0 && (
          <>
            <button
              className="subtle-button"
              disabled={busy || data.allowance.request_pending}
              onClick={request}
            >
              {data.allowance.request_pending
                ? "Request pending"
                : "Request more runs"}
            </button>
            <a
              href="https://github.com/SudheerKondamuri/Cairn#setup"
              className="text-button"
            >
              Run locally
            </a>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </section>
  );
}
