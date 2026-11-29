"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./sections.module.css";

function VerifyCubeIllustration() {
  return (
    <div className={s.workflowArtStage}>
      <svg
        viewBox="0 0 460 320"
        className={s.workflowArtSvg}
        role="img"
        aria-label="Extruded 3D isometric white and ink containment cube sealing a floating signal-orange crystal core above concentric orange radar rings"
      >
        <defs>
          <radialGradient id="cube-ao" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#111111" stopOpacity="0.16" />
            <stop offset="68%" stopColor="#111111" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#111111" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Concentric Signal-Orange Radar Ripples */}
        <g transform="translate(230, 236)">
          <ellipse
            cx="0"
            cy="0"
            rx="168"
            ry="50"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1"
            strokeOpacity="0.16"
            className={s.animRadarOuter}
          />
          <ellipse
            cx="0"
            cy="0"
            rx="126"
            ry="38"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1.15"
            strokeOpacity="0.3"
            className={s.animRadarMid}
          />
          <ellipse
            cx="0"
            cy="0"
            rx="84"
            ry="25"
            fill="rgba(255, 79, 24, 0.04)"
            stroke="#FF4F18"
            strokeWidth="1.3"
            strokeOpacity="0.52"
            className={s.animRadarInner}
          />
          <ellipse cx="0" cy="4" rx="78" ry="24" fill="url(#cube-ao)" />
        </g>

        {/* ============================================================
            EXTRUDED 3D ISOMETRIC CONTAINMENT CUBE (CUTAWAY CHAMBER)
            ============================================================ */}
        <g>
          {/* Inner Rear Walls & Chamber Floor (visible through cutaway window) */}
          {/* Chamber Floor */}
          <polygon
            points="230,152 292,183 230,214 168,183"
            fill="#F4F4F1"
            stroke="#111111"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          {/* Inner Rear-Left Wall */}
          <polygon
            points="168,118 230,87 230,152 168,183"
            fill="#DCDCD7"
            stroke="#111111"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          {/* Inner Rear-Right Wall */}
          <polygon
            points="230,87 292,118 292,183 230,152"
            fill="#2B2B2B"
            stroke="#111111"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />

          {/* Sealed Signal-Orange Faceted Core Crystal suspended inside chamber */}
          <g className={s.animCoreFloat}>
            {/* Subtle orange reflection ellipse on chamber floor */}
            <ellipse
              cx="230"
              cy="185"
              rx="18"
              ry="7"
              fill="#FF4F18"
              fillOpacity="0.18"
            />
            {/* Upper Left Lit Facet */}
            <polygon
              points="230,115 207,145 230,156"
              fill="#FF784E"
              stroke="#111111"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Upper Right Mid Facet */}
            <polygon
              points="230,115 253,145 230,156"
              fill="#FF4F18"
              stroke="#111111"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Lower Left Facet */}
            <polygon
              points="207,145 230,156 230,179"
              fill="#E53E0C"
              stroke="#111111"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Lower Right Shaded Facet */}
            <polygon
              points="253,145 230,156 230,179"
              fill="#B92D05"
              stroke="#111111"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Internal crystal edge highlight */}
            <line
              x1="230"
              y1="115"
              x2="230"
              y2="179"
              stroke="#111111"
              strokeWidth="1.15"
            />
          </g>

          {/* Outer Thick Architectural Walls (Mitered Frame Around Cutaway) */}
          {/* Lower Left Base Apron */}
          <polygon
            points="146,194 230,236 230,214 168,183 168,118 146,107"
            fill="#E5E5E0"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Lower Right Base Apron (Charcoal) */}
          <polygon
            points="314,194 230,236 230,214 292,183 292,118 314,107"
            fill="#1D1D1D"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Thick Cutaway Sill Faces (gives real architectural wall depth) */}
          {/* Bottom-Left Inner Sill Top */}
          <polygon
            points="168,183 230,214 230,204 176,177"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          {/* Bottom-Right Inner Sill Top */}
          <polygon
            points="292,183 230,214 230,204 284,177"
            fill="#EAEAE5"
            stroke="#111111"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />

          {/* Outer Top Collar Roof Slab (Solid Crisp White with Center Skylight Aperture) */}
          <polygon
            points="230,65 314,107 230,149 146,107"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Recessed Top Cap Lock Detail */}
          <polygon
            points="230,85 274,107 230,129 186,107"
            fill="#F4F4F0"
            stroke="#111111"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <polygon
            points="230,98 248,107 230,116 212,107"
            fill="#111111"
          />

          {/* Front Translucent Containment Glass Veil Lines (subtle architectural glazing) */}
          <line
            x1="230"
            y1="149"
            x2="230"
            y2="236"
            stroke="#111111"
            strokeWidth="1.5"
          />
          <line
            x1="146"
            y1="107"
            x2="230"
            y2="149"
            stroke="#111111"
            strokeWidth="1.5"
          />
          <line
            x1="314"
            y1="107"
            x2="230"
            y2="149"
            stroke="#111111"
            strokeWidth="1.5"
          />
        </g>
      </svg>
    </div>
  );
}

function AuditPlatesIllustration() {
  return (
    <div className={s.workflowArtStage}>
      <svg
        viewBox="0 0 460 320"
        className={s.workflowArtSvg}
        role="img"
        aria-label="Three thick extruded 3D white architectural plates stacked floating in space with a crisp signal-orange plane slicing cleanly through the middle plate above concentric orange ripples"
      >
        <defs>
          <radialGradient id="plates-ao" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#111111" stopOpacity="0.16" />
            <stop offset="68%" stopColor="#111111" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#111111" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Concentric Signal-Orange Radar Ripples */}
        <g transform="translate(230, 246)">
          <ellipse
            cx="0"
            cy="0"
            rx="168"
            ry="50"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1"
            strokeOpacity="0.16"
            className={s.animRadarOuter}
          />
          <ellipse
            cx="0"
            cy="0"
            rx="126"
            ry="38"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="1.15"
            strokeOpacity="0.3"
            className={s.animRadarMid}
          />
          <ellipse
            cx="0"
            cy="0"
            rx="84"
            ry="25"
            fill="rgba(255, 79, 24, 0.04)"
            stroke="#FF4F18"
            strokeWidth="1.3"
            strokeOpacity="0.52"
            className={s.animRadarInner}
          />
          <ellipse cx="0" cy="2" rx="82" ry="24" fill="url(#plates-ao)" />
        </g>

        {/* Vertical Alignment Axis Line Behind Plates */}
        <line
          x1="230"
          y1="42"
          x2="230"
          y2="254"
          stroke="#D0D0CC"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* ============================================================
            PLATE 3 (BOTTOM PLATE) — Thick Extruded 3D Architectural Slab
            ============================================================ */}
        <g transform="translate(0, 118)">
          {/* Left Extruded Thickness */}
          <polygon
            points="132,90 230,139 230,157 132,108"
            fill="#E5E5E0"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Right Extruded Thickness (Charcoal) */}
          <polygon
            points="230,139 328,90 328,108 230,157"
            fill="#1D1D1D"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Top White Face */}
          <polygon
            points="230,41 328,90 230,139 132,90"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Subtle architectural recess line */}
          <polygon
            points="230,57 296,90 230,123 164,90"
            fill="none"
            stroke="#D6D6D2"
            strokeWidth="1"
          />
        </g>

        {/* ============================================================
            PLATE 2 (MIDDLE PLATE) — Sliced Cleanly by Signal-Orange Plane
            ============================================================ */}
        <g transform="translate(0, 62)">
          {/* Left Extruded Thickness */}
          <polygon
            points="132,90 230,139 230,157 132,108"
            fill="#E5E5E0"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Right Extruded Thickness (Charcoal) */}
          <polygon
            points="230,139 328,90 328,108 230,157"
            fill="#1D1D1D"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Top White Face */}
          <polygon
            points="230,41 328,90 230,139 132,90"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Orange intersection seam across middle plate */}
          <polygon
            points="230,52 306,90 230,128 154,90"
            fill="rgba(255, 79, 24, 0.08)"
            stroke="#FF4F18"
            strokeWidth="1.2"
          />
        </g>

        {/* CRISP SIGNAL-ORANGE SLICING PLANE cutting horizontally across Middle Plate */}
        <g className={s.animSlicePlane}>
          <polygon
            points="230,96 364,163 230,230 96,163"
            fill="rgba(255, 79, 24, 0.13)"
            stroke="#FF4F18"
            strokeWidth="1.85"
            strokeLinejoin="round"
          />
          {/* Precision orange corner nodes on slicing plane */}
          <circle cx="96" cy="163" r="3.5" fill="#FF4F18" />
          <circle cx="364" cy="163" r="3.5" fill="#FF4F18" />
          <circle cx="230" cy="230" r="3.5" fill="#FF4F18" />
          {/* Laser intersection hairline across the slab front edges */}
          <polyline
            points="132,160 230,209 328,160"
            fill="none"
            stroke="#FF4F18"
            strokeWidth="2.2"
          />
        </g>

        {/* ============================================================
            PLATE 1 (TOP PLATE) — Floating Cleanly Above
            ============================================================ */}
        <g transform="translate(0, 6)">
          {/* Left Extruded Thickness */}
          <polygon
            points="132,90 230,139 230,157 132,108"
            fill="#E5E5E0"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Right Extruded Thickness (Charcoal) */}
          <polygon
            points="230,139 328,90 328,108 230,157"
            fill="#1D1D1D"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Top White Face */}
          <polygon
            points="230,41 328,90 230,139 132,90"
            fill="#FFFFFF"
            stroke="#111111"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Precision embossed architectural registration slots on top plate */}
          <polygon
            points="230,66 278,90 230,114 182,90"
            fill="#F5F5F2"
            stroke="#111111"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <polygon
            points="230,83 244,90 230,97 216,90"
            fill="#111111"
          />
        </g>
      </svg>
    </div>
  );
}

export function WorkflowSchematics() {
  return (
    <div className={s.workflowGrid}>
      {/* Left Card: Verify a finding */}
      <article className={`${s.workflowCard} ${s.cornerTicks}`}>
        <span className={s.tickTL} aria-hidden="true" />
        <span className={s.tickTR} aria-hidden="true" />
        <span className={s.tickBL} aria-hidden="true" />
        <span className={s.tickBR} aria-hidden="true" />

        <VerifyCubeIllustration />

        <div className={s.workflowCaption}>
          <div className={s.workflowCopy}>
            <h3 className={s.workflowTitle}>Verify a finding</h3>
            <p className={s.workflowSubtitle}>
              Execute reported exploits inside a sealed microVM with independent
              verdict confirmation.
            </p>
          </div>
          <Link href="/workspace/verifications/new" className={s.workflowBtn}>
            <span>Verify a finding</span>
            <ArrowRight size={15} strokeWidth={1.85} aria-hidden="true" />
          </Link>
        </div>
      </article>

      {/* Right Card: Audit a repository */}
      <article className={`${s.workflowCard} ${s.cornerTicks}`}>
        <span className={s.tickTL} aria-hidden="true" />
        <span className={s.tickTR} aria-hidden="true" />
        <span className={s.tickBL} aria-hidden="true" />
        <span className={s.tickBR} aria-hidden="true" />

        <AuditPlatesIllustration />

        <div className={s.workflowCaption}>
          <div className={s.workflowCopy}>
            <h3 className={s.workflowTitle}>Audit a repository</h3>
            <p className={s.workflowSubtitle}>
              Sweep pinned source snapshots read-only across six deterministic
              security checks.
            </p>
          </div>
          <Link href="/workspace/audits/new" className={s.workflowBtn}>
            <span>Audit a repository</span>
            <ArrowRight size={15} strokeWidth={1.85} aria-hidden="true" />
          </Link>
        </div>
      </article>
    </div>
  );
}
