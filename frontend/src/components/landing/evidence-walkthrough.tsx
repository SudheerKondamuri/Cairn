"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { EvidenceConsoleCase } from "@/lib/landing-data";
import s from "./sections.module.css";

type ActiveTab = "trace" | "limits";

export function EvidenceWalkthrough({
  cases,
}: {
  cases: EvidenceConsoleCase[];
}) {
  const [selectedSlug, setSelectedSlug] = useState(
    cases[0]?.slug ?? "northstar-vulnerable",
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("trace");

  const activeCase =
    cases.find((item) => item.slug === selectedSlug) ?? cases[0];

  if (!activeCase) return null;

  function verdictToneClass(tone: EvidenceConsoleCase["verdictTone"]) {
    if (tone === "verified") return s.verdictAlert;
    if (tone === "findings") return s.verdictFindings;
    return s.verdictCleared;
  }

  function rowToneClass(tone: "alert" | "safe" | "neutral") {
    if (tone === "alert") return s.verdictAlert;
    if (tone === "safe") return s.verdictCleared;
    return s.verdictFindings;
  }

  return (
    <div>
      <div
        className={s.caseStrip}
        role="tablist"
        aria-label="Recorded Northstar benchmark runs"
      >
        {cases.map((item) => {
          const isSelected = item.slug === activeCase.slug;
          return (
            <button
              key={item.slug}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setSelectedSlug(item.slug);
                setActiveTab("trace");
              }}
              className={s.caseBtn}
            >
              {isSelected && (
                <>
                  <span className={s.cadTL} aria-hidden="true" />
                  <span className={s.cadTR} aria-hidden="true" />
                  <span className={s.cadBL} aria-hidden="true" />
                  <span className={s.cadBR} aria-hidden="true" />
                </>
              )}
              <div className={s.caseBtnMeta}>
                <span>{item.kind === "verification" ? "Verify" : "Audit"}</span>
                <span className={verdictToneClass(item.verdictTone)}>
                  {item.verdictText}
                </span>
              </div>
              <span className={s.caseBtnTitle}>{item.title}</span>
              <span className={s.caseBtnDigest}>
                <span>{item.cweOrRule}</span>
                <span aria-hidden="true">·</span>
                <span className={s.monoRuntime}>{item.digest.slice(0, 8)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className={`${s.workbench} ${s.cadFrame}`}>
        <span className={s.cadTL} aria-hidden="true" />
        <span className={s.cadTR} aria-hidden="true" />
        <span className={s.cadBL} aria-hidden="true" />
        <span className={s.cadBR} aria-hidden="true" />

        <div className={s.workbenchTrace}>
          <div className={s.workbenchHeader}>
            <div>
              <div className={s.workbenchKicker}>
                {activeCase.subtitle} ·{" "}
                <span className={s.monoRuntime}>{activeCase.recordedAt}</span>
              </div>
              <h3 className={s.workbenchCaseTitle}>{activeCase.title}</h3>
            </div>

            <div
              className={s.workbenchTabs}
              role="tablist"
              aria-label="Evidence details"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "trace"}
                onClick={() => setActiveTab("trace")}
                className={s.workbenchTab}
              >
                Recorded trace
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "limits"}
                onClick={() => setActiveTab("limits")}
                className={s.workbenchTab}
              >
                Coverage &amp; limits
              </button>
            </div>
          </div>

          {activeTab === "trace" ? (
            <div className={s.traceList} role="tabpanel">
              {activeCase.evidenceRows.map((row) => {
                const isOracle = /independent recheck/i.test(row.label);
                return (
                  <div
                    key={`${row.label}-${row.location}`}
                    className={`${s.traceBlock} ${isOracle ? s.traceBlockOracle : ""}`}
                  >
                    <div className={s.traceBlockHead}>
                      <span className={s.traceBlockLabel}>{row.label}</span>
                      <span
                        className={`${s.traceBlockStatus} ${rowToneClass(row.tone)}`}
                      >
                        {row.status}
                      </span>
                    </div>
                    <code className={s.traceCommand}>{row.location}</code>
                    {row.code ? (
                      <pre className={s.traceResponse}>{row.code}</pre>
                    ) : (
                      <p className={s.traceResponse}>{row.detail}</p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div role="tabpanel">
              <dl className={s.limitsGrid}>
                {activeCase.coverageNotes.map((note) => (
                  <div key={note.label} className={s.limitItem}>
                    <dt>{note.label}</dt>
                    <dd>{note.value}</dd>
                  </div>
                ))}
              </dl>

              {activeCase.unassessed.length > 0 && (
                <div className={s.unassessedBox}>
                  <div className={s.unassessedTitle}>
                    {activeCase.kind === "audit"
                      ? "Explicitly unassessed scopes"
                      : "Verdict reasoning"}
                  </div>
                  <ul className={s.unassessedList}>
                    {activeCase.unassessed.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <aside className={s.workbenchDossier} aria-label="Signed run dossier">
          <div>
            <div className={s.dossierVerdictBlock}>
              <div className={s.dossierVerdictLabel}>Recorded verdict</div>
              <div
                className={`${s.dossierVerdictValue} ${verdictToneClass(activeCase.verdictTone)}`}
              >
                {activeCase.verdictText}
              </div>
              <p className={s.dossierSummary}>{activeCase.summary}</p>
            </div>

            <dl className={s.dossierFacts}>
              {activeCase.environmentFacts.map((fact) => (
                <div key={fact.label} className={s.dossierFactRow}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className={s.dossierFooter}>
            <p className={s.dossierNext}>
              <strong>Next step:</strong> {activeCase.nextAction}
            </p>
            <Link
              href={`/investigations/${activeCase.slug}`}
              className={s.dossierReportLink}
            >
              <span>Open full recorded report</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
