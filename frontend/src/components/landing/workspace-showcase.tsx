"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import s from "./sections.module.css";

type ShowcaseMode = "verify" | "audit";

type WorkspaceRow = {
  id: string;
  target: string;
  rule: string;
  observation: string;
  status: string;
  tone: "verified" | "cleared" | "finding" | "skipped";
};

const VERIFY_ROWS: WorkspaceRow[] = [
  {
    id: "01",
    target: "GET /api/v1/diagnostics/resolve?host=example.com",
    rule: "Baseline control",
    observation: "HTTP 200 · 14.2ms · zero side effects observed",
    status: "Baseline",
    tone: "cleared",
  },
  {
    id: "02",
    target: "GET /api/v1/diagnostics/resolve?host=;touch /tmp/...",
    rule: "CWE-78 probe",
    observation: "HTTP 200 · 19.6ms · guest marker created inside VM",
    status: "Marker set",
    tone: "finding",
  },
  {
    id: "03",
    target: "Control-plane fresh token · cairn-79561e283747f199",
    rule: "Independent oracle",
    observation: "Verified outside agent loop across Firecracker boundary",
    status: "Verified",
    tone: "verified",
  },
  {
    id: "04",
    target: "sbx-cairn7b4b8d03a423 · ephemeral KVM guest",
    rule: "Lifecycle teardown",
    observation: "0B outbound egress · sandbox deleted after proof capture",
    status: "Destroyed",
    tone: "cleared",
  },
];

const AUDIT_ROWS: WorkspaceRow[] = [
  {
    id: "01",
    target: "app/config.py:4",
    rule: "SRC-FLASK-COOKIE",
    observation: "SESSION_COOKIE_SECURE = False detected via Python AST",
    status: "Finding",
    tone: "finding",
  },
  {
    id: "02",
    target: "client/http.ts:19",
    rule: "CFG-TLS-VERIFY",
    observation: "rejectUnauthorized: false disables certificate checks",
    status: "Finding",
    tone: "finding",
  },
  {
    id: "03",
    target: "routes/health.py · deps/requirements.txt",
    rule: "CFG-KEY-MATERIAL",
    observation: "Bounded text scan cleared · zero private keys or .env leaks",
    status: "Cleared",
    tone: "cleared",
  },
  {
    id: "04",
    target: "Runtime auth & dynamic middleware",
    rule: "DEP-ADVISORY · OSV",
    observation: "Explicitly recorded as unassessed in offline static mode",
    status: "Skipped",
    tone: "skipped",
  },
];

export function WorkspaceShowcase() {
  const [mode, setMode] = useState<ShowcaseMode>("verify");
  const isVerify = mode === "verify";
  const rows = isVerify ? VERIFY_ROWS : AUDIT_ROWS;

  return (
    <div className={s.workspaceWrap}>
      {/* Subtle Slate & Emerald Constellation Hairlines behind the Workspace Frame */}
      <svg
        className={s.constellationBg}
        viewBox="0 0 1280 560"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="rgba(15, 20, 25, 0.08)" strokeWidth="1">
          <line x1="48" y1="92" x2="210" y2="48" />
          <line x1="210" y1="48" x2="360" y2="122" />
          <line x1="920" y1="64" x2="1120" y2="38" />
          <line x1="1120" y1="38" x2="1236" y2="148" />
          <line x1="44" y1="438" x2="188" y2="514" />
          <line x1="1064" y1="494" x2="1240" y2="420" />
        </g>
        <g stroke="rgba(15, 138, 101, 0.24)" strokeWidth="1" strokeDasharray="3 4">
          <line x1="210" y1="48" x2="210" y2="180" />
          <line x1="1120" y1="38" x2="1120" y2="196" />
        </g>
        <g fill="#0f8a65" fillOpacity="0.45">
          <rect x="46" y="90" width="4" height="4" />
          <rect x="208" y="46" width="4" height="4" />
          <rect x="1118" y="36" width="4" height="4" />
          <rect x="1234" y="146" width="4" height="4" />
          <rect x="42" y="436" width="4" height="4" />
          <rect x="1238" y="418" width="4" height="4" />
        </g>
      </svg>

      {/* Interactive Mode Switcher above Workspace Bezel */}
      <div className={s.workspaceToolbar}>
        <div
          className={s.modeSegmented}
          role="tablist"
          aria-label="Workspace evidence mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isVerify}
            onClick={() => setMode("verify")}
            className={`${s.modeBtn} ${isVerify ? s.modeBtnActive : ""}`}
          >
            Exploit Verification
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isVerify}
            onClick={() => setMode("audit")}
            className={`${s.modeBtn} ${!isVerify ? s.modeBtnActive : ""}`}
          >
            Repository Audit
          </button>
        </div>

        <Link
          href={isVerify ? "/investigations" : "/operator/audits/new"}
          className={s.workspaceDeepLink}
        >
          <span>
            {isVerify ? "Inspect recorded bundles" : "Launch repository audit"}
          </span>
          <ArrowUpRight size={14} strokeWidth={1.85} aria-hidden="true" />
        </Link>
      </div>

      {/* Framed Full-Width Enterprise Workspace Window */}
      <div className={s.workspaceBezel}>
        <span className={s.tickTL} aria-hidden="true" />
        <span className={s.tickTR} aria-hidden="true" />
        <span className={s.tickBL} aria-hidden="true" />
        <span className={s.tickBR} aria-hidden="true" />

        {/* Application Chrome Header */}
        <div className={s.workspaceChrome}>
          <div className={s.workspaceChromeLeft}>
            <span className={s.workspaceAppName}>Cairn Workspace</span>
            <span className={s.chromeSep} aria-hidden="true">
              /
            </span>
            <span className={s.workspacePath}>
              {isVerify
                ? "inv-20261024-081129 · CWE-78"
                : "audit-20261024-1104 · static/1.1.0"}
            </span>
          </div>

          <div className={s.workspaceChromeRight}>
            <span className={s.chromeMetaMono}>
              {isVerify
                ? "runtime: firecracker-kvm · egress: 0B"
                : "mount: /scan/input:ro · UID 10001"}
            </span>
            <span
              className={
                isVerify ? s.workspaceBadgeVerified : s.workspaceBadgeAssessed
              }
            >
              {isVerify ? "VERIFIED" : "ASSESSED"}
            </span>
          </div>
        </div>

        {/* Summary KPI Bar inside Workspace */}
        <div className={s.workspaceSummaryBar}>
          <div className={s.wsSummaryCell}>
            <span className={s.wsSummaryLabel}>Subject revision</span>
            <span className={s.wsSummaryMono}>
              {isVerify ? "sha256:df2e99034defd017" : "sha256:5fcb4b4b9afe82c1"}
            </span>
          </div>
          <div className={s.wsSummaryCell}>
            <span className={s.wsSummaryLabel}>Verdict outcome</span>
            <span className={s.wsSummaryValue}>
              {isVerify
                ? "Exploit reproduced & confirmed"
                : "2 findings · 4 of 6 rules assessed"}
            </span>
          </div>
          <div className={s.wsSummaryCell}>
            <span className={s.wsSummaryLabel}>Isolation policy</span>
            <span className={s.wsSummaryMono}>
              {isVerify
                ? "loopback 127.0.0.1 · guest deleted"
                : "cap_drop: ALL · offline scan"}
            </span>
          </div>
          <div className={s.wsSummaryCell}>
            <span className={s.wsSummaryLabel}>Wall-clock</span>
            <span className={s.wsSummaryMono}>
              {isVerify ? "68.6s end-to-end" : "4.2s deterministic"}
            </span>
          </div>
        </div>

        {/* Structured Evidence Ledger Table */}
        <div className={s.workspaceTableWrap} role="tabpanel">
          <table className={s.workspaceTable}>
            <thead>
              <tr>
                <th scope="col" className={s.colIdx}>
                  #
                </th>
                <th scope="col">
                  {isVerify ? "Request & Boundary Artifact" : "File & Scope"}
                </th>
                <th scope="col">
                  {isVerify ? "Stage" : "Rule"}
                </th>
                <th scope="col">Recorded Observation</th>
                <th scope="col" className={s.colStatus}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className={s.tdMonoMuted}>{row.id}</td>
                  <td className={s.tdMonoPrimary}>{row.target}</td>
                  <td className={s.tdRule}>{row.rule}</td>
                  <td className={s.tdObservation}>{row.observation}</td>
                  <td className={s.tdStatusCell}>
                    <span
                      className={`${s.rowStatusText} ${
                        row.tone === "verified"
                          ? s.toneVerified
                          : row.tone === "finding"
                            ? s.toneFinding
                            : row.tone === "cleared"
                              ? s.toneCleared
                              : s.toneSkipped
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
