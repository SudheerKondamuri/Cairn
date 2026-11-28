"use client";

import { useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import s from "./sections.module.css";

type PipelineStage = {
  id: number;
  index: string;
  label: string;
  pillMeta: string;
  zone: "host" | "sealed" | "external";
  summary: string;
  runtimeProof: string;
};

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: 0,
    index: "01",
    label: "Intake",
    pillMeta: "read-only · sha256",
    zone: "host",
    summary:
      "The submitted archive or pinned GitHub commit is bounded and SHA-256 hashed before touching execution.",
    runtimeProof: "sha256-framed-v2 · mount: ro",
  },
  {
    id: 1,
    index: "02",
    label: "Firecracker MicroVM",
    pillMeta: "egress: blocked · 0B",
    zone: "sealed",
    summary:
      "Untrusted code boots inside an ephemeral KVM guest with outbound networking physically severed prior to launch.",
    runtimeProof: "firecracker-kvm · 127.0.0.1 only",
  },
  {
    id: 2,
    index: "03",
    label: "Control-Plane Oracle",
    pillMeta: "external · out-of-loop",
    zone: "external",
    summary:
      "An independent control plane outside the agent loop sends a fresh token across the boundary to confirm state.",
    runtimeProof: "oracle: external · fresh-token recheck",
  },
  {
    id: 3,
    index: "04",
    label: "Signed Verdict",
    pillMeta: "proof bound · guest deleted",
    zone: "external",
    summary:
      "Cairn records a deterministic verdict tied to the immutable source digest and immediately destroys the guest.",
    runtimeProof: "verdict: signed · vm: destroyed",
  },
];

const GUARANTEES = [
  {
    figure: "0B",
    title: "Outbound egress",
    detail:
      "Network egress is severed before guest boot; verification probes execute strictly over loopback.",
  },
  {
    figure: "Out-of-loop",
    title: "Independent oracle",
    detail:
      "The execution agent never writes the final verdict; a fresh control-plane recheck confirms every marker.",
  },
  {
    figure: "Read-only",
    title: "Pinned repo audits",
    detail:
      "Static snapshots mount read-only under unprivileged UID 10001 with all Linux capabilities dropped.",
  },
  {
    figure: "Ephemeral",
    title: "Destroyed on verdict",
    detail:
      "Every Firecracker microVM and staged archive is torn down the instant the evidence bundle closes.",
  },
];

export function ContainmentPipeline() {
  const [activeId, setActiveId] = useState<number>(1);
  const current = PIPELINE_STAGES[activeId];

  return (
    <MotionConfig reducedMotion="user">
      <div className={s.pipelineStack}>
        {/* Minimal Horizontal Signal-Trace Architectural Frame */}
        <div className={s.signalFrame}>
          <span className={s.darkTickTL} aria-hidden="true" />
          <span className={s.darkTickTR} aria-hidden="true" />
          <span className={s.darkTickBL} aria-hidden="true" />
          <span className={s.darkTickBR} aria-hidden="true" />

          {/* Top Quiet Boundary Ruler */}
          <div className={s.signalRuler}>
            <span className={s.signalZoneTag}>Boundary trace</span>
            <span className={s.signalZoneMono}>
              {current.runtimeProof}
            </span>
          </div>

          {/* Hairline Signal Trace + Glass Stage Pills */}
          <div className={s.signalTrackWrap}>
            {/* Continuous 1px horizontal signal rail */}
            <div className={s.signalRailTrack} aria-hidden="true">
              <motion.div
                className={s.signalRailProgress}
                initial={false}
                animate={{
                  width: `${(activeId / (PIPELINE_STAGES.length - 1)) * 100}%`,
                }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>

            <div
              className={s.signalNodesGrid}
              role="tablist"
              aria-label="Cairn containment pipeline stages"
            >
              {PIPELINE_STAGES.map((stage, idx) => {
                const isActive = stage.id === activeId;
                const isSealed = stage.zone === "sealed";
                const isTraversed = idx < activeId;
                return (
                  <div key={stage.id} className={s.signalNodeWrap}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveId(stage.id)}
                      className={`${s.signalNodeBtn} ${
                        isActive ? s.signalNodeActive : ""
                      } ${isSealed ? s.signalNodeSealed : ""}`}
                    >
                      <div className={s.signalNodeTop}>
                        <span className={s.signalNodeIdx}>{stage.index}</span>
                        {isSealed && (
                          <span className={s.egressCutTag}>egress: off</span>
                        )}
                      </div>
                      <span className={s.signalNodeLabel}>{stage.label}</span>
                      <span className={s.signalNodeMeta}>{stage.pillMeta}</span>
                    </button>
                    {idx < PIPELINE_STAGES.length - 1 && (
                      <span
                        className={`${s.signalArrowConnector} ${
                          isTraversed ? s.signalArrowActive : ""
                        }`}
                        aria-hidden="true"
                      >
                        →
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Crisp Single-Line Stage Readout */}
          <div className={s.signalReadout} role="tabpanel">
            <p className={s.signalReadoutText}>{current.summary}</p>
          </div>
        </div>

        {/* 4 Bold Hardware Guarantees Separated by 1px Dotted Hairline Dividers */}
        <div className={s.dottedGuaranteeGrid}>
          {GUARANTEES.map((item) => (
            <div key={item.title} className={s.dottedGuaranteeCell}>
              <div className={s.guaranteeFigure}>{item.figure}</div>
              <h3 className={s.guaranteeTitle}>{item.title}</h3>
              <p className={s.guaranteeDetail}>{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </MotionConfig>
  );
}
