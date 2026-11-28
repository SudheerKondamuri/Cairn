"use client";

import s from "./sections.module.css";

const METRICS = [
  { value: "0ms", label: "Outbound egress" },
  { value: "100%", label: "MicroVM isolation" },
  { value: "6", label: "Deterministic checks" },
];

export function StakesSchematic() {
  return (
    <div className={s.isolationStage}>
      {/* Open-canvas floating extruded 3D vault block over concentric signal-orange radar ellipses (ZERO boxes) */}
      <div className={s.vaultIllustrationWrap}>
        <svg
          viewBox="0 0 960 410"
          className={s.vaultSvg}
          role="img"
          aria-label="Isometric architectural vault block floating over concentric signal-orange radar rings, stopping an incoming orange vector arrow cleanly at its outer wall while the surrounding field remains untouched"
        >
          <defs>
            {/* Subtle architectural warm-stone shading for top & left faces */}
            <linearGradient
              id="vault-top-grad"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F1F1EE" />
            </linearGradient>
            <linearGradient
              id="vault-left-grad"
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#E6E6E2" />
              <stop offset="100%" stopColor="#D7D7D2" />
            </linearGradient>
            <linearGradient
              id="vault-right-grad"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#262626" />
              <stop offset="100%" stopColor="#141414" />
            </linearGradient>
            <radialGradient id="vault-shadow-grad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#111111" stopOpacity="0.16" />
              <stop offset="68%" stopColor="#111111" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#111111" stopOpacity="0" />
            </radialGradient>
            <linearGradient
              id="orange-vector-trail"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#FF4F18" stopOpacity="0.12" />
              <stop offset="55%" stopColor="#FF4F18" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#FF4F18" stopOpacity="1" />
            </linearGradient>
          </defs>

          {/* Concentric Signal-Orange Radar Ellipses floating on open light-stone canvas */}
          <g transform="translate(505, 290)">
            <ellipse
              cx="0"
              cy="0"
              rx="355"
              ry="104"
              fill="none"
              stroke="#FF4F18"
              strokeWidth="1"
              strokeOpacity="0.16"
              className={s.animRadarOuter}
            />
            <ellipse
              cx="0"
              cy="0"
              rx="276"
              ry="81"
              fill="none"
              stroke="#FF4F18"
              strokeWidth="1.1"
              strokeOpacity="0.26"
              className={s.animRadarMid}
            />
            <ellipse
              cx="0"
              cy="0"
              rx="200"
              ry="58"
              fill="none"
              stroke="#FF4F18"
              strokeWidth="1.2"
              strokeOpacity="0.4"
              className={s.animRadarInner}
            />
            <ellipse
              cx="0"
              cy="0"
              rx="132"
              ry="38"
              fill="rgba(255, 79, 24, 0.04)"
              stroke="#FF4F18"
              strokeWidth="1.35"
              strokeOpacity="0.58"
            />
            {/* Delicate isometric axis crosshairs beneath the monolith */}
            <line
              x1="-385"
              y1="0"
              x2="385"
              y2="0"
              stroke="#D0D0CC"
              strokeWidth="0.9"
            />
            <line
              x1="0"
              y1="-114"
              x2="0"
              y2="114"
              stroke="#D0D0CC"
              strokeWidth="0.9"
            />
            {/* Grounded ambient contact shadow beneath floating monolith */}
            <ellipse
              cx="0"
              cy="2"
              rx="138"
              ry="42"
              fill="url(#vault-shadow-grad)"
            />
          </g>

          {/* Calm untouched host horizon markers on the far right */}
          <g opacity="0.72">
            <line
              x1="670"
              y1="234"
              x2="834"
              y2="234"
              stroke="#D0D0CC"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <circle
              cx="842"
              cy="234"
              r="3.5"
              fill="#FFFFFF"
              stroke="#111111"
              strokeWidth="1.4"
            />
            <circle cx="888" cy="208" r="2.2" fill="#111111" opacity="0.35" />
            <line
              x1="845"
              y1="232"
              x2="886"
              y2="209"
              stroke="#D0D0CC"
              strokeWidth="1"
            />
          </g>

          {/* ==========================================================
              EXTRUDED 3D ARCHITECTURAL VAULT MONOLITH
              True 30° isometric projection, 1.5px #111111 ink outlines
              ========================================================== */}
          <g>
            {/* Base stepped architectural plinth */}
            {/* Plinth Left Face */}
            <polygon
              points="364,234 505,305 505,323 364,252"
              fill="#D9D9D4"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Plinth Right Face */}
            <polygon
              points="505,305 646,234 646,252 505,323"
              fill="#191919"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Plinth Top Ledge */}
            <polygon
              points="505,163 646,234 505,305 364,234"
              fill="#F3F3F0"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />

            {/* Main Thick Outer Vault Body */}
            {/* Left-Front Extruded Slab Face (Stone) */}
            <polygon
              points="382,126 505,188 505,292 382,230"
              fill="url(#vault-left-grad)"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />

            {/* Thick Outer Shield Buttress Slab on the Left Face (where the orange arrow strikes) */}
            <polygon
              points="362,136 382,126 382,230 362,240"
              fill="#232323"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon
              points="362,136 474,192 474,296 362,240"
              fill="#ECECE8"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Top bevel of thick shield slab */}
            <polygon
              points="362,136 382,126 494,182 474,192"
              fill="#FFFFFF"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Right thickness edge of shield slab */}
            <polygon
              points="474,192 494,182 494,286 474,296"
              fill="#1E1E1E"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />

            {/* Subtle architectural seam lines recessed into the outer shield slab */}
            <line
              x1="376"
              y1="164"
              x2="458"
              y2="205"
              stroke="#B5B5AF"
              strokeWidth="1"
            />
            <line
              x1="376"
              y1="224"
              x2="458"
              y2="265"
              stroke="#B5B5AF"
              strokeWidth="1"
            />
            {/* Precision fastener ticks on the outer slab */}
            <circle cx="378" cy="154" r="2" fill="#111111" />
            <circle cx="458" cy="194" r="2" fill="#111111" />
            <circle cx="378" cy="234" r="2" fill="#111111" />
            <circle cx="458" cy="274" r="2" fill="#111111" />

            {/* Right-Front Extruded Vault Wall (Deep Charcoal) */}
            <polygon
              points="505,188 628,126 628,230 505,292"
              fill="url(#vault-right-grad)"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Crisp vertical architectural louver ribs on charcoal face */}
            <line
              x1="538"
              y1="172"
              x2="538"
              y2="274"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
            />
            <line
              x1="568"
              y1="157"
              x2="568"
              y2="259"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
            />
            <line
              x1="598"
              y1="142"
              x2="598"
              y2="244"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
            />

            {/* Main Vault Roof Slab (Crisp White) */}
            <polygon
              points="505,64 628,126 505,188 382,126"
              fill="url(#vault-top-grad)"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />

            {/* Upper Stepped Architectural Cap Block */}
            {/* Cap Left Face */}
            <polygon
              points="435,100 505,135 505,155 435,120"
              fill="#E5E5E0"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Cap Right Face */}
            <polygon
              points="505,135 575,100 575,120 505,155"
              fill="#1E1E1E"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Cap Top Plane */}
            <polygon
              points="505,65 575,100 505,135 435,100"
              fill="#FFFFFF"
              stroke="#111111"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Recessed inner cap seal detail */}
            <polygon
              points="505,83 538,100 505,117 472,100"
              fill="#F4F4F1"
              stroke="#111111"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            <polygon
              points="505,94 516,100 505,106 494,100"
              fill="#111111"
            />
          </g>

          {/* ==========================================================
              INCOMING SIGNAL-ORANGE VECTOR ARROW STOPPING DEAD AT WALL
              ========================================================== */}
          <g>
            {/* Subtle dashed approach trajectory from left */}
            <line
              x1="104"
              y1="286"
              x2="372"
              y2="210"
              stroke="#FF4F18"
              strokeWidth="1"
              strokeOpacity="0.28"
              strokeDasharray="4 4"
            />

            {/* Bold Signal-Orange Vector Shaft halting flush against the thick outer slab */}
            <line
              x1="168"
              y1="268"
              x2="378"
              y2="208"
              stroke="url(#orange-vector-trail)"
              strokeWidth="2.75"
              strokeLinecap="square"
            />

            {/* Animated Signal-Orange Vector Pulse traveling along shaft and halting at wall */}
            <g className={s.animVectorStrike}>
              <line
                x1="184"
                y1="263.4"
                x2="236"
                y2="248.5"
                stroke="#FF4F18"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </g>

            {/* Crisp Arrowhead arrested flush against outer wall face */}
            <polygon
              points="386,205.5 368,202 372.5,216.5"
              fill="#FF4F18"
              stroke="#111111"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />

            {/* Vertical Hard-Stop Arrest Bar & Impact Ripple right on the slab surface */}
            <line
              x1="391"
              y1="184"
              x2="391"
              y2="226"
              stroke="#FF4F18"
              strokeWidth="2.2"
            />
            <ellipse
              cx="392"
              cy="205"
              rx="10"
              ry="20"
              fill="none"
              stroke="#FF4F18"
              strokeWidth="1.5"
              className={s.animImpactRipple}
            />
            <circle
              cx="392"
              cy="205"
              r="4.2"
              fill="#FF4F18"
              stroke="#111111"
              strokeWidth="1.2"
            />

            {/* Origin anchor node on far left */}
            <circle
              cx="166"
              cy="268.5"
              r="4"
              fill="#FFFFFF"
              stroke="#FF4F18"
              strokeWidth="1.6"
            />
          </g>
        </svg>
      </div>

      {/* Bottom Row: 3 oversized jet-black display numbers separated only by thin #D6D6D2 hairlines */}
      <div className={s.metricsRow}>
        {METRICS.map((item) => (
          <div key={item.label} className={s.metricItem}>
            <span className={s.metricValue}>{item.value}</span>
            <span className={s.metricLabel}>{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
