"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  FileCode2,
  FolderKanban,
  GitCompare,
  Info,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import type {
  ApplicationAudit,
  AuditComparison,
  AuditFinding,
  ComparableBaseline,
  FindingTriageState,
  TriageEvent,
} from "@/lib/reports";
import { summarizeAuditPresentation } from "@/lib/audit-coverage";
import { isProjectComparableKey } from "@/lib/projects";
import { CodeProse, countLabel } from "./code-prose";

type AuditTab = "overview" | "evidence" | "coverage" | "compare";

export function AuditReportView({
  audit,
  auditId,
  project = null,
  findingsState = [],
  triageEvents = [],
  comparableBaselines = [],
  onReload,
  readOnly = false,
  download,
  back = "/workspace",
}: {
  audit: ApplicationAudit;
  auditId: string;
  project?: {
    project_id: string;
    name: string;
    project_key: string;
  } | null;
  findingsState?: FindingTriageState[];
  triageEvents?: TriageEvent[];
  comparableBaselines?: ComparableBaseline[];
  onReload?: () => void;
  readOnly?: boolean;
  download: string;
  back?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawTab = searchParams.get("tab");
  const tab: AuditTab =
    rawTab === "evidence" ||
    rawTab === "coverage" ||
    rawTab === "compare" ||
    rawTab === "overview"
      ? rawTab
      : "overview";

  const [ruleFilter, setRuleFilter] = useState("");
  const [mobilePane, setMobilePane] = useState<"list" | "detail">(
    searchParams.get("finding") ? "detail" : "list",
  );

  // Optimistic / updated triage rows keyed by finding_id so newer saves stay reflected
  const [triageOverrides, setTriageOverrides] = useState<
    Record<string, FindingTriageState>
  >({});
  const [dismissOpenFor, setDismissOpenFor] = useState("");
  const [reasonDraft, setReasonDraft] = useState("");
  const [triageBusy, setTriageBusy] = useState(false);
  const [triageError, setTriageError] = useState("");
  const [conflictFinding, setConflictFinding] =
    useState<FindingTriageState | null>(null);

  const selectedBaselineParam = searchParams.get("baseline") || "";
  const [baselineDraft, setBaselineDraft] = useState(
    selectedBaselineParam || comparableBaselines[0]?.investigation_id || "",
  );
  const [compareState, setCompareState] = useState<{
    baselineId: string;
    result: AuditComparison | null;
    error: string;
  }>({ baselineId: "", result: null, error: "" });

  const effectiveBaselineInput =
    baselineDraft ||
    selectedBaselineParam ||
    comparableBaselines[0]?.investigation_id ||
    "";

  const triageMap = useMemo(() => {
    const map = new Map<string, FindingTriageState>();
    for (const row of findingsState) {
      map.set(row.finding_id, row);
    }
    for (const [fid, override] of Object.entries(triageOverrides)) {
      const existing = map.get(fid);
      if (!existing || override.triage_version >= existing.triage_version) {
        map.set(fid, override);
      }
    }
    return map;
  }, [findingsState, triageOverrides]);

  const filteredFindings = audit.findings.filter(
    (f) => !ruleFilter || f.rule_id === ruleFilter,
  );
  const selectedId =
    searchParams.get("finding") || filteredFindings[0]?.id || "";
  const selectedFinding: AuditFinding | undefined =
    filteredFindings.find((f) => f.id === selectedId) || filteredFindings[0];

  const evidenceMap = new Map(audit.evidence_catalog.map((e) => [e.id, e]));

  function setUrlParams(
    updates: Partial<{ tab: AuditTab; finding: string; baseline: string }>,
    hash = "",
  ) {
    const next = new URLSearchParams(searchParams.toString());
    if (updates.tab !== undefined) next.set("tab", updates.tab);
    if (updates.finding !== undefined) {
      if (updates.finding) next.set("finding", updates.finding);
      else next.delete("finding");
    }
    if (updates.baseline !== undefined) {
      if (updates.baseline) next.set("baseline", updates.baseline);
      else next.delete("baseline");
    }
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}${hash}`, {
      scroll: false,
    });
  }

  function selectFinding(id: string) {
    setDismissOpenFor("");
    setTriageError("");
    setConflictFinding(null);
    setMobilePane("detail");
    setUrlParams({ finding: id, tab: "overview" });
  }

  useEffect(() => {
    if (readOnly || !selectedBaselineParam) return;
    let active = true;
    fetch(
      `/api/workspace/audits/${encodeURIComponent(auditId)}/compare?baseline=${encodeURIComponent(selectedBaselineParam)}`,
      { cache: "no-store" },
    )
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok) {
          setCompareState({
            baselineId: selectedBaselineParam,
            result: null,
            error: body.message || body.error || "Comparison could not be computed.",
          });
          return;
        }
        setCompareState({
          baselineId: selectedBaselineParam,
          result: body as AuditComparison,
          error: "",
        });
      })
      .catch(() => {
        if (active) {
          setCompareState({
            baselineId: selectedBaselineParam,
            result: null,
            error: "Unable to reach comparison service.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [auditId, readOnly, selectedBaselineParam]);

  async function applyTriage(
    findingId: string,
    newState: "open" | "acknowledged" | "dismissed",
    reason?: string,
  ) {
    if (triageBusy) return;
    const current = triageMap.get(findingId);
    const expectedVersion = current?.triage_version ?? 1;
    setTriageBusy(true);
    setTriageError("");
    setConflictFinding(null);
    try {
      const res = await fetch(
        `/api/workspace/audits/${encodeURIComponent(auditId)}/findings/${encodeURIComponent(findingId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            triage_state: newState,
            expected_version: expectedVersion,
            reason: reason?.trim() || null,
          }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (res.status === 409 && body.finding) {
        setConflictFinding(body.finding as FindingTriageState);
        setTriageError(
          body.error ||
            "This finding changed elsewhere. Reload the latest disposition before trying again.",
        );
        return;
      }
      if (!res.ok) {
        setTriageError(body.message || body.error || "Could not update disposition.");
        return;
      }
      if (body.finding) {
        const updated = body.finding as FindingTriageState;
        setTriageOverrides((prev) => ({ ...prev, [findingId]: updated }));
      }
      setDismissOpenFor("");
      setReasonDraft("");
      onReload?.();
    } catch {
      setTriageError("Network interruption while updating finding disposition.");
    } finally {
      setTriageBusy(false);
    }
  }

  const activeCompare =
    compareState.baselineId === selectedBaselineParam ? compareState.result : null;
  const compareLoading = Boolean(
    selectedBaselineParam && compareState.baselineId !== selectedBaselineParam,
  );
  const compareError =
    compareState.baselineId === selectedBaselineParam ? compareState.error : "";

  const presentation = summarizeAuditPresentation({
    checks: audit.checks,
    findingsCount: audit.findings.length,
    coverage: audit.coverage,
  });
  const openCount = audit.findings.filter((f) => {
    const state = triageMap.get(f.id)?.triage_state || "open";
    return state === "open";
  }).length;

  const uniqueRules = [...new Set(audit.findings.map((f) => f.rule_id))];
  const currentTriage = selectedFinding ? triageMap.get(selectedFinding.id) : undefined;
  const currentState = currentTriage?.triage_state || "open";
  const selectedEvents = selectedFinding
    ? triageEvents.filter((ev) => ev.finding_id === selectedFinding.id)
    : [];

  const badgeClass =
    presentation.badgeTone === "alert"
      ? "alert"
      : presentation.badgeTone === "warn"
        ? "warn"
        : presentation.badgeTone === "verified"
          ? "clean"
          : "neutral";

  return (
    <>
      <Link className="back-link" href={back}>
        <ArrowLeft size={15} aria-hidden="true" />
        {readOnly ? "Back to examples" : "Back to workspace"}
      </Link>

      <div className="report-hero">
        <div className="report-hero-meta">
          <span className={`status-badge ${badgeClass}`}>
            {presentation.badgeTone === "alert" ? (
              <ShieldAlert size={14} aria-hidden="true" />
            ) : presentation.badgeTone === "warn" ? (
              <AlertTriangle size={14} aria-hidden="true" />
            ) : presentation.badgeTone === "verified" ? (
              <CheckCircle2 size={14} aria-hidden="true" />
            ) : (
              <Info size={14} aria-hidden="true" />
            )}{" "}
            {presentation.badgeLabel}
          </span>
          <span className="provenance-chip">
            {readOnly
              ? "Historical recorded evidence · sanitized"
              : "Static analysis observation"}
          </span>
          {!readOnly && (project?.project_id || audit.source.project_id) && (
            <Link
              className="provenance-chip project-link-chip"
              href={`/workspace/projects/${encodeURIComponent(project?.project_id || audit.source.project_id || "")}`}
            >
              <FolderKanban size={12} aria-hidden="true" />
              Project: {project?.name || audit.source.display_name}
            </Link>
          )}
          <span className="hero-meta-dot">·</span>
          <span>{audit.source.display_name}</span>
          {audit.source.resolved_sha && (
            <>
              <span className="hero-meta-dot">·</span>
              <span className="font-mono">
                {audit.source.resolved_sha.slice(0, 12)}
              </span>
            </>
          )}
        </div>

        <div className="report-hero-row">
          <h1>{presentation.headline}</h1>
          <div className="report-hero-actions">
            <a className="subtle-button" href={download} download>
              <ArrowDownToLine size={15} aria-hidden="true" />
              Download JSON
            </a>
            {!readOnly && (
              <a className="subtle-button" href="#report-actions">
                Export &amp; share
              </a>
            )}
          </div>
        </div>

        <p className="report-hero-summary">
          {countLabel(openCount, "open finding")} ·{" "}
          {countLabel(presentation.assessedCount, "check")} assessed
          {presentation.partialCount ? ` · ${presentation.partialCount} partial` : ""}
          {presentation.failedCount ? ` · ${presentation.failedCount} failed` : ""}
          {presentation.skippedCount ? ` · ${presentation.skippedCount} skipped` : ""} ·{" "}
          {countLabel(audit.inventory.included_file_count, "file")} inventoried
        </p>

        {presentation.incompleteNotice && (
          <div className="inline-warning" role="status">
            <strong>Incomplete audit coverage</strong>
            <p>{presentation.incompleteNotice}</p>
            <div>
              <button
                type="button"
                className="text-button"
                onClick={() => setUrlParams({ tab: "coverage" })}
              >
                Inspect Coverage &amp; gaps
              </button>
            </div>
          </div>
        )}

        <div className="finding-metrics-grid">
          <div>
            <span className="metric-label">Source digest ({audit.source.digest_version})</span>
            <span className="metric-value font-mono">
              {audit.source.content_digest.slice(0, 16)}…
            </span>
          </div>
          <div>
            <span className="metric-label">Languages</span>
            <span className="metric-value">
              {audit.inventory.languages.length
                ? audit.inventory.languages.join(", ")
                : "None detected"}
            </span>
          </div>
          <div>
            <span className="metric-label">Analyzer build</span>
            <span className="metric-value font-mono">
              {audit.analyzer.build} ({audit.analyzer.execution_backend})
            </span>
          </div>
          <div>
            <span className="metric-label">Manifests</span>
            <span className="metric-value font-mono">
              {audit.inventory.manifests.length
                ? audit.inventory.manifests.join(", ")
                : "None"}
            </span>
          </div>
        </div>
      </div>

      <div className="detail-tabs" role="tablist" aria-label="Audit sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "overview"}
          onClick={() => setUrlParams({ tab: "overview" })}
        >
          Overview ({audit.findings.length})
        </button>
        {!readOnly && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "compare"}
            onClick={() => setUrlParams({ tab: "compare" })}
          >
            Compare revisions
            {comparableBaselines.length ? ` (${comparableBaselines.length})` : ""}
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "evidence"}
          onClick={() => setUrlParams({ tab: "evidence" })}
        >
          Evidence ({audit.evidence_catalog.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "coverage"}
          onClick={() => setUrlParams({ tab: "coverage" })}
        >
          Coverage &amp; gaps ({audit.checks.length})
        </button>
      </div>

      {tab === "overview" && (
        <section aria-label="Audit findings">
          {audit.findings.length === 0 ? (
            <div className="content-panel">
              <h2>{presentation.headline}</h2>
              <p>{presentation.emptyFindingsExplanation}</p>
            </div>
          ) : (
            <div className={`audit-desk-grid ${mobilePane === "detail" ? "mobile-show-detail" : "mobile-show-list"}`}>
              <div className="finding-list-col">
                <div className="activity-heading-row">
                  <h2>Findings</h2>
                  {uniqueRules.length > 1 && (
                    <label>
                      <span className="sr-only">Filter by rule</span>
                      <select
                        value={ruleFilter}
                        onChange={(e) => setRuleFilter(e.target.value)}
                      >
                        <option value="">All rules</option>
                        {uniqueRules.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="finding-list">
                  {filteredFindings.map((finding) => {
                    const active = selectedFinding?.id === finding.id;
                    const triage = triageMap.get(finding.id)?.triage_state || "open";
                    return (
                      <button
                        key={finding.id}
                        type="button"
                        className={`finding-list-item ${active ? "is-selected" : ""}`}
                        aria-current={active ? "true" : undefined}
                        onClick={() => selectFinding(finding.id)}
                      >
                        <div className="finding-item-top">
                          <span className={`severity-badge ${finding.severity}`}>
                            {finding.severity}
                          </span>
                          <span className="font-mono finding-rule-id">
                            {finding.rule_id}
                          </span>
                          <span className={`triage-pill triage-${triage}`}>
                            {triage}
                          </span>
                        </div>
                        <strong>
                          <CodeProse text={finding.title} />
                        </strong>
                        <code className="finding-item-path">
                          {finding.path}
                          {finding.line_start ? `:${finding.line_start}` : ""}
                        </code>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedFinding && (
                <article
                  id="finding-detail"
                  className="content-panel finding-detail-pane"
                  aria-label={`Finding ${selectedFinding.id}`}
                >
                  <button
                    type="button"
                    className="subtle-button mobile-back-to-list"
                    onClick={() => setMobilePane("list")}
                  >
                    <ArrowLeft size={14} aria-hidden="true" /> Back to findings
                  </button>

                  <div className="finding-detail-topbar">
                    <div className="finding-item-top">
                      <span className={`severity-badge ${selectedFinding.severity}`}>
                        Severity: {selectedFinding.severity}
                      </span>
                      <span className="status-badge neutral">
                        Confidence: {selectedFinding.confidence}
                      </span>
                      <span className={`triage-pill triage-${currentState}`}>
                        Disposition: {currentState} (v{currentTriage?.triage_version ?? 1})
                      </span>
                      <span className="font-mono">
                        {selectedFinding.rule_id} v{selectedFinding.rule_version}
                      </span>
                    </div>
                  </div>
                  <h2>
                    <CodeProse text={selectedFinding.title} />
                  </h2>
                  <p className="finding-location-chip font-mono">
                    <FileCode2 size={14} aria-hidden="true" />{" "}
                    {selectedFinding.path}
                    {selectedFinding.line_start
                      ? ` · lines ${selectedFinding.line_start}–${selectedFinding.line_end || selectedFinding.line_start}`
                      : ""}
                  </p>

                  {currentTriage?.triage_reason && (
                    <p className="field-hint">
                      Current note: {currentTriage.triage_reason}
                    </p>
                  )}

                  {!readOnly && (
                    <div className="triage-actions-box">
                    <div className="entry-actions">
                      {currentState !== "acknowledged" && (
                        <button
                          type="button"
                          className="subtle-button"
                          disabled={triageBusy}
                          onClick={() =>
                            void applyTriage(selectedFinding.id, "acknowledged")
                          }
                        >
                          Acknowledge finding
                        </button>
                      )}
                      {currentState !== "dismissed" && (
                        <button
                          type="button"
                          className="subtle-button"
                          disabled={triageBusy}
                          onClick={() => {
                            setDismissOpenFor(
                              dismissOpenFor === selectedFinding.id
                                ? ""
                                : selectedFinding.id,
                            );
                            setTriageError("");
                          }}
                        >
                          Dismiss finding
                        </button>
                      )}
                      {currentState !== "open" && (
                        <button
                          type="button"
                          className="subtle-button"
                          disabled={triageBusy}
                          onClick={() =>
                            void applyTriage(selectedFinding.id, "open")
                          }
                        >
                          Reopen finding
                        </button>
                      )}
                    </div>

                    {dismissOpenFor === selectedFinding.id && (
                      <div className="triage-reason-form">
                        <label htmlFor="dismiss-reason">
                          Reason for dismissal (required)
                          <input
                            id="dismiss-reason"
                            type="text"
                            maxLength={500}
                            value={reasonDraft}
                            onChange={(e) => setReasonDraft(e.target.value)}
                            placeholder="Explain why this observation is accepted or mitigated…"
                          />
                        </label>
                        <div className="entry-actions">
                          <button
                            type="button"
                            className="button primary-button"
                            disabled={triageBusy}
                            onClick={() =>
                              void applyTriage(
                                selectedFinding.id,
                                "dismissed",
                                reasonDraft,
                              )
                            }
                          >
                            {triageBusy ? "Saving…" : "Save dismissal"}
                          </button>
                          <button
                            type="button"
                            className="text-button"
                            disabled={triageBusy}
                            onClick={() => setDismissOpenFor("")}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {triageError && (
                      <div className="inline-alert" role="alert">
                        <p>{triageError}</p>
                        {conflictFinding && (
                          <button
                            type="button"
                            className="subtle-button"
                            onClick={() => {
                              setTriageOverrides((prev) => ({
                                ...prev,
                                [conflictFinding.finding_id]: conflictFinding,
                              }));
                              setConflictFinding(null);
                              setTriageError("");
                              setDismissOpenFor("");
                              onReload?.();
                            }}
                          >
                            <RefreshCw size={14} aria-hidden="true" /> Reload latest disposition
                          </button>
                        )}
                      </div>
                    )}
                    </div>
                  )}

                  <h3>What Cairn observed</h3>
                  <p>
                    <CodeProse text={selectedFinding.observation} />
                  </p>

                  {selectedFinding.evidence_ids.map((evId) => {
                    const ev = evidenceMap.get(evId);
                    if (!ev || !ev.excerpt) return null;
                    return (
                      <div key={evId} className="code-frame">
                        <div className="code-frame-bar font-mono">
                          <span>{ev.path || selectedFinding.path}</span>
                          <span>{ev.id}</span>
                        </div>
                        <pre className="readable-pre">
                          <code>{ev.excerpt}</code>
                        </pre>
                      </div>
                    );
                  })}

                  <div className="finding-guidance-grid">
                    {selectedFinding.impact && (
                      <div>
                        <h3>Why it matters</h3>
                        <p>
                          <CodeProse text={selectedFinding.impact} />
                        </p>
                      </div>
                    )}

                    <div>
                      <h3>Recommended change</h3>
                      <p>
                        <CodeProse text={selectedFinding.remediation} />
                      </p>
                    </div>
                  </div>

                  <h3>Limitations</h3>
                  <p>
                    <CodeProse text={selectedFinding.limitation} />
                  </p>

                  {!readOnly && (
                    <div className="entry-actions">
                      <Link
                        className="subtle-button"
                        href={`/workspace/verifications/new?fromAudit=${encodeURIComponent(auditId)}&finding=${encodeURIComponent(selectedFinding.id)}`}
                      >
                        Review as a claim
                      </Link>
                      <a className="text-button" href="#report-conversation">
                        Ask about this finding
                      </a>
                    </div>
                  )}

                  {selectedEvents.length > 0 && (
                    <details className="manifest-review">
                      <summary>
                        Triage history ({selectedEvents.length})
                      </summary>
                      <ul className="plain-list">
                        {selectedEvents.map((ev) => (
                          <li key={ev.event_id}>
                            v{ev.triage_version}: {ev.prior_state} → {ev.new_state}
                            {ev.reason ? ` — ${ev.reason}` : ""} ({ev.actor})
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              )}
            </div>
          )}

        </section>
      )}

      {tab === "compare" && (
        <section className="content-panel workspace-entry" aria-label="Revision comparison">
          <h2>Compare against an earlier revision</h2>
          <p>
            Select a prior completed audit of{" "}
            <strong>{audit.source.display_name}</strong> to inspect New, Still
            observed, No longer observed, and Cannot compare findings separately
            from rule coverage regressions.
          </p>

          <div className="entry-actions" style={{ alignItems: "flex-end" }}>
            <label htmlFor="baseline-audit-select" style={{ flex: "1 1 280px" }}>
              Baseline audit revision
              <select
                id="baseline-audit-select"
                value={effectiveBaselineInput}
                onChange={(e) => setBaselineDraft(e.target.value)}
              >
                <option value="">Select baseline revision…</option>
                  {comparableBaselines.map((b) => (
                    <option key={b.investigation_id} value={b.investigation_id}>
                      {b.display_name} · {b.investigation_id} ({countLabel(b.findings_count, "finding")})
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              className="button primary-button"
              disabled={!effectiveBaselineInput || compareLoading}
              onClick={() =>
                setUrlParams({ tab: "compare", baseline: effectiveBaselineInput })
              }
            >
              <GitCompare size={16} aria-hidden="true" />
              Compare revisions
            </button>
          </div>

          {!comparableBaselines.length && !selectedBaselineParam && (
            <p className="field-hint">
              {!isProjectComparableKey(audit.source.project_key) &&
              !project?.project_id &&
              !audit.source.project_id ? (
                <>
                  This archive was submitted without a project assignment, so
                  Cairn keeps it isolated and will not compare it against
                  unrelated archives. Assign a{" "}
                  <Link href="/workspace/projects">persistent project</Link> or
                  project label on future audits to compare revisions safely.
                </>
              ) : (
                <>
                  No earlier completed audit with the same project identity (
                  <code>{audit.source.project_key}</code>) is saved yet. Submit
                  another snapshot under this project to enable revision
                  comparison.
                </>
              )}
            </p>
          )}

          {compareLoading && <p role="status">Computing revision diff…</p>}
          {compareError && (
            <div className="inline-alert" role="alert">
              {compareError}
            </div>
          )}

          {activeCompare && (
            <div style={{ display: "grid", gap: "18px", marginTop: "12px" }}>
              <div
                className={
                  activeCompare.compatibility.coverage_regression ||
                  !activeCompare.comparable
                    ? "inline-alert"
                    : "notice"
                }
                role="status"
              >
                <strong>
                  {activeCompare.comparable
                    ? activeCompare.compatibility.coverage_regression
                      ? "Coverage regression detected"
                      : "Snapshots compatible"
                    : "Cannot compare snapshots"}
                </strong>
                <p>{activeCompare.compatibility.reason}</p>
              </div>

              {activeCompare.coverage_changes.length > 0 && (
                <div>
                  <h3>Rule coverage changes</h3>
                  <ul className="plain-list">
                    {activeCompare.coverage_changes.map((c) => (
                      <li key={c.rule_id}>
                        <code>{c.rule_id}</code>:{" "}
                        {c.baseline_rule_version &&
                        c.candidate_rule_version &&
                        c.baseline_rule_version !== c.candidate_rule_version
                          ? `v${c.baseline_rule_version} → v${c.candidate_rule_version} · `
                          : ""}
                        {c.baseline_status} ({c.baseline_files_examined} files) →{" "}
                        {c.candidate_status} ({c.candidate_files_examined} files)
                        {c.regression ? " · regression" : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="finding-metrics-grid">
                <div>
                  <span className="metric-label">New</span>
                  <span className="metric-value">{activeCompare.counts.new}</span>
                </div>
                <div>
                  <span className="metric-label">Still observed</span>
                  <span className="metric-value">
                    {activeCompare.counts.still_observed}
                  </span>
                </div>
                <div>
                  <span className="metric-label">No longer observed</span>
                  <span className="metric-value">
                    {activeCompare.counts.no_longer_observed}
                  </span>
                </div>
                <div>
                  <span className="metric-label">Cannot compare</span>
                  <span className="metric-value">
                    {activeCompare.counts.cannot_compare}
                  </span>
                </div>
              </div>

              <div className="evidence-catalog-list">
                {activeCompare.items.map((item, idx) => (
                  <div key={`${item.fingerprint}-${idx}`} className="evidence-catalog-item">
                    <div className="finding-item-top">
                      <span
                        className={`status-badge ${
                          item.category === "new"
                            ? "failed"
                            : item.category === "no_longer_observed"
                              ? "completed"
                              : "neutral"
                        }`}
                      >
                        {item.category.replace(/_/g, " ")}
                      </span>
                      <span className="font-mono">{item.rule_id}</span>
                      <code>{item.path}</code>
                    </div>
                    <strong>{item.title}</strong>
                    <p>{item.reason}</p>
                    {item.candidate_finding_id && (
                      <div>
                        <button
                          type="button"
                          className="subtle-button"
                          onClick={() => selectFinding(item.candidate_finding_id!)}
                        >
                          Open finding {item.candidate_finding_id}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {tab === "evidence" && (
        <section className="content-panel" aria-label="Evidence catalog">
          <h2>Recorded evidence observations</h2>
          {audit.evidence_catalog.length === 0 ? (
            <p>No structured evidence items were recorded for this snapshot.</p>
          ) : (
            <div className="evidence-catalog-list">
              {audit.evidence_catalog.map((ev) => (
                <div key={ev.id} id={`evidence-${ev.id}`} className="evidence-catalog-item">
                  <div className="finding-item-top">
                    <code className="font-mono">{ev.id}</code>
                    <span>{ev.rule_id}</span>
                    <code>
                      {ev.path}
                      {ev.line_start ? `:${ev.line_start}` : ""}
                    </code>
                  </div>
                  <p>{ev.observation}</p>
                  {ev.excerpt && (
                    <pre className="readable-pre">
                      <code>{ev.excerpt}</code>
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "coverage" && (
        <section className="content-panel" aria-label="Coverage details and unassessed layers">
          <h2>Checks, parser status, and unassessed gaps</h2>
          <div className="table-scroll">
            <table className="run-table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Status</th>
                  <th>Files examined</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {audit.checks.map((chk) => (
                  <tr key={chk.rule_id}>
                    <td data-label="Rule">
                      <code>{chk.rule_id}</code> (v{chk.rule_version})
                    </td>
                    <td data-label="Status">
                      <span
                        className={`status-badge ${
                          chk.status === "assessed"
                            ? "completed"
                            : chk.status === "failed"
                              ? "failed"
                              : chk.status === "partial"
                                ? "warn"
                                : "neutral"
                        }`}
                      >
                        {chk.status}
                      </span>
                    </td>
                    <td data-label="Files">{chk.files_examined}</td>
                    <td data-label="Detail">{chk.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {audit.coverage.parser_failures.length > 0 && (
            <div className="inline-alert" role="status">
              <strong>Parser failures observed</strong>
              <ul>
                {audit.coverage.parser_failures.map((pf, idx) => (
                  <li key={`${pf.path}-${idx}`}>
                    <code>{pf.path}</code> ({pf.parser}): {pf.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <h3>Explicitly unassessed in this release</h3>
          <ul>
            {audit.coverage.unassessed_categories.map((cat) => (
              <li key={cat}>{cat}</li>
            ))}
          </ul>
          {audit.inventory.excluded_paths.length > 0 && (
            <>
              <h3>Excluded directories &amp; artifacts</h3>
              <p>
                Excluded {countLabel(audit.inventory.excluded_count, "item")} such as
                vendor/build/cache paths.
              </p>
            </>
          )}
        </section>
      )}
    </>
  );
}
