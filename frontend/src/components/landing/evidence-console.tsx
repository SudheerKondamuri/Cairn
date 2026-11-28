"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { EvidenceConsoleCase } from "@/lib/landing-data";
import s from "./landing.module.css";

type ConsoleTab = "summary" | "evidence" | "coverage";

export function EvidenceConsole({ cases }: { cases: EvidenceConsoleCase[] }) {
  const [selectedSlug, setSelectedSlug] = useState(cases[0]?.slug ?? "");
  const [tab, setTab] = useState<ConsoleTab>("evidence");

  const activeCase =
    cases.find((item) => item.slug === selectedSlug) ?? cases[0];

  if (!activeCase) return null;

  function verdictToneClass(tone: EvidenceConsoleCase["verdictTone"]) {
    if (tone === "verified") return s.verdictTextAlert;
    if (tone === "findings") return s.verdictTextWarn;
    return s.verdictTextSafe;
  }

  return (
    <section
      id="evidence"
      className={s.consoleSection}
      aria-labelledby="evidence-console-heading"
    >
      <div className={s.shell}>
        <div className={s.chamberTop}>
          <div>
            <span className={s.chamberIndex}>03. Recorded evidence console</span>
            <h2 id="evidence-console-heading" className={s.chamberTitle}>
              Real artifacts you can hand straight to engineering.
            </h2>
          </div>
          <p className={s.chamberLead}>
            Inspect four recorded runs from the Northstar Diagnostics benchmark —
            covering vulnerable reproduction, patched verification, initial static
            audit, and remediated retest.
          </p>
        </div>

        <div className={s.consoleFrame}>
          <aside className={s.consoleRail} aria-label="Recorded runs">
            <div className={s.consoleRailHeader}>
              <span>Recorded runs</span>
              <span>{cases.length} cases</span>
            </div>
            <div role="tablist" aria-orientation="vertical" aria-label="Select recorded case">
              {cases.map((item) => {
                const isSelected = item.slug === activeCase.slug;
                return (
                  <button
                    key={item.slug}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={s.consoleCaseBtn}
                    onClick={() => setSelectedSlug(item.slug)}
                  >
                    <span className={s.caseBtnTop}>
                      <span>{item.kind === "verification" ? "Verify" : "Audit"}</span>
                      <span className={verdictToneClass(item.verdictTone)}>
                        {item.verdictText}
                      </span>
                    </span>
                    <span className={s.caseBtnTitle}>{item.title}</span>
                    <span className={s.caseBtnSub}>
                      {item.cweOrRule} · {item.digest.slice(0, 8)}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div className={s.consoleMain}>
            <div className={s.consoleMainHeader}>
              <div>
                <div className={s.specimenMetaRow}>
                  <span>{activeCase.subtitle}</span>
                  <span>·</span>
                  <span>{activeCase.recordedAt}</span>
                </div>
                <h3 className={s.specimenTitle} style={{ marginTop: "4px" }}>
                  {activeCase.title}
                </h3>
              </div>
              <span className={verdictToneClass(activeCase.verdictTone)}>
                {activeCase.verdictText}
              </span>
            </div>

            <div className={s.consoleTabRow} role="tablist" aria-label="Report sections">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "evidence"}
                className={s.consoleTab}
                onClick={() => setTab("evidence")}
              >
                Recorded evidence
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "summary"}
                className={s.consoleTab}
                onClick={() => setTab("summary")}
              >
                Verdict &amp; environment
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "coverage"}
                className={s.consoleTab}
                onClick={() => setTab("coverage")}
              >
                Coverage &amp; limits
              </button>
            </div>

            <div className={s.consoleContent} role="tabpanel">
              {tab === "summary" && (
                <>
                  <p className={s.consoleSummary}>{activeCase.summary}</p>
                  <div className={s.envFactGrid}>
                    {activeCase.environmentFacts.map((fact) => (
                      <div key={fact.label} className={s.envFactCard}>
                        <span className={s.envFactLabel}>{fact.label}</span>
                        <span className={s.envFactValue}>{fact.value}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === "evidence" && (
                <div className={s.evidenceList}>
                  {activeCase.evidenceRows.map((row, idx) => (
                    <div key={`${activeCase.slug}-ev-${idx}`} className={s.evidenceRow}>
                      <div className={s.evidenceRowTop}>
                        <span className={s.evidenceRowLabel}>{row.label}</span>
                        <span
                          className={
                            row.tone === "alert"
                              ? s.verdictTextAlert
                              : row.tone === "safe"
                                ? s.verdictTextSafe
                                : s.verdictTextWarn
                          }
                        >
                          {row.status}
                        </span>
                      </div>
                      <code className={s.evidenceLocation}>{row.location}</code>
                      {row.code && <pre className={s.evidenceCode}>{row.code}</pre>}
                      <p className={s.evidenceDetail}>{row.detail}</p>
                    </div>
                  ))}
                </div>
              )}

              {tab === "coverage" && (
                <>
                  <div className={s.envFactGrid}>
                    {activeCase.coverageNotes.map((note) => (
                      <div key={note.label} className={s.envFactCard}>
                        <span className={s.envFactLabel}>{note.label}</span>
                        <span className={s.envFactValue}>{note.value}</span>
                      </div>
                    ))}
                  </div>
                  {activeCase.unassessed.length > 0 && (
                    <div className={s.evidenceRow}>
                      <span className={s.evidenceRowLabel}>
                        Explicit scope boundaries &amp; rationale
                      </span>
                      <ul className={s.pipelineList} style={{ marginTop: "6px" }}>
                        {activeCase.unassessed.map((note) => (
                          <li key={note}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className={s.consoleFooter}>
              <p className={s.consoleNextAction}>
                <strong>Recommended next step:</strong> {activeCase.nextAction}
              </p>
              <Link
                href={`/investigations/${activeCase.slug}`}
                className={s.specimenLink}
              >
                Open full report
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
