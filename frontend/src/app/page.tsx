import type { Metadata } from "next";
import Link from "next/link";
import {
  Bricolage_Grotesque,
  IBM_Plex_Mono,
  Manrope,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { TrustStrip } from "@/components/landing/trust-strip";
import { StatsBand } from "@/components/landing/stats-band";
import { WorkflowsBand } from "@/components/landing/workflows-band";
import { ContainmentBand } from "@/components/landing/containment-band";
import { ProofBand } from "@/components/landing/proof-band";
import { WorkspaceBand } from "@/components/landing/workspace-band";
import { CtaBand } from "@/components/landing/cta-band";
import { FooterBand } from "@/components/landing/footer-band";
import s from "@/components/landing/hero.module.css";
import sec from "@/components/landing/sections.module.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

const body = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-body",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

const grotesk = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-grotesk",
  display: "swap",
});

const description =
  "Isolated exploit verification and repository audits inside hardware-isolated Firecracker microVMs.";

export const metadata: Metadata = {
  title: "Cairn — Verify Security Claims",
  description,
  openGraph: {
    title: "Cairn — Verify Security Claims",
    description,
    type: "website",
  },
};

export default function Home() {
  return (
    <div
      className={`${display.variable} ${body.variable} ${mono.variable} ${grotesk.variable}`}
    >
      {/* =================================================================
          LOCKED HERO FOUNDATION (DO NOT MODIFY)
          ================================================================= */}
      <div className={s.viewport}>
        <a className={s.skipLink} href="#main">
          Skip to content
        </a>

        <div className={s.frame}>
          <div className={s.isoGridBackdrop} aria-hidden="true" />

          {/* Quiet top utility rail with hardware isolation readout */}
          <div className={s.topRail}>
            <span className={s.regMarkLeft} aria-hidden="true" />
            <span className={s.railCode}>FIRECRACKER KVM · EGRESS: OFF</span>
            <span className={s.regMarkRight} aria-hidden="true" />
          </div>

          {/* Clean minimal top navigation */}
          <header className={s.header}>
            <div className={s.headerInner}>
              <Link href="/" aria-label="Cairn home" className={s.brandLink}>
                <Wordmark />
              </Link>

              <div className={s.navGroup}>
                <nav className={s.navLinks} aria-label="Primary navigation">
                  <Link
                    href="/operator/investigations/new"
                    className={s.navLink}
                  >
                    Verify
                  </Link>
                  <Link href="/operator/audits/new" className={s.navLink}>
                    Audit
                  </Link>
                  <Link href="/investigations" className={s.navLink}>
                    Examples
                  </Link>
                  <Link href="/guide" className={s.navLink}>
                    Guide
                  </Link>
                </nav>

                <span className={s.navDivider} aria-hidden="true" />

                <Link href="/operator" className={s.navWorkspace}>
                  <span className={s.navWorkspaceDot} aria-hidden="true" />
                  <span>Open workspace</span>
                  <ArrowUpRight
                    size={14}
                    strokeWidth={1.8}
                    className={s.navWorkspaceIcon}
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>

            <span className={s.regMarkLeft} aria-hidden="true" />
            <span className={s.regMarkRight} aria-hidden="true" />
          </header>

          {/* Sparse, architectural hero stage */}
          <main id="main" tabIndex={-1} className={s.heroStage}>
            <div className={s.heroInner}>
              <div className={s.heroCopy}>
                {/* Minimal containment bracket + center proof marker */}
                <svg
                  className={s.verifyMark}
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M2 7V2H7M13 2H18V7M18 13V18H13M7 18H2V13"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="square"
                  />
                  <rect x="8" y="8" width="4" height="4" fill="currentColor" />
                </svg>

                <h1 className={s.heroTitle}>Verify Security Claims</h1>

                <p className={s.heroLead}>
                  Test reported vulnerabilities and audit source snapshots
                  inside air-gapped Firecracker microVMs. Cairn confirms
                  exploitability from outside the sandbox and delivers a
                  reproducible proof bundle.
                </p>

                <div className={s.heroActions}>
                  <Link
                    href="/operator/investigations/new"
                    className={s.btnPrimary}
                  >
                    <span>Verify a finding</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.85}
                      className={s.btnArrowInline}
                      aria-hidden="true"
                    />
                  </Link>

                  <Link href="/operator/audits/new" className={s.btnSecondary}>
                    <span>Audit a repository</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.85}
                      className={s.btnArrowInline}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>

              <div className={s.heroArtwork}>
                <img
                  src="/art/cairn-isolation-stack.png"
                  alt="Isometric cutaway of a three-tier Firecracker microVM isolation stack: dark host hardware base, sealed glass code-execution chamber on ceramic isolation standoffs, and an overhead optical verification cap producing a verified proof tile"
                  className={s.heroArtworkImg}
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <span className={s.regMarkLeft} aria-hidden="true" />
            <span className={s.regMarkRight} aria-hidden="true" />
          </main>

          {/* Simple monochrome grayscale trust strip */}
          <TrustStrip />
        </div>
      </div>

      {/* =================================================================
          BELOW-THE-FOLD — ALL 7 SECTIONS IN ORDER
          ================================================================= */}
      <div className={sec.belowFold}>
        <StatsBand />
        <WorkflowsBand />
        <ContainmentBand />
        <ProofBand />
        <WorkspaceBand />
        <CtaBand />
        <FooterBand />
      </div>
    </div>
  );
}
