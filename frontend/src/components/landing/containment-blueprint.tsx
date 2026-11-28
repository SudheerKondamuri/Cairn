"use client";

import { useState } from "react";
import { ISOLATION_GUARANTEES } from "@/lib/landing-data";
import s from "./sections.module.css";

type PinCoords = {
  index: string;
  left: string;
  top: string;
  ariaLabel: string;
};

// Coordinates aligned directly to the 4 physical strata of cairn-isolation-stack.png:
// 01 = dark host hardware base & ceramic isolation standoffs (bottom)
// 02 = closed mechanical network shutter on right glass wall (egress off)
// 03 = stacked white code layers inside the sealed glass chamber (read-only mounts)
// 04 = overhead optical verification lens & teal proof tile (independent recheck)
const LAYER_PINS: PinCoords[] = [
  {
    index: "01",
    left: "28%",
    top: "82%",
    ariaLabel: "Layer 01: Hardware microVM boundary and host isolation standoffs",
  },
  {
    index: "02",
    left: "82%",
    top: "58%",
    ariaLabel: "Layer 02: Closed network shutter with egress disabled",
  },
  {
    index: "03",
    left: "36%",
    top: "55%",
    ariaLabel: "Layer 03: Read-only source code layers mounted inside chamber",
  },
  {
    index: "04",
    left: "65%",
    top: "21%",
    ariaLabel: "Layer 04: Overhead independent verification cap and proof seal",
  },
];

export function ContainmentBlueprint() {
  const [activeIndex, setActiveIndex] = useState("01");

  return (
    <div className={s.blueprintGrid}>
      <div className={s.blueprintStage}>
        <div className={s.blueprintCanvas}>
          <img
            src="/art/cairn-isolation-stack.png"
            alt="Annotated isometric cutaway of Cairn's isolation boundary: host hardware base (01), egress-sealed glass chamber (02), read-only source layers (03), and independent overhead verification cap (04)"
            className={s.blueprintImg}
            referrerPolicy="no-referrer"
          />

          {LAYER_PINS.map((pin) => {
            const isActive = pin.index === activeIndex;
            return (
              <button
                key={pin.index}
                type="button"
                onClick={() => setActiveIndex(pin.index)}
                aria-label={pin.ariaLabel}
                aria-pressed={isActive}
                style={{ left: pin.left, top: pin.top }}
                className={`${s.calloutPin} ${isActive ? s.calloutPinActive : ""}`}
              >
                {pin.index}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className={s.blueprintLedger}
        aria-label="Isolation boundary guarantees"
      >
        {ISOLATION_GUARANTEES.map((item) => {
          const isActive = item.index === activeIndex;
          return (
            <button
              key={item.index}
              type="button"
              onClick={() => setActiveIndex(item.index)}
              aria-pressed={isActive}
              className={`${s.blueprintRow} ${isActive ? s.blueprintRowActive : ""}`}
            >
              <span className={s.blueprintNum}>{item.index}</span>
              <div>
                <div className={s.blueprintRowTop}>
                  <span className={s.blueprintRowTitle}>{item.title}</span>
                  <span className={s.blueprintPrimitive}>{item.primitive}</span>
                </div>
                <p className={s.blueprintRowDesc}>{item.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
