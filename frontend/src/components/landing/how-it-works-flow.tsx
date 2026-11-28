"use client";

import { useState } from "react";
import s from "./sections.module.css";

type StageSpec = {
  id: number;
  stepLabel: string;
  title: string;
  summary: string;
  detailPrefix: string;
  detailBody: string;
  runtimeOutput: string;
};

const STAGES: StageSpec[] = [
  {
    id: 0,
    stepLabel: "Stage 1",
    title: "Digest & stage input",
    summary:
      "Validate archive size bounds and hash the exact revision before untrusted code ever boots.",
    detailPrefix: "Immutable revision binding.",
    detailBody:
      "Every run records a framed SHA-256 content digest of the submitted archive or pinned GitHub commit so the resulting proof always ties back to an exact snapshot.",
    runtimeOutput: "sha256-framed-v2:df2e99034defd017  |  bounds=ok  |  files=3",
  },
  {
    id: 1,
    stepLabel: "Stage 2",
    title: "Seal guest & cut egress",
    summary:
      "Provision a dedicated Celesto Firecracker microVM with outbound networking disabled before launch.",
    detailPrefix: "Hardware virtualization boundary.",
    detailBody:
      "Instead of sharing a host kernel or container, untrusted code boots inside its own ephemeral microVM. Outbound traffic is blocked before startup; probes run strictly on loopback.",
    runtimeOutput: "vm=celesto-firecracker-kvm  |  egress=off  |  bind=127.0.0.1:5002",
  },
  {
    id: 2,
    stepLabel: "Stage 3",
    title: "Execute exploit or sweep",
    summary:
      "Run real controlled payloads against the live app, or mount source read-only for deterministic static rules.",
    detailPrefix: "Real execution, zero host exposure.",
    detailBody:
      "For finding verification, Cairn discovers the real route from source and sends baseline and exploit probes. For repository audits, an offline unprivileged scanner inspects the read-only mount.",
    runtimeOutput: "GET /api/v1/diagnostics/resolve?host=; touch /tmp/cairn-markers/probe; #",
  },
  {
    id: 3,
    stepLabel: "Stage 4",
    title: "Recheck & destroy guest",
    summary:
      "An independent control-plane oracle confirms the marker outside the model loop, then deletes the microVM.",
    detailPrefix: "Zero self-grading.",
    detailBody:
      "The agent never writes the final verdict alone. The trusted control plane fires a fresh cryptographic token directly; any disagreement downgrades the run to inconclusive before guest teardown.",
    runtimeOutput: "token=cairn-independent-79561e283747f199  |  verdict=verified  |  guest=deleted",
  },
];

function ConduitArrow({
  active,
  caption,
  isMono = false,
}: {
  active: boolean;
  caption: string;
  isMono?: boolean;
}) {
  const stroke = active ? "#38bda4" : "rgba(239, 245, 244, 0.24)";
  return (
    <div className={s.conduitCell} aria-hidden="true">
      <svg
        className={s.conduitSvg}
        viewBox="0 0 48 36"
        fill="none"
        preserveAspectRatio="none"
      >
        <line
          x1="0"
          y1="18"
          x2="40"
          y2="18"
          stroke={stroke}
          strokeWidth={active ? "1.75" : "1.25"}
          strokeDasharray={active ? undefined : "3 3"}
        />
        <polyline
          points="34,12 42,18 34,24"
          stroke={stroke}
          strokeWidth={active ? "1.75" : "1.25"}
          fill="none"
        />
        <rect
          x="18"
          y="15"
          width="6"
          height="6"
          fill={active ? "#38bda4" : "#0d1413"}
          stroke={stroke}
          strokeWidth="1.25"
        />
      </svg>
      <span className={isMono ? s.conduitCaption : s.conduitCaptionMuted}>
        {caption}
      </span>
    </div>
  );
}

function NodeGlyph({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg className={s.pipelineGlyph} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 7.5L12 3L20 7.5V16.5L12 21L4 16.5V7.5Z" stroke="currentColor" strokeWidth="1.4" />
        <path d="M4 7.5L12 12L20 7.5M12 12V21" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg className={s.pipelineGlyph} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" stroke="currentColor" strokeWidth="1.4" />
        <rect x="8" y="8" width="8" height="8" stroke="currentColor" strokeWidth="1.4" />
        <path d="M4 12H8M16 12H20" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg className={s.pipelineGlyph} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 6H20V18H4V6Z" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8 10L11 12.5L8 15M13 15H16.5" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  return (
    <svg className={s.pipelineGlyph} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8.5 12.2L11 14.7L15.8 9.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function HowItWorksFlow() {
  const [activeIdx, setActiveIdx] = useState(1);
  const current = STAGES[activeIdx];

  function renderNode(stage: StageSpec) {
    const isActive = stage.id === activeIdx;
    return (
      <button
        key={stage.id}
        type="button"
        role="tab"
        aria-selected={isActive}
        onClick={() => setActiveIdx(stage.id)}
        className={`${s.pipelineNode} ${isActive ? s.pipelineNodeActive : ""}`}
      >
        {isActive && (
          <>
            <span className={s.cadTL} aria-hidden="true" />
            <span className={s.cadTR} aria-hidden="true" />
            <span className={s.cadBL} aria-hidden="true" />
            <span className={s.cadBR} aria-hidden="true" />
          </>
        )}
        <div className={s.pipelineNodeHeader}>
          <span className={s.pipelineStepTag}>{stage.stepLabel}</span>
          <NodeGlyph index={stage.id} />
        </div>
        <span className={s.pipelineNodeTitle}>{stage.title}</span>
        <p className={s.pipelineNodeDesc}>{stage.summary}</p>
      </button>
    );
  }

  return (
    <div className={`${s.pipelineChassis} ${s.cadFrame}`}>
      <span className={s.cadTL} aria-hidden="true" />
      <span className={s.cadTR} aria-hidden="true" />
      <span className={s.cadBL} aria-hidden="true" />
      <span className={s.cadBR} aria-hidden="true" />

      <div
        className={s.pipelineSchematicRow}
        role="tablist"
        aria-label="Cairn isolated execution architecture"
      >
        {/* Zone 1: Host Perimeter */}
        <div className={s.boundaryZone}>
          <div className={s.boundaryHeader}>
            <span className={s.boundaryName}>Host perimeter</span>
            <span className={s.boundarySub}>Intake</span>
          </div>
          {renderNode(STAGES[0])}
        </div>

        {/* Signal bridge 1 -> 2 */}
        <ConduitArrow active={activeIdx >= 1} caption="Stage" />

        {/* Zone 2: Sealed Firecracker MicroVM Chamber */}
        <div className={s.boundaryZoneSealed}>
          <span className={s.cadTL} aria-hidden="true" />
          <span className={s.cadTR} aria-hidden="true" />
          <span className={s.cadBL} aria-hidden="true" />
          <span className={s.cadBR} aria-hidden="true" />

          <div className={s.boundaryHeader}>
            <span className={s.boundaryName}>
              Sealed Firecracker microVM boundary
            </span>
            <span className={s.shutterStatus}>
              <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <rect x="2" y="6" width="10" height="6.5" stroke="currentColor" strokeWidth="1.35" />
                <path d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6" stroke="currentColor" strokeWidth="1.35" />
              </svg>
              <span>Egress sealed</span>
            </span>
          </div>

          <div className={s.sealedInnerGrid}>
            {renderNode(STAGES[1])}
            <ConduitArrow active={activeIdx >= 2} caption="127.0.0.1" isMono />
            {renderNode(STAGES[2])}
          </div>
        </div>

        {/* Signal bridge 3 -> 4 */}
        <ConduitArrow active={activeIdx >= 3} caption="Oracle" />

        {/* Zone 3: External Control Plane */}
        <div className={s.boundaryZone}>
          <div className={s.boundaryHeader}>
            <span className={s.boundaryName}>Control plane</span>
            <span className={s.boundarySub}>Oracle</span>
          </div>
          {renderNode(STAGES[3])}
        </div>
      </div>

      <div className={s.pipelineReadout} role="tabpanel">
        <div className={s.pipelineReadoutText}>
          <strong>{current.detailPrefix}</strong> {current.detailBody}
        </div>
        <div className={s.pipelineRuntimeBox}>{current.runtimeOutput}</div>
      </div>
    </div>
  );
}
