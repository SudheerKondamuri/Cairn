"use client";

import { useState } from "react";
import s from "./sections.module.css";

type ContainmentLayer = {
  id: string;
  shortNum: string;
  title: string;
  marker: string;
  guarantee: string;
  left: string;
  top: string;
  ariaLabel: string;
};

const LAYERS: ContainmentLayer[] = [
  {
    id: "01",
    shortNum: "1",
    title: "Hardware microVM boundary",
    marker: "firecracker-kvm",
    guarantee: "Dedicated ephemeral Firecracker guest destroyed after every run.",
    left: "28%",
    top: "82%",
    ariaLabel: "Layer 1: Hardware microVM boundary and host isolation standoffs",
  },
  {
    id: "02",
    shortNum: "2",
    title: "Air-gapped network policy",
    marker: "egress: blocked · 127.0.0.1",
    guarantee: "Outbound egress severed before boot; probes run strictly on loopback.",
    left: "82%",
    top: "58%",
    ariaLabel: "Layer 2: Closed network shutter with egress disabled",
  },
  {
    id: "03",
    shortNum: "3",
    title: "Read-only source staging",
    marker: "/scan/input:ro · UID 10001",
    guarantee: "Snapshots mount read-only inside an unprivileged, capability-dropped scanner.",
    left: "36%",
    top: "55%",
    ariaLabel: "Layer 3: Read-only source code layers mounted inside chamber",
  },
  {
    id: "04",
    shortNum: "4",
    title: "Independent verification oracle",
    marker: "oracle: out-of-loop",
    guarantee: "External control plane confirms every marker strictly outside the agent loop.",
    left: "65%",
    top: "21%",
    ariaLabel: "Layer 4: Overhead independent verification cap and proof seal",
  },
];

export function ContainmentBlueprint() {
  const [activeId, setActiveId] = useState("01");

  return (
    <div className={s.blueprintGrid}>
      <div className={`${s.blueprintStage} ${s.cadFrame}`}>
        <span className={s.cadTL} aria-hidden="true" />
        <span className={s.cadTR} aria-hidden="true" />
        <span className={s.cadBL} aria-hidden="true" />
        <span className={s.cadBR} aria-hidden="true" />

        <div className={s.blueprintStageMeta}>
          <span className={s.techMarkerLight}>STACK // 4-LAYER CUTAWAY</span>
          <span className={s.techMarkerLight}>layer: 0{LAYERS.findIndex((l) => l.id === activeId) + 1}</span>
        </div>

        <div className={s.blueprintCanvas}>
          <img
            src="/art/cairn-isolation-stack.png"
            alt="Annotated isometric cutaway of Cairn's isolation boundary: host hardware base (1), egress-sealed glass chamber (2), read-only source layers (3), and independent overhead verification cap (4)"
            className={s.blueprintImg}
            referrerPolicy="no-referrer"
          />

          {LAYERS.map((layer) => {
            const isActive = layer.id === activeId;
            return (
              <button
                key={layer.id}
                type="button"
                onClick={() => setActiveId(layer.id)}
                aria-label={layer.ariaLabel}
                aria-pressed={isActive}
                style={{ left: layer.left, top: layer.top }}
                className={`${s.calloutPin} ${isActive ? s.calloutPinActive : ""}`}
              >
                {layer.shortNum}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={`${s.blueprintLedger} ${s.cadFrame}`}
        aria-label="Isolation boundary guarantees"
      >
        <span className={s.cadTL} aria-hidden="true" />
        <span className={s.cadTR} aria-hidden="true" />
        <span className={s.cadBL} aria-hidden="true" />
        <span className={s.cadBR} aria-hidden="true" />

        {LAYERS.map((layer) => {
          const isActive = layer.id === activeId;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => setActiveId(layer.id)}
              aria-pressed={isActive}
              className={`${s.blueprintRow} ${isActive ? s.blueprintRowActive : ""}`}
            >
              <span className={s.blueprintNum}>{layer.shortNum}</span>
              <div className={s.blueprintRowBody}>
                <div className={s.blueprintRowTop}>
                  <span className={s.blueprintRowTitle}>{layer.title}</span>
                  <span className={s.blueprintMarker}>{layer.marker}</span>
                </div>
                <p className={s.blueprintRowDesc}>{layer.guarantee}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
