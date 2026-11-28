"use client";

import { useState } from "react";
import s from "./sections.module.css";

type StageSpec = {
  num: string;
  zone: string;
  sealed: boolean;
  title: string;
  summary: string;
  detailPrefix: string;
  detailBody: string;
  command: string;
};

const STAGES: StageSpec[] = [
  {
    num: "01",
    zone: "Host intake",
    sealed: false,
    title: "Digest & stage input",
    summary:
      "Validate archive size bounds and hash the exact revision before untrusted code ever boots.",
    detailPrefix: "Immutable revision binding:",
    detailBody:
      "Every run records a framed SHA-256 content digest of the submitted archive or pinned GitHub commit so the resulting proof always ties back to an exact snapshot.",
    command: "digest: sha256-framed-v2:df2e99034defd017 · bounds: verified",
  },
  {
    num: "02",
    zone: "Firecracker microVM",
    sealed: true,
    title: "Seal guest & cut egress",
    summary:
      "Provision a dedicated Celesto Firecracker microVM with outbound networking disabled before launch.",
    detailPrefix: "Hardware virtualization boundary:",
    detailBody:
      "Instead of sharing a host kernel or container, untrusted code boots inside its own ephemeral microVM. Outbound traffic is blocked before startup; probes run strictly on loopback 127.0.0.1.",
    command: "runtime: celesto-firecracker-kvm · egress: off · bind: 127.0.0.1:5002",
  },
  {
    num: "03",
    zone: "Isolated guest",
    sealed: true,
    title: "Execute exploit or sweep",
    summary:
      "Run real controlled payloads against the live app, or mount source read-only for deterministic static rules.",
    detailPrefix: "Real execution, zero host exposure:",
    detailBody:
      "For finding verification, Cairn discovers the real route from source and sends baseline and exploit probes. For repository audits, an offline UID 10001 scanner inspects /scan/input:ro.",
    command: "GET /api/v1/diagnostics/resolve?host=; touch /tmp/cairn-markers/probe; #",
  },
  {
    num: "04",
    zone: "Control plane",
    sealed: false,
    title: "Recheck & destroy guest",
    summary:
      "An independent control-plane oracle confirms the marker outside the model loop, then deletes the microVM.",
    detailPrefix: "Zero self-grading:",
    detailBody:
      "The agent never writes the final verdict alone. The trusted control plane fires a fresh cryptographic token directly; any disagreement downgrades the run to inconclusive before guest teardown.",
    command: "oracle_token: cairn-independent-79561e283747f199 · verdict: verified · vm: deleted",
  },
];

export function HowItWorksFlow() {
  const [activeIdx, setActiveIdx] = useState(1);
  const current = STAGES[activeIdx];

  return (
    <div className={s.flowBoard}>
      <div className={s.flowZones} aria-hidden="true">
        <div className={s.zoneLabel}>
          <span>Host perimeter</span>
          <span>Untrusted intake</span>
        </div>
        <div className={s.zoneLabelSealed}>
          <span>Sealed Celesto Firecracker boundary</span>
          <span>Egress: off</span>
        </div>
        <div className={s.zoneLabel}>
          <span>Trusted control plane</span>
          <span>Signed output</span>
        </div>
      </div>

      <div
        className={s.flowGrid}
        role="tablist"
        aria-label="Cairn isolated execution stages"
      >
        {STAGES.map((stage, idx) => {
          const isActive = idx === activeIdx;
          return (
            <button
              key={stage.num}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveIdx(idx)}
              className={`${s.flowStepBtn} ${stage.sealed ? s.flowStepSealed : ""} ${isActive ? s.flowStepActive : ""}`}
            >
              <div className={s.flowStepTop}>
                <span className={s.flowStepNum}>{stage.num}</span>
                <span className={s.flowStepZone}>{stage.zone}</span>
              </div>
              <span className={s.flowStepTitle}>{stage.title}</span>
              <p className={s.flowStepDesc}>{stage.summary}</p>
            </button>
          );
        })}
      </div>

      <div className={s.flowReadout} role="tabpanel">
        <div className={s.flowReadoutExplain}>
          <strong>{current.detailPrefix}</strong> {current.detailBody}
        </div>
        <div className={s.flowReadoutCode}>{current.command}</div>
      </div>
    </div>
  );
}
