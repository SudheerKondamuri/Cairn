"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import s from "./sections.module.css";

type ArtifactMode = "verify" | "audit";

type VerdictArtifact = {
  id: ArtifactMode;
  tabLabel: string;
  badge: string;
  badgeTone: "orange" | "obsidian";
  artifactCode: string;
  title: string;
  summary: string;
  digest: string;
  runtimeProof: string;
  oracleCheck: string;
  checks: { label: string; outcome: string; flagged?: boolean }[];
  href: string;
  actionLabel: string;
};

const ARTIFACTS: Record<ArtifactMode, VerdictArtifact> = {
  verify: {
    id: "verify",
    tabLabel: "Exploit verification",
    badge: "VERIFIED",
    badgeTone: "orange",
    artifactCode: "PROOF-84F2",
    title: "Command injection confirmed in diagnostic route",
    summary:
      "Claim reproduced inside an ephemeral Firecracker microVM and independently confirmed outside the guest loop.",
    digest: "sha256:9c4e1a8f...31b0",
    runtimeProof: "Air-gapped Firecracker guest · Destroyed on teardown",
    oracleCheck: "External control plane confirmed state marker",
    checks: [
      { label: "Boundary isolation", outcome: "0ms outbound egress" },
      { label: "Exploit reproduction", outcome: "Reproduced cleanly", flagged: true },
      { label: "Independent oracle", outcome: "Out-of-loop match" },
    ],
    href: "/workspace/verifications/new",
    actionLabel: "Verify a finding",
  },
  audit: {
    id: "audit",
    tabLabel: "Repository audit",
    badge: "ASSESSED",
    badgeTone: "obsidian",
    artifactCode: "AUDIT-61D9",
    title: "Six deterministic checks completed on pinned revision",
    summary:
      "Read-only snapshot swept across configuration, TLS posture, and dependency advisories with signed provenance.",
    digest: "sha256:4a72d09c...e814",
    runtimeProof: "Read-only unprivileged mount · Zero workspace mutation",
    oracleCheck: "Deterministic AST and lockfile rule pass",
    checks: [
      { label: "Session cookie flags", outcome: "1 finding flagged", flagged: true },
      { label: "TLS verification", outcome: "1 finding flagged", flagged: true },
      { label: "Dependency & secret checks", outcome: "4 checks cleared" },
    ],
    href: "/workspace/audits/new",
    actionLabel: "Audit a repository",
  },
};

export function SpatialVerdictConsole() {
  const [mode, setMode] = useState<ArtifactMode>("verify");
  const artifact = ARTIFACTS[mode];

  return (
    <div className={s.spatialStage}>
      {/* Full-bleed delicate spatial constellation graph (#D0D0CC hairlines + #111111 / #FF4F18 nodes) */}
      <svg
        viewBox="0 0 1280 560"
        className={s.spatialGraphBg}
        aria-hidden="true"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Radial structural constellation links */}
        <g stroke="#D0D0CC" strokeWidth="1" fill="none">
          <line x1="94" y1="92" x2="262" y2="164" />
          <line x1="262" y1="164" x2="412" y2="96" />
          <line x1="262" y1="164" x2="212" y2="338" />
          <line x1="212" y1="338" x2="88" y2="424" />
          <line x1="212" y1="338" x2="366" y2="438" />
          <line x1="412" y1="96" x2="640" y2="54" />
          <line x1="640" y1="54" x2="882" y2="108" />
          <line x1="882" y1="108" x2="1044" y2="188" />
          <line x1="1044" y1="188" x2="1192" y2="112" />
          <line x1="1044" y1="188" x2="1082" y2="364" />
          <line x1="1082" y1="364" x2="1204" y2="452" />
          <line x1="1082" y1="364" x2="914" y2="462" />
          <line x1="366" y1="438" x2="640" y2="512" />
          <line x1="640" y1="512" x2="914" y2="462" />
          {/* Spokes linking outer graph into the central console anchor */}
          <line x1="262" y1="164" x2="430" y2="232" strokeDasharray="3 4" />
          <line x1="212" y1="338" x2="430" y2="316" strokeDasharray="3 4" />
          <line x1="1044" y1="188" x2="852" y2="232" strokeDasharray="3 4" />
          <line x1="1082" y1="364" x2="852" y2="328" strokeDasharray="3 4" />
        </g>

        {/* Subtle geometric concentric compass rings behind console */}
        <circle
          cx="640"
          cy="280"
          r="258"
          fill="none"
          stroke="#D6D6D2"
          strokeWidth="1"
          strokeOpacity="0.65"
        />
        <circle
          cx="640"
          cy="280"
          r="386"
          fill="none"
          stroke="#D6D6D2"
          strokeWidth="1"
          strokeOpacity="0.45"
        />

        {/* Neutral Architectural #111111 Nodes */}
        <g>
          <circle cx="94" cy="92" r="4" fill="#FFFFFF" stroke="#111111" strokeWidth="1.4" />
          <circle cx="412" cy="96" r="3.5" fill="#111111" />
          <circle cx="640" cy="54" r="4" fill="#FFFFFF" stroke="#111111" strokeWidth="1.4" />
          <circle cx="882" cy="108" r="3.5" fill="#111111" />
          <circle cx="1192" cy="112" r="4" fill="#FFFFFF" stroke="#111111" strokeWidth="1.4" />
          <circle cx="88" cy="424" r="3.5" fill="#111111" />
          <circle cx="366" cy="438" r="4" fill="#FFFFFF" stroke="#111111" strokeWidth="1.4" />
          <circle cx="640" cy="512" r="3.5" fill="#111111" />
          <circle cx="914" cy="462" r="4" fill="#FFFFFF" stroke="#111111" strokeWidth="1.4" />
          <circle cx="1204" cy="452" r="3.5" fill="#111111" />
        </g>

        {/* Highlighted Signal-Orange #FF4F18 Anchor Nodes with subtle rings */}
        <g>
          <circle
            cx="262"
            cy="164"
            r="14"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1.1"
            strokeOpacity="0.35"
            className={s.animNodePulse}
          />
          <circle cx="262" cy="164" r="4.5" fill="#FF4F18" />

          <circle
            cx="1044"
            cy="188"
            r="14"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1.1"
            strokeOpacity="0.35"
            className={s.animNodePulse}
          />
          <circle cx="1044" cy="188" r="4.5" fill="#FF4F18" />

          <circle
            cx="212"
            cy="338"
            r="11"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1"
            strokeOpacity="0.28"
          />
          <circle cx="212" cy="338" r="3.5" fill="#FF4F18" />

          <circle
            cx="1082"
            cy="364"
            r="11"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1"
            strokeOpacity="0.28"
          />
          <circle cx="1082" cy="364" r="3.5" fill="#FF4F18" />
        </g>
      </svg>

      {/* Crisp Light-Mode Product Console Preview anchored cleanly over the spatial graph */}
      <div className={`${s.consoleCard} ${s.cornerTicks}`}>
        <span className={s.tickTL} aria-hidden="true" />
        <span className={s.tickTR} aria-hidden="true" />
        <span className={s.tickBL} aria-hidden="true" />
        <span className={s.tickBR} aria-hidden="true" />

        {/* Console Header Bar */}
        <div className={s.consoleTopBar}>
          <div className={s.consoleIdentity}>
            <span className={s.consoleSignalDot} aria-hidden="true" />
            <span className={s.consoleLabel}>VERDICT ARTIFACT</span>
            <span className={s.consoleCode}>{artifact.artifactCode}</span>
          </div>

          <div
            className={s.consoleToggle}
            role="tablist"
            aria-label="Verdict artifact preview"
          >
            {(["verify", "audit"] as ArtifactMode[]).map((key) => {
              const isSelected = mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setMode(key)}
                  className={`${s.consoleToggleBtn} ${isSelected ? s.consoleToggleActive : ""}`}
                >
                  {ARTIFACTS[key].tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Verdict Summary Row */}
        <div className={s.consoleBody} role="tabpanel">
          <div className={s.consoleHeadlineRow}>
            <div>
              <h3 className={s.consoleTitle}>{artifact.title}</h3>
              <p className={s.consoleSummary}>{artifact.summary}</p>
            </div>

            <span
              className={
                artifact.badgeTone === "orange"
                  ? s.verdictStampOrange
                  : s.verdictStampObsidian
              }
            >
              <Check size={13} strokeWidth={2.4} aria-hidden="true" />
              <span>{artifact.badge}</span>
            </span>
          </div>

          {/* Clean Hairline-Separated Proof Ledger (No dark boxes, no raw log dumps) */}
          <div className={s.consoleLedger}>
            {artifact.checks.map((row) => (
              <div key={row.label} className={s.consoleLedgerRow}>
                <span className={s.consoleLedgerKey}>{row.label}</span>
                <span
                  className={
                    row.flagged
                      ? s.consoleLedgerValOrange
                      : s.consoleLedgerVal
                  }
                >
                  {row.outcome}
                </span>
              </div>
            ))}
          </div>

          {/* Bottom Provenance Footer Strip */}
          <div className={s.consoleFooter}>
            <div className={s.consoleMetaGroup}>
              <span className={s.consoleDigest}>{artifact.digest}</span>
              <span className={s.consoleMetaDivider} aria-hidden="true" />
              <span className={s.consoleMetaText}>{artifact.runtimeProof}</span>
            </div>

            <Link href={artifact.href} className={s.consoleActionLink}>
              <span>{artifact.actionLabel}</span>
              <ArrowUpRight size={15} strokeWidth={1.85} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
