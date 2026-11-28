"use client";

import { useEffect, useState } from "react";
import { MotionConfig, motion } from "framer-motion";
import s from "./sections.module.css";

type RuntimeStage = {
  id: number;
  title: string;
  tag: string;
  guarantee: string;
  runtimeMarker: string;
  centerX: number;
};

const RUNTIME_STAGES: RuntimeStage[] = [
  {
    id: 0,
    title: "Intake",
    tag: "STAGE 01",
    guarantee:
      "Source snapshot or vulnerability claim enters read-only and is SHA-256 hashed before boot.",
    runtimeMarker: "mount: ro · sha256-framed-v2",
    centerX: 145,
  },
  {
    id: 1,
    title: "MicroVM Isolation",
    tag: "STAGE 02",
    guarantee:
      "Untrusted code boots inside a sealed Firecracker microVM with outbound egress physically severed.",
    runtimeMarker: "guest: firecracker-kvm · egress: blocked",
    centerX: 425,
  },
  {
    id: 2,
    title: "Independent Oracle",
    tag: "STAGE 03",
    guarantee:
      "An external control-plane probe verifies state across the boundary wall outside the agent loop.",
    runtimeMarker: "oracle: external · fresh-token recheck",
    centerX: 705,
  },
  {
    id: 3,
    title: "Signed Verdict",
    tag: "STAGE 04",
    guarantee:
      "Cairn emits deterministic proof bound to the source digest and dissolves the ephemeral guest.",
    runtimeMarker: "verdict: signed · guest: deleted",
    centerX: 985,
  },
];

export function RuntimeTelemetrySchematic() {
  const [activeStage, setActiveStage] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setInterval(() => {
      setActiveStage((prev) => (prev + 1) % RUNTIME_STAGES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [autoPlay]);

  const current = RUNTIME_STAGES[activeStage];

  function handleSelectStage(index: number) {
    setAutoPlay(false);
    setActiveStage(index);
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={`${s.telemetryChassis} ${s.cadFrame}`}>
        <span className={s.cadTL} aria-hidden="true" />
        <span className={s.cadTR} aria-hidden="true" />
        <span className={s.cadBL} aria-hidden="true" />
        <span className={s.cadBR} aria-hidden="true" />

        {/* Top Telemetry Strip */}
        <div className={s.telemetryTopBar}>
          <span className={s.techMarkerDark}>
            TELEMETRY CIRCUIT // 4-STAGE BOUNDARY TRACE
          </span>
          <div className={s.telemetryControls}>
            <span className={s.techMarkerDark}>
              {autoPlay ? "signal: continuous loop" : "signal: manual inspect"}
            </span>
            <button
              type="button"
              onClick={() => setAutoPlay((prev) => !prev)}
              className={s.loopToggleBtn}
            >
              {autoPlay ? "Pause trace" : "Resume trace"}
            </button>
          </div>
        </div>

        {/* 80% Visual Motion Schematic SVG */}
        <div className={s.telemetryCanvasWrap}>
          <svg
            viewBox="0 0 1130 290"
            className={s.telemetrySvg}
            role="img"
            aria-label="Interactive 4-stage execution circuit: Intake, MicroVM Isolation, Independent Oracle, and Signed Verdict"
          >
            <defs>
              <linearGradient
                id="trace-active-grad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor="#166e60" />
                <stop offset="100%" stopColor="#38bda4" />
              </linearGradient>
            </defs>

            {/* Horizontal circuit bus line across all 4 stages (dedicated channel between icons and labels) */}
            <line
              x1="40"
              y1="164"
              x2="1090"
              y2="164"
              stroke="rgba(239, 245, 244, 0.14)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />

            {/* Illuminated progress trace up to active stage (Framer Motion transition) */}
            <motion.line
              x1="145"
              y1="164"
              x2={current.centerX}
              y2="164"
              stroke="url(#trace-active-grad)"
              strokeWidth="2.5"
              animate={{ x2: current.centerX }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            />

            {/* Precision bus terminal pads at each stage center */}
            {RUNTIME_STAGES.map((stage) => (
              <circle
                key={`pad-${stage.id}`}
                cx={stage.centerX}
                cy="164"
                r="4"
                fill={stage.id <= activeStage ? "#166e60" : "#111a19"}
                stroke={
                  stage.id <= activeStage
                    ? "#38bda4"
                    : "rgba(239, 245, 244, 0.28)"
                }
                strokeWidth="1.25"
              />
            ))}

            {/* STAGE 1: INTAKE */}
            <g
              onClick={() => handleSelectStage(0)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x="45"
                y="48"
                width="200"
                height="196"
                fill={
                  activeStage === 0
                    ? "rgba(22, 110, 96, 0.16)"
                    : "rgba(18, 28, 26, 0.72)"
                }
                stroke={
                  activeStage === 0 ? "#38bda4" : "rgba(239, 245, 244, 0.16)"
                }
                strokeWidth={activeStage === 0 ? 1.75 : 1}
              />
              <path
                d="M45 60V48H57M233 48H245V60M245 232V244H233M57 244H45V232"
                stroke={
                  activeStage === 0 ? "#38bda4" : "rgba(239, 245, 244, 0.35)"
                }
                strokeWidth="1.5"
                fill="none"
              />
              <g transform="translate(105, 68)">
                <polygon
                  points="40,0 78,20 40,40 2,20"
                  fill="none"
                  stroke={activeStage === 0 ? "#38bda4" : "#8ba09b"}
                  strokeWidth="1.4"
                />
                <polyline
                  points="2,34 40,54 78,34"
                  fill="none"
                  stroke={activeStage === 0 ? "#eff5f4" : "#5e706c"}
                  strokeWidth="1.25"
                />
                <polyline
                  points="2,48 40,68 78,48"
                  fill="none"
                  stroke={activeStage === 0 ? "#38bda4" : "#5e706c"}
                  strokeWidth="1.25"
                />
              </g>
              <text
                x="145"
                y="202"
                textAnchor="middle"
                fill="#eff5f4"
                fontSize="14"
                fontWeight="600"
                fontFamily="var(--font-grotesk), sans-serif"
              >
                Intake
              </text>
              <text
                x="145"
                y="222"
                textAnchor="middle"
                fill={activeStage === 0 ? "#38bda4" : "#788b87"}
                fontSize="10.5"
                fontFamily="var(--font-mono), monospace"
              >
                read-only · sha256
              </text>
            </g>

            {/* STAGE 2: MICROVM ISOLATION */}
            <g
              onClick={() => handleSelectStage(1)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x="315"
                y="42"
                width="220"
                height="208"
                fill={
                  activeStage === 1
                    ? "rgba(22, 110, 96, 0.2)"
                    : "rgba(18, 28, 26, 0.72)"
                }
                stroke={
                  activeStage === 1 ? "#38bda4" : "rgba(56, 189, 164, 0.34)"
                }
                strokeWidth={activeStage === 1 ? 2 : 1.25}
              />
              <rect
                x="325"
                y="52"
                width="200"
                height="188"
                fill="none"
                stroke="rgba(56, 189, 164, 0.22)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {/* Blocked egress arrows top & bottom */}
              <g>
                <line
                  x1="425"
                  y1="42"
                  x2="425"
                  y2="18"
                  stroke="#e06156"
                  strokeWidth="1.4"
                />
                <path
                  d="M418 22 L432 34 M432 22 L418 34"
                  stroke="#e06156"
                  strokeWidth="1.6"
                />
                <text
                  x="442"
                  y="27"
                  fill="#e06156"
                  fontSize="9.5"
                  fontFamily="var(--font-mono), monospace"
                >
                  EGRESS OFF
                </text>

                <line
                  x1="425"
                  y1="250"
                  x2="425"
                  y2="274"
                  stroke="#e06156"
                  strokeWidth="1.4"
                />
                <path
                  d="M418 258 L432 270 M432 258 L418 270"
                  stroke="#e06156"
                  strokeWidth="1.6"
                />
              </g>
              <g transform="translate(387, 70)">
                <rect
                  x="8"
                  y="8"
                  width="60"
                  height="52"
                  fill="rgba(9, 14, 13, 0.85)"
                  stroke={activeStage === 1 ? "#38bda4" : "#8ba09b"}
                  strokeWidth="1.5"
                />
                <rect
                  x="24"
                  y="22"
                  width="28"
                  height="24"
                  fill="none"
                  stroke={activeStage === 1 ? "#eff5f4" : "#5e706c"}
                  strokeWidth="1.2"
                />
                <rect x="34" y="30" width="8" height="8" fill="#38bda4" />
              </g>
              <text
                x="425"
                y="202"
                textAnchor="middle"
                fill="#eff5f4"
                fontSize="14"
                fontWeight="600"
                fontFamily="var(--font-grotesk), sans-serif"
              >
                MicroVM Isolation
              </text>
              <text
                x="425"
                y="222"
                textAnchor="middle"
                fill={activeStage === 1 ? "#38bda4" : "#788b87"}
                fontSize="10.5"
                fontFamily="var(--font-mono), monospace"
              >
                firecracker · 127.0.0.1
              </text>
            </g>

            {/* STAGE 3: INDEPENDENT ORACLE */}
            <g
              onClick={() => handleSelectStage(2)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x="605"
                y="48"
                width="200"
                height="196"
                fill={
                  activeStage === 2
                    ? "rgba(22, 110, 96, 0.16)"
                    : "rgba(18, 28, 26, 0.72)"
                }
                stroke={
                  activeStage === 2 ? "#38bda4" : "rgba(239, 245, 244, 0.16)"
                }
                strokeWidth={activeStage === 2 ? 1.75 : 1}
              />
              <path
                d="M605 60V48H617M793 48H805V60M805 232V244H793M617 244H605V232"
                stroke={
                  activeStage === 2 ? "#38bda4" : "rgba(239, 245, 244, 0.35)"
                }
                strokeWidth="1.5"
                fill="none"
              />
              <g transform="translate(652, 68)">
                <line
                  x1="53"
                  y1="0"
                  x2="53"
                  y2="68"
                  stroke="#38bda4"
                  strokeWidth="1.75"
                  strokeDasharray="4 3"
                />
                <circle
                  cx="84"
                  cy="34"
                  r="15"
                  fill="none"
                  stroke={activeStage === 2 ? "#38bda4" : "#8ba09b"}
                  strokeWidth="1.4"
                />
                <circle cx="84" cy="34" r="4" fill="#38bda4" />
                <line
                  x1="69"
                  y1="34"
                  x2="22"
                  y2="34"
                  stroke="#38bda4"
                  strokeWidth="1.75"
                  className={activeStage === 2 ? s.animSoftPulse : undefined}
                />
                <rect
                  x="10"
                  y="24"
                  width="18"
                  height="20"
                  fill="none"
                  stroke={activeStage === 2 ? "#eff5f4" : "#6c807c"}
                  strokeWidth="1.3"
                />
              </g>
              <text
                x="705"
                y="202"
                textAnchor="middle"
                fill="#eff5f4"
                fontSize="14"
                fontWeight="600"
                fontFamily="var(--font-grotesk), sans-serif"
              >
                Independent Oracle
              </text>
              <text
                x="705"
                y="222"
                textAnchor="middle"
                fill={activeStage === 2 ? "#38bda4" : "#788b87"}
                fontSize="10.5"
                fontFamily="var(--font-mono), monospace"
              >
                external · out-of-loop
              </text>
            </g>

            {/* STAGE 4: SIGNED VERDICT */}
            <g
              onClick={() => handleSelectStage(3)}
              style={{ cursor: "pointer" }}
            >
              <rect
                x="885"
                y="48"
                width="200"
                height="196"
                fill={
                  activeStage === 3
                    ? "rgba(22, 110, 96, 0.18)"
                    : "rgba(18, 28, 26, 0.72)"
                }
                stroke={
                  activeStage === 3 ? "#38bda4" : "rgba(239, 245, 244, 0.16)"
                }
                strokeWidth={activeStage === 3 ? 1.75 : 1}
              />
              <path
                d="M885 60V48H897M1073 48H1085V60M1085 232V244H1073M897 244H885V232"
                stroke={
                  activeStage === 3 ? "#38bda4" : "rgba(239, 245, 244, 0.35)"
                }
                strokeWidth="1.5"
                fill="none"
              />
              <g transform="translate(947, 68)">
                <rect
                  x="0"
                  y="4"
                  width="76"
                  height="60"
                  fill="none"
                  stroke="rgba(239, 245, 244, 0.25)"
                  strokeWidth="1.2"
                  strokeDasharray="4 5"
                  className={activeStage === 3 ? s.animSoftPulse : undefined}
                />
                <rect
                  x="16"
                  y="16"
                  width="44"
                  height="36"
                  fill={
                    activeStage === 3 ? "#166e60" : "rgba(22, 110, 96, 0.35)"
                  }
                  stroke="#38bda4"
                  strokeWidth="1.5"
                />
                <path
                  d="M29 34.5 L35.5 41 L48 27.5"
                  stroke="#eff5f4"
                  strokeWidth="2"
                  fill="none"
                  strokeLinecap="square"
                />
              </g>
              <text
                x="985"
                y="202"
                textAnchor="middle"
                fill="#eff5f4"
                fontSize="14"
                fontWeight="600"
                fontFamily="var(--font-grotesk), sans-serif"
              >
                Signed Verdict
              </text>
              <text
                x="985"
                y="222"
                textAnchor="middle"
                fill={activeStage === 3 ? "#38bda4" : "#788b87"}
                fontSize="10.5"
                fontFamily="var(--font-mono), monospace"
              >
                proof emitted · vm deleted
              </text>
            </g>

            {/* Live Animated Signal Packet gliding step-by-step via Framer Motion */}
            <motion.g
              animate={{ x: current.centerX - 145 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <circle
                cx="145"
                cy="164"
                r="13"
                fill="rgba(56, 189, 164, 0.22)"
              />
              <rect
                x="139"
                y="158"
                width="12"
                height="12"
                fill="#38bda4"
                stroke="#0d1413"
                strokeWidth="2"
              />
            </motion.g>
          </svg>
        </div>

        {/* Interactive Stage Selector Bar */}
        <div
          className={s.telemetryTabs}
          role="tablist"
          aria-label="Execution lifecycle stages"
        >
          {RUNTIME_STAGES.map((stage) => {
            const isSelected = stage.id === activeStage;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectStage(stage.id)}
                className={`${s.telemetryTabBtn} ${isSelected ? s.telemetryTabActive : ""}`}
              >
                <span className={s.telemetryTabTag}>{stage.tag}</span>
                <span className={s.telemetryTabTitle}>{stage.title}</span>
              </button>
            );
          })}
        </div>

        {/* Single-Line Guarantee Readout */}
        <div className={s.telemetryGuaranteeBar} role="tabpanel">
          <p className={s.telemetryGuaranteeText}>{current.guarantee}</p>
          <span className={s.telemetryRuntimeMarker}>
            {current.runtimeMarker}
          </span>
        </div>
      </div>
    </MotionConfig>
  );
}
