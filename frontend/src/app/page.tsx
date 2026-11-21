import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { ArrowUpRight, Fingerprint, LockKeyhole } from "lucide-react";
import { Wordmark } from "@/components/brand";
import {
  Boundary,
  Masthead,
  Reveal,
  WorkflowLink,
} from "@/components/containment-motion";
import { published, publishedAudits } from "@/lib/reports";
import "./containment-theme.css";
import s from "@/components/landing.module.css";

const sans = Geist({
  subsets: ["latin"],
  variable: "--cairn-geist",
  display: "swap",
  fallback: ["Inter", "system-ui", "sans-serif"],
});
const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--cairn-geist-mono",
  display: "swap",
  fallback: ["JetBrains Mono", "ui-monospace", "monospace"],
});

const description =
  "Audit a repository or verify a reported security finding. Inspect revision-specific evidence from read-only source checks and supported isolated runtime investigations.";
export const metadata: Metadata = {
  title: "Cairn — Application security verification",
  description,
  openGraph: {
    title: "Cairn — Application security verification",
    description,
  },
};

const workflows = [
  {
    label: "Audit a repository",
    href: "/operator/audits/new",
    description:
      "Choose a GitHub revision or upload a source archive. Review the findings, evidence and gaps in coverage.",
  },
  {
    label: "Verify a reported finding",
    href: "/operator/investigations/new",
    description:
      "Bring a claim from a security report. See whether the available evidence supports it, contradicts it or leaves it open.",
  },
];
const policies = [
  {
    label: "Isolation",
    description: "Supported runtime checks execute in a Celesto microVM.",
    value: "firecracker",
  },
  {
    label: "Network",
    description: "The runtime guest starts with outbound networking disabled.",
    value: "egress: off",
  },
  {
    label: "Source access",
    description: "The static scanner mounts the submitted snapshot read-only.",
    value: "/scan/input:ro",
  },
  {
    label: "Verification",
    description:
      "The control plane rechecks a proposed runtime finding with a fresh token.",
    value: "independent recheck",
  },
];

function Actions() {
  return (
    <div className={s.actions}>
      {workflows.map(({ label, href }) => (
        <WorkflowLink key={href} label={label} href={href} />
      ))}
    </div>
  );
}

function Examples() {
  const original = publishedAudits.find(
    (item) => item.slug === "northstar-config-audit",
  )!;
  const runtime = published.find(
    (item) => item.slug === "northstar-vulnerable",
  )!;
  const audit = original.audit;
  const report = runtime.report;
  const recheck = report.evidence.independent_recheck;
  const assessed = audit.checks.filter(
    (check) => check.status === "assessed",
  ).length;
  const confirmed =
    report.verdict === "verified" && recheck?.marker_detected === true;
  const cards = [
    {
      label: "Repository audit",
      heading: "Source review",
      status:
        audit.findings.length +
        (audit.findings.length === 1 ? " finding" : " findings"),
      confirmed: false,
      slug: original.slug,
      facts: [
        ["Source digest", audit.source.content_digest.slice(0, 12)],
        ["Checks assessed", assessed + " / " + audit.checks.length],
      ],
      action: "Open audit report",
    },
    {
      label: "Finding verification",
      heading: "Runtime verification",
      status: confirmed ? "Finding confirmed" : report.verdict,
      confirmed,
      slug: runtime.slug,
      facts: [
        ["Target route", report.evidence.request.path],
        [
          "Independent marker",
          recheck
            ? recheck.marker_detected
              ? "Observed"
              : "Not observed"
            : "Not recorded",
        ],
      ],
      action: "Open verification report",
    },
  ];
  return (
    <section className={s.evidence} aria-labelledby="evidence-heading">
      <div className={s.shell}>
        <Reveal>
          <div className={s.sectionTop}>
            <h2 id="evidence-heading">Recorded evidence.</h2>
            <Link href="/investigations" className={s.archiveLink}>
              All examples <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
        <div className={s.cards}>
          {cards.map((card) => (
            <article key={card.slug} className={`report-hero ${s.card}`}>
              <div className="report-hero-meta">
                <span>{card.label}</span>
                <span
                  className={`status-badge ${s.status}`}
                  data-confirmed={card.confirmed}
                >
                  <Fingerprint size={14} aria-hidden="true" />
                  {card.status}
                </span>
              </div>
              <h3>{card.heading}</h3>
              <div className="finding-metrics-grid">
                {card.facts.map(([label, value]) => (
                  <div key={label}>
                    <span className="metric-label">{label}</span>
                    <code className="metric-value">{value}</code>
                  </div>
                ))}
              </div>
              <Link
                href={"/investigations/" + card.slug}
                className={s.reportLink}
              >
                {card.action} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <div className={`${s.site} ${sans.variable} ${mono.variable}`}>
      <a className={s.skip} href="#main">
        Skip to content
      </a>
      <Masthead>
        <div className={`${s.shell} ${s.navInner}`}>
          <Link href="/" aria-label="Cairn home" className={s.logo}>
            <Wordmark />
          </Link>
          <nav aria-label="Main navigation">
            <Link href="/guide">Guide</Link>
            <Link href="/investigations">Examples</Link>
          </nav>
          <Link className={s.workspace} href="/operator">
            <LockKeyhole size={14} aria-hidden="true" /> Open workspace
          </Link>
        </div>
      </Masthead>
      <main id="main" tabIndex={-1}>
        <section
          className={`${s.hero} ${s.shell}`}
          aria-labelledby="hero-heading"
        >
          <div className={s.intro}>
            <p className={s.category}>Application security verification</p>
            <h1 id="hero-heading">
              <span>Test the claim.</span>
              <span>Audit the code.</span>
              <span>Isolate the run.</span>
            </h1>
            <p className={s.lead}>
              Cairn inspects source in a read-only scanner. Supported runtime
              checks run inside a Celesto Firecracker microVM, where an
              independent recheck tests the finding.
            </p>
            <Actions />
          </div>
          <Boundary />
        </section>
        <section className={s.inside} aria-labelledby="inside-heading">
          <div className={s.shell}>
            <h2 id="inside-heading">What’s inside the boundary.</h2>
            <div className={s.facts}>
              {policies.map((policy, i) => (
                <Reveal key={policy.label} delay={i * 0.08}>
                  <div className={s.fact}>
                    <h3>{policy.label}</h3>
                    <p>{policy.description}</p>
                    <code>{policy.value}</code>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
        <section
          className={`${s.work} ${s.shell}`}
          aria-labelledby="work-heading"
        >
          <Reveal>
            <h2 id="work-heading">Two ways in.</h2>
          </Reveal>
          <div>
            {workflows.map((flow) => (
              <WorkflowLink key={flow.href} {...flow} />
            ))}
          </div>
        </section>
        <Examples />
        <section
          className={`${s.closing} ${s.shell}`}
          aria-labelledby="close-heading"
        >
          <Reveal>
            <h2 id="close-heading">Start your review.</h2>
          </Reveal>
          <Actions />
        </section>
      </main>
      <footer className={s.footer}>
        <div className={`${s.shell} ${s.navInner}`}>
          <Link href="/" className={s.logo} aria-label="Cairn home">
            <Wordmark />
          </Link>
          <nav aria-label="Footer navigation">
            <Link href="/guide">Guide</Link>
            <Link href="/privacy">Privacy</Link>
            <a href="https://github.com/SudheerKondamuri/Cairn">Source</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
