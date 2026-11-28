import type { Metadata } from "next";
import Link from "next/link";
import {
  Bricolage_Grotesque,
  IBM_Plex_Mono,
  Manrope,
} from "next/font/google";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { TrustStrip } from "@/components/landing/trust-strip";
import { HowItWorksFlow } from "@/components/landing/how-it-works-flow";
import { EvidenceWalkthrough } from "@/components/landing/evidence-walkthrough";
import { ContainmentBlueprint } from "@/components/landing/containment-blueprint";
import {
  COVERAGE_CLASSES,
  getEvidenceConsoleCases,
} from "@/lib/landing-data";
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
  const evidenceCases = getEvidenceConsoleCases();

  return (
    <div className={`${display.variable} ${body.variable} ${mono.variable}`}>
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
                  Isolated exploit verification and repository audits inside
                  Firecracker microVMs.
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
          BELOW-THE-FOLD LANDING SECTIONS (1–8)
          ================================================================= */}
      <div className={sec.belowFold}>
        {/* SECTION 1: STAKES / PROBLEM & MEASURED PROOF */}
        <section
          id="stakes"
          className={sec.bandLight}
          aria-labelledby="stakes-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.stakesTop}>
                <div className={sec.stakesMeta}>
                  <span className={sec.monoTag}>01 · The Problem</span>
                  <span className={sec.stakesNote}>
                    Measured across Cairn&apos;s 20-run evaluation matrix.
                  </span>
                </div>

                <div>
                  <h2 id="stakes-heading" className={sec.stakesThesis}>
                    Security teams cannot tell which reports and pull requests
                    are real without running them by hand
                  </h2>
                  <p className={sec.stakesBody}>
                    Manual reproduction is slow to stage, risky to run on a
                    developer laptop or shared runner, and easy to misread when
                    a route, build flag, or patch differs from the report. Cairn
                    executes against the exact revision inside a sealed microVM
                    so triage ends with verifiable proof instead of guesswork.
                  </p>
                </div>
              </div>

              <div className={sec.statLedger}>
                <div className={sec.statCol}>
                  <div className={sec.statValueRow}>
                    <span className={sec.statFigure}>0</span>
                    <span className={sec.statUnit}>false positives</span>
                  </div>
                  <h3 className={sec.statLabel}>
                    20-run evaluation matrix
                  </h3>
                  <p className={sec.statContext}>
                    8 true positives, 9 true negatives, and 0 false positives.
                    An independent control-plane oracle confirms every positive
                    verdict outside the agent loop.
                  </p>
                </div>

                <div className={sec.statCol}>
                  <div className={sec.statValueRow}>
                    <span className={sec.statFigure}>9.1s</span>
                    <span className={sec.statUnit}>median boot</span>
                  </div>
                  <h3 className={sec.statLabel}>
                    MicroVM boot-to-ready time
                  </h3>
                  <p className={sec.statContext}>
                    Dedicated Celesto Firecracker guest provisioned from cold
                    start with outbound networking sealed off before the subject
                    process ever launches.
                  </p>
                </div>

                <div className={sec.statCol}>
                  <div className={sec.statValueRow}>
                    <span className={sec.statFigure}>68.6s</span>
                    <span className={sec.statUnit}>median end-to-end</span>
                  </div>
                  <h3 className={sec.statLabel}>
                    Submission to signed proof
                  </h3>
                  <p className={sec.statContext}>
                    Full wall-clock from archive staging and SHA-256 hashing to
                    controlled probing, independent token recheck, bundle
                    export, and guest teardown.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: PLATFORM / HOW IT WORKS */}
        <section
          id="how-it-works"
          className={sec.bandDark}
          aria-labelledby="mechanism-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.mechanismHeader}>
                <span className={sec.monoTag}>02 · How Cairn Works</span>
                <h2 id="mechanism-heading" className={sec.mechanismTitle}>
                  Untrusted code runs inside. Only proof crosses out.
                </h2>
                <p className={sec.mechanismLead}>
                  Hand Cairn a vulnerability claim or a pinned repository
                  revision. Everything risky executes inside a dedicated Celesto
                  Firecracker microVM with outbound networking disabled, and a
                  separate control plane verifies the outcome before anything is
                  reported back.
                </p>
              </div>

              <HowItWorksFlow />
            </div>
          </div>
        </section>

        {/* SECTION 3: TWO-WORKFLOW DEEP DIVE */}
        <section
          id="workflows"
          className={sec.bandMist}
          aria-labelledby="workflows-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.workflowsTop}>
                <div>
                  <span className={sec.monoTag}>03 · Two Entry Workflows</span>
                  <h2 id="workflows-heading" className={sec.workflowsTitle}>
                    Two workflows, one evidence standard
                  </h2>
                </div>
                <p className={sec.workflowsLead}>
                  Start with a single incoming bug report or sweep an entire
                  codebase snapshot. Both workflows carry equal weight and
                  record explicit proof and limits.
                </p>
              </div>

              <div className={sec.workflowSplit}>
                {/* Workflow 1: Verify a reported finding */}
                <article className={sec.workflowPane}>
                  <div>
                    <div className={sec.workflowHeadRow}>
                      <span className={sec.workflowIdx}>WORKFLOW 01</span>
                      <span className={sec.workflowModeTag}>
                        Dynamic microVM execution
                      </span>
                    </div>

                    <h3 className={sec.workflowName}>
                      Verify a reported finding
                    </h3>
                    <p className={sec.workflowSummary}>
                      Prove whether a reported vulnerability actually executes
                      against your real source code without risking your own
                      machine or CI runners.
                    </p>

                    <dl className={sec.specLedger}>
                      <div className={sec.specRow}>
                        <dt>Input</dt>
                        <dd>
                          A free-text security report naming a vulnerability
                          claim, paired with the source revision it targets.
                          <span className={sec.specMonoHint}>
                            report.txt + .tar.gz archive or pinned GitHub SHA
                          </span>
                        </dd>
                      </div>
                      <div className={sec.specRow}>
                        <dt>Execution</dt>
                        <dd>
                          Boots the application inside a dedicated Celesto
                          Firecracker microVM with outbound egress disabled,
                          discovers the target route, and attempts the exploit
                          over loopback.
                          <span className={sec.specMonoHint}>
                            firecracker-kvm · egress: off · 127.0.0.1 loopback
                          </span>
                        </dd>
                      </div>
                      <div className={sec.specRow}>
                        <dt>Output</dt>
                        <dd>
                          A clear verdict of Verified, Not reproduced, or
                          Inconclusive — backed by the exact HTTP
                          request/response trace, source SHA-256 digest, and an
                          independently generated recheck token.
                          <span className={sec.specMonoHint}>
                            verdict · HTTP trace · fresh control-plane token
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <Link
                    href="/operator/investigations/new"
                    className={sec.workflowActionLink}
                  >
                    <span>Start a finding verification</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </article>

                {/* Workflow 2: Audit a repository */}
                <article
                  className={`${sec.workflowPane} ${sec.workflowPaneAlt}`}
                >
                  <div>
                    <div className={sec.workflowHeadRow}>
                      <span className={sec.workflowIdx}>WORKFLOW 02</span>
                      <span className={sec.workflowModeTag}>
                        Offline deterministic sweep
                      </span>
                    </div>

                    <h3 className={sec.workflowName}>Audit a repository</h3>
                    <p className={sec.workflowSummary}>
                      Sweep a complete codebase or revision across multiple
                      security classes and get an honest accounting of what was
                      flagged, cleared, and left unassessed.
                    </p>

                    <dl className={sec.specLedger}>
                      <div className={sec.specRow}>
                        <dt>Input</dt>
                        <dd>
                          A pinned GitHub commit SHA or a bounded source archive
                          covering the revision under review.
                          <span className={sec.specMonoHint}>
                            commit SHA or bounded .tar.gz snapshot
                          </span>
                        </dd>
                      </div>
                      <div className={sec.specRow}>
                        <dt>Execution</dt>
                        <dd>
                          Mounts the snapshot read-only inside an unprivileged,
                          non-root, offline static scanner and runs
                          deterministic AST, config, key-material, and exact-pin
                          advisory checks.
                          <span className={sec.specMonoHint}>
                            /scan/input:ro · UID 10001 · network_mode=none
                          </span>
                        </dd>
                      </div>
                      <div className={sec.specRow}>
                        <dt>Output</dt>
                        <dd>
                          Line-cited findings with concrete source excerpts,
                          plus explicitly listed cleared checks, skipped rules,
                          and unassessed coverage gaps — without retaining raw
                          secret bodies.
                          <span className={sec.specMonoHint}>
                            file:line citations · cleared ledger · coverage gaps
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <Link
                    href="/operator/audits/new"
                    className={sec.workflowActionLink}
                  >
                    <span>Start a repository audit</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: MULTI-CLASS COVERAGE TABLE */}
        <section
          id="coverage"
          className={sec.bandLight}
          aria-labelledby="coverage-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.coverageLayout}>
                <div className={sec.coverageRail}>
                  <span className={sec.monoTag}>04 · Coverage Matrix</span>
                  <h2 id="coverage-heading" className={sec.coverageTitle}>
                    Six concrete security classes, stated plainly
                  </h2>
                  <p className={sec.coverageCopy}>
                    Cairn covers runtime command-injection verification
                    alongside deterministic static configuration, key-material,
                    and dependency-pin checks. Anything outside these six rules
                    is reported openly as unassessed.
                  </p>
                  <Link href="/investigations" className={sec.coverageLink}>
                    <span>Browse recorded examples</span>
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </div>

                <div className={sec.coverageTableWrap}>
                  <table className={sec.coverageTable}>
                    <thead>
                      <tr>
                        <th scope="col">Rule / Class</th>
                        <th scope="col">Coverage</th>
                        <th scope="col">Mode</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COVERAGE_CLASSES.map((row) => (
                        <tr key={row.code}>
                          <td>
                            <span className={sec.ruleCode}>{row.code}</span>
                          </td>
                          <td>
                            <span className={sec.coverageDesc}>
                              {row.detail}
                            </span>
                          </td>
                          <td>
                            <span className={sec.coverageMode}>
                              {row.mode}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: REAL EVIDENCE WALKTHROUGH (NORTHSTAR DIAGNOSTICS) */}
        <section
          id="evidence"
          className={sec.bandDark}
          aria-labelledby="evidence-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.walkthroughTop}>
                <div>
                  <span className={sec.monoTag}>
                    05 · Recorded Evidence Walkthrough
                  </span>
                  <h2 id="evidence-heading" className={sec.walkthroughTitle}>
                    Northstar Diagnostics: real proof, not opinion
                  </h2>
                  <p className={sec.walkthroughLead}>
                    Inspect the actual recorded CWE-78 command-injection trace
                    below — exact HTTP requests and responses, the independently
                    generated control-plane recheck token, and the signed
                    verdict — then compare against the patched release and
                    static audit snapshots.
                  </p>
                </div>
              </div>

              <EvidenceWalkthrough cases={evidenceCases} />
            </div>
          </div>
        </section>

        {/* SECTION 6: CONTAINMENT / ARCHITECTURE EXPLANATION */}
        <section
          id="architecture"
          className={`${sec.bandMist} ${sec.blueprintBand}`}
          aria-labelledby="architecture-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.blueprintTop}>
                <span className={sec.monoTag}>
                  06 · Containment Architecture
                </span>
                <h2
                  id="architecture-heading"
                  className={sec.blueprintTitle}
                >
                  The isolation boundary is the trust mechanism
                </h2>
                <p className={sec.blueprintLead}>
                  Running real exploit attempts is only safe when containment is
                  enforced by hardware and architecture rather than policy
                  promises. Select any layer on the cutaway diagram to inspect
                  how Cairn separates untrusted execution from the host and the
                  verdict engine.
                </p>
              </div>

              <ContainmentBlueprint />
            </div>
          </div>
        </section>

        {/* SECTION 7: FINAL CTA BAND */}
        <section
          id="start"
          className={sec.bandDark}
          aria-labelledby="closing-heading"
        >
          <div className={sec.frameBand}>
            <div className={sec.shell}>
              <div className={sec.closingInner}>
                <div>
                  <span className={sec.monoTag}>07 · Start a Review</span>
                  <h2 id="closing-heading" className={sec.closingTitle}>
                    Run the proof. Close the debate.
                  </h2>
                  <p className={sec.closingLead}>
                    Verify an incoming security claim inside an air-gapped
                    Firecracker microVM or audit a pinned repository revision
                    for configuration and dependency issues.
                  </p>
                </div>

                <div className={sec.closingActions}>
                  <Link
                    href="/operator/investigations/new"
                    className={sec.closingPrimary}
                  >
                    <span>Verify a finding</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.85}
                      className={sec.closingArrow}
                      aria-hidden="true"
                    />
                  </Link>
                  <Link
                    href="/operator/audits/new"
                    className={sec.closingSecondary}
                  >
                    <span>Audit a repository</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={1.85}
                      className={sec.closingArrow}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 8: COMPREHENSIVE FOOTER */}
        <footer className={sec.bandMist}>
          <div className={sec.frameBand}>
            <div className={sec.footerShell}>
              <div className={sec.footerGrid}>
                <div>
                  <Link
                    href="/"
                    aria-label="Cairn home"
                    className={sec.footerBrandLink}
                  >
                    <Wordmark />
                  </Link>
                  <p className={sec.footerTagline}>
                    Evidence-first application security verification and
                    deterministic repository auditing inside isolated
                    Firecracker microVMs.
                  </p>
                  <div className={sec.footerSpecLine}>
                    FIRECRACKER KVM · EGRESS: OFF · SHA-256
                  </div>
                </div>

                <div>
                  <h3 className={sec.footerColTitle}>Workflows</h3>
                  <ul className={sec.footerList}>
                    <li>
                      <Link href="/operator/investigations/new">
                        Verify a reported finding
                      </Link>
                    </li>
                    <li>
                      <Link href="/operator/audits/new">
                        Audit a repository
                      </Link>
                    </li>
                    <li>
                      <Link href="/operator">Open workspace</Link>
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className={sec.footerColTitle}>Evidence &amp; docs</h3>
                  <ul className={sec.footerList}>
                    <li>
                      <Link href="/investigations">Recorded examples</Link>
                    </li>
                    <li>
                      <Link href="/investigations/northstar-vulnerable">
                        Northstar CWE-78 report
                      </Link>
                    </li>
                    <li>
                      <Link href="/investigations/northstar-patched">
                        Northstar patched retest
                      </Link>
                    </li>
                    <li>
                      <Link href="/investigations/northstar-config-audit">
                        Northstar static audit
                      </Link>
                    </li>
                    <li>
                      <Link href="/guide">Using Cairn</Link>
                    </li>
                  </ul>
                </div>

                <div>
                  <h3 className={sec.footerColTitle}>Trust &amp; source</h3>
                  <ul className={sec.footerList}>
                    <li>
                      <a href="#architecture">Isolation architecture</a>
                    </li>
                    <li>
                      <a href="#coverage">Coverage matrix</a>
                    </li>
                    <li>
                      <Link href="/privacy">Data use &amp; privacy</Link>
                    </li>
                    <li>
                      <a
                        href="https://github.com/SudheerKondamuri/Cairn"
                        rel="noopener noreferrer"
                      >
                        Source repository
                      </a>
                    </li>
                  </ul>
                </div>
              </div>

              <div className={sec.footerBottom}>
                <span>Cairn · Application security verification</span>
                <span>Hardware isolation via Celesto Firecracker microVMs</span>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
