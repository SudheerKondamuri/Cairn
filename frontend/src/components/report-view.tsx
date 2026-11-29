"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowLeft,
  Check,
  FileText,
  Fingerprint,
} from "lucide-react";
import { type Report, formatDate, verdictLabel } from "@/lib/reports";

export function ReportView({
  report,
  title,
  download,
  back = "/examples",
  recorded = true,
}: {
  report: Report;
  title: string;
  download: string;
  back?: string;
  recorded?: boolean;
}) {
  const [tab, setTab] = useState("overview");
  const [attempt, setAttempt] = useState(0);
  const selected = report.evidence.attempts[attempt];

  const inspections = report.evidence.inspections || [];
  const dependencyEvents = report.dependencies?.events || [];
  const statuses = [...new Set(report.evidence.attempts.map(a=>a.status).filter(status=>status !== null))];
  const port = report.lifecycle.auto_discovered_port ?? report.subject?.port;
  const displayRationale = report.evidence.agent_rationale || report.summary;

  return (
    <>
      <Link className="back-link" href={back}>
        <ArrowLeft size={15} aria-hidden="true" />
        {recorded ? "Back to examples" : "Back to workspace"}
      </Link>
      <div className="report-hero">
        <div className="report-hero-meta">
          <span className={`status-badge ${report.verdict}`}>
            <Fingerprint size={14} aria-hidden="true" /> {verdictLabel(report.verdict)}
          </span>
          <span className="provenance-chip">
            {recorded
              ? "Historical recorded evidence"
              : "Dynamic sandbox observation"}
          </span>
          <span className="hero-meta-dot">·</span>
          <span>{formatDate(report.generated_at)}</span>
          {title && title !== "Investigation result" && (
            <>
              <span className="hero-meta-dot">·</span>
              <span className="hero-meta-target">{title}</span>
            </>
          )}
        </div>

        <div className="report-hero-row">
          <h1>{verdictLabel(report.verdict)}</h1>
          <a className="subtle-button" href={download} download title="Download full JSON report">
            <ArrowDownToLine size={15} />
            Download JSON
          </a>
        </div>

        <p className="report-hero-summary">
          {report.summary}
        </p>

        <div className="finding-metrics-grid">
          <div>
            <span className="metric-label">Target Route</span>
            <span className="metric-value font-mono">{report.evidence.request?.path || "Not recorded"}</span>
          </div>
          <div>
            <span className="metric-label">Observed Status</span>
            <span className="metric-value font-mono">
              {statuses.length ? statuses.join(", ") : "Not recorded"}
            </span>
          </div>
          <div>
            <span className="metric-label">Proof Marker</span>
            <span className="metric-value">
              {report.evidence.attempts.some(a=>a.marker_detected) ? "Observed" : report.evidence.attempts.length ? "Not observed" : "No observations"}
            </span>
          </div>
          <div>
            <span className="metric-label">Host Target</span>
            <span className="metric-value font-mono">{port ? "127.0.0.1:"+port : "Not recorded"}</span>
          </div>
        </div>
      </div>
      <div className="detail-tabs" aria-label="Report sections">
        {[
          { id: "overview", label: "Overview" },
          { id: "requests", label: `Requests (${report.evidence.attempts.length})` },
          {
            id: "code",
            label: `Source excerpts${inspections.length ? ` (${inspections.length})` : ""}`,
          },
          { id: "dependencies", label: "Dependencies" },
          { id: "telemetry", label: "Sandbox Telemetry" },
          { id: "provenance", label: "Source & Provenance" },
        ].map((item) => (
          <button
            key={item.id}
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="detail-layout">
        <div className="detail-primary">
          {tab === "overview" && (
            <>
              <section className="content-panel">
                <h2>The reported claim</h2>
                <details className="claim-text">
                  <summary>
                    <FileText size={16} />
                    Read the supplied report
                  </summary>
                  <pre>{report.claim.report}</pre>
                </details>
              </section>
              <section className="content-panel">
                <h2>What supports the conclusion</h2>
                <ul className="reason-list">
                  {report.explanation?.why.map((reason) => (
                    <li key={reason}>
                      <Check size={16} />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
                <p>{displayRationale}</p>
              </section>
              {report.explanation && (
                <section className="content-panel">
                  <h2>Next steps</h2>
                  <p>{report.explanation.next_action}</p>
                  <ul className="plain-list">
                    {report.explanation.remediation.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          {tab === "requests" && (
            <section className="content-panel">
              <h2>Recorded requests</h2>
              <p>
                Each response is retained as observed. Payloads below are
                displayed as text.
              </p>
              <div className="attempt-selector">
                {report.evidence.attempts.map((item, index) => (
                  <button
                    key={index}
                    aria-pressed={attempt === index}
                    onClick={() => setAttempt(index)}
                  >
                    <span>Request {index + 1}</span>
                    <span>
                      {item.marker_detected ? "Marker observed" : "No marker"}
                    </span>
                  </button>
                ))}
              </div>
              {selected ? (
                <div className="attempt-detail">
                  <div className="request-facts">
                    <span>HTTP {selected.status ?? "unknown"}</span>
                    <span>{selected.elapsed_ms} ms</span>
                    <span>{selected.outcome}</span>
                  </div>
                  <h3>Endpoint</h3>
                  <pre>GET {selected.path}</pre>
                  <h3>Input · {selected.param_name}</h3>
                  <pre>{selected.param_value}</pre>
                  <h3>Response body</h3>
                  <pre>{prettyBody(selected.body)}</pre>
                </div>
              ) : (
                <p>No requests were recorded.</p>
              )}
            </section>
          )}

          {tab === "code" && (
            <section className="content-panel">
              <h2>Recorded source excerpts</h2>
              <p>
                Dynamic inspections executed during the investigation. Cairn reads targeted source line ranges to verify route definitions, query parameters, and subprocess calls without modifying files.
              </p>
              {inspections.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: "18px" }}>
                  {inspections.map((insp, index) => (
                    <div key={index} className="attempt-detail" style={{ marginTop: 0 }}>
                      <div className="request-facts">
                        <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--app-text)" }}>
                          {insp.path}
                        </span>
                        <span>Lines {insp.start_line} – {insp.end_line}</span>
                        {insp.source_hash && <span>SHA: {insp.source_hash.slice(0, 10)}…</span>}
                      </div>
                      <pre style={{ maxHeight: "360px", overflow: "auto", marginTop: "10px" }}>
                        <code>{insp.text}</code>
                      </pre>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ marginTop: "16px", color: "var(--app-muted)" }}>
                  No source excerpts were recorded.
                </p>
              )}
            </section>
          )}

          {tab === "dependencies" && (
            <>
              <section className="content-panel">
                <h2>Dependency Policy & Environment</h2>
                <p>
                  Settings recorded during this investigation.
                </p>
                <dl className="fact-list" style={{ marginTop: "16px" }}>
                  <div>
                    <dt>Dependency Mode</dt>
                    <dd>{report.dependencies?.mode || "Not recorded"}</dd>
                  </div>
                  <div>
                    <dt>Network during Install</dt>
                    <dd>
                      {report.dependencies?.network_during_install_allowed == null ? "Not recorded" : report.dependencies.network_during_install_allowed
                        ? "Enabled (controlled registry downloads)"
                        : "Disabled (offline image)"}
                    </dd>
                  </div>
                  <div>
                    <dt>Install Scripts</dt>
                    <dd>
                      {report.dependencies?.install_scripts_allowed == null ? "Not recorded" : report.dependencies.install_scripts_allowed
                        ? "Permitted"
                        : "Restricted (security policy)"}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="content-panel">
                <h2>Installation activity</h2>
                {dependencyEvents.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginTop: "14px" }}>
                    {dependencyEvents.map((ev, index) => (
                      <div key={index} className="attempt-detail" style={{ marginTop: 0 }}>
                        <div className="request-facts">
                          <span>{ev.manifest || "No manifest file"}</span>
                          <span>{ev.installed ? "Installed successfully" : (ev.reason || "Not installed")}</span>
                          {ev.exit_code !== undefined && <span>Exit code {ev.exit_code}</span>}
                        </div>
                        {ev.command && (
                          <>
                            <h3>Command</h3>
                            <pre><code>{ev.command.join(" ")}</code></pre>
                          </>
                        )}
                        {ev.stdout && (
                          <>
                            <h3>Installation stdout</h3>
                            <pre style={{ maxHeight: "250px", overflow: "auto" }}>
                              <code>{ev.stdout}</code>
                            </pre>
                          </>
                        )}
                        {ev.stderr && (
                          <>
                            <h3>Installation stderr</h3>
                            <pre style={{ maxHeight: "150px", overflow: "auto" }}>
                              <code>{ev.stderr}</code>
                            </pre>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ marginTop: "14px", color: "var(--app-muted)" }}>
                    No dependency installation events were recorded for this run.
                  </p>
                )}
              </section>
            </>
          )}

          {tab === "telemetry" && (
            <>
              <section className="content-panel">
                <h2>Celesto MicroVM Isolation</h2>
                <p>
                  Isolation and network details as recorded by the controller.
                </p>
                <dl className="fact-list" style={{ marginTop: "16px" }}>
                  <div>
                    <dt>Hypervisor / Isolation</dt>
                    <dd>
                      {report.lifecycle.isolation || "Not recorded"}
                    </dd>
                  </div>
                  <div>
                    <dt>Network Policy</dt>
                    <dd>
                      {report.lifecycle.network_policy === "enforced_offline"
                        ? "Enforced Offline (egress blocked during probe)"
                        : (report.lifecycle.network_policy || "Not recorded")}
                    </dd>
                  </div>
                  <div>
                    <dt>Port Discovery</dt>
                    <dd>
                      {report.lifecycle.auto_discovered_port
                        ? `Port ${report.lifecycle.auto_discovered_port} (Auto-detected from /proc/net/tcp)`
                        : (report.subject?.port ? `Port ${report.subject.port} (Specified)` : "Loopback socket")}
                    </dd>
                  </div>
                  <div>
                    <dt>Sandbox name</dt>
                    <dd style={{ fontFamily: "monospace" }}>{report.lifecycle.sandbox_name}</dd>
                  </div>
                  <div>
                    <dt>Lifecycle State</dt>
                    <dd>
                      {report.lifecycle.sandbox_deleted
                        ? "Deletion reported"
                        : "Deletion unconfirmed"}
                    </dd>
                  </div>
                  <div>
                    <dt>Guest Execution Time</dt>
                    <dd>{report.lifecycle.wall_clock_s.toFixed(3)} seconds</dd>
                  </div>
                </dl>
              </section>

              {report.lifecycle.subject_manifest && (
                <section className="content-panel">
                  <h2>Uploaded Source Files ({report.lifecycle.subject_manifest.file_count})</h2>
                  <p>
                    Files listed in the recorded source manifest.
                  </p>
                  <ul className="plain-list" style={{ marginTop: "12px", fontFamily: "monospace", fontSize: "13px" }}>
                    {report.lifecycle.subject_manifest.files.map((file) => (
                      <li key={file} style={{ padding: "4px 0" }}>• {file}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          {tab === "provenance" && (
            <>
              <section className="content-panel">
                <h2>Source identity</h2>
                <p>
                  The source digest connects this result to the version that was
                  investigated.
                </p>
                {report.subject?.repository && (
                  <>
                    <h3>Repository</h3>
                    <code className="hash-value">{report.subject.repository}</code>
                  </>
                )}
                {report.subject?.commit && (
                  <>
                    <h3>Commit</h3>
                    <code className="hash-value">{report.subject.commit}</code>
                  </>
                )}
                <h3>SHA-256</h3>
                <code className="hash-value">
                  {report.evidence.source_hash}
                </code>
                <h3>Investigation ID</h3>
                <code className="hash-value">{report.investigation_id}</code>
              </section>
              <section className="content-panel">
                <h2>Independent recheck</h2>
                {report.evidence.independent_recheck ? (
                  <>
                    <p>
                      A separate controller-created request used a fresh token
                      in the same guest.
                    </p>
                    <dl className="fact-list">
                      <div>
                        <dt>Marker</dt>
                        <dd>
                          {report.evidence.independent_recheck.marker_detected
                            ? "Observed"
                            : "Not observed"}
                        </dd>
                      </div>
                      <div>
                        <dt>Outcome</dt>
                        <dd>{report.evidence.independent_recheck.outcome}</dd>
                      </div>
                    </dl>
                    <code className="hash-value">
                      {report.evidence.independent_recheck.fresh_token ||
                        "Token not recorded"}
                    </code>
                  </>
                ) : (
                  <p>
                    No independent positive recheck is recorded. A negative
                    finding does not prove all code paths are safe.
                  </p>
                )}
              </section>
            </>
          )}
        </div>
        <aside className="context-panel">
          <h2>Run context</h2>
          <dl className="fact-list">
            {report.subject?.repository && (
              <div>
                <dt>Repository</dt>
                <dd>{report.subject.repository}</dd>
              </div>
            )}
            {report.subject?.commit && (
              <div>
                <dt>Commit</dt>
                <dd>
                  <code>{report.subject.commit.slice(0, 12)}</code>
                </dd>
              </div>
            )}
            <div>
              <dt>Runtime</dt>
              <dd>{report.claim.runtime}</dd>
            </div>
            <div>
              <dt>Subject</dt>
              <dd>{report.claim.subject_type.replaceAll("_", " ")}</dd>
            </div>
            <div>
              <dt>Isolation</dt>
              <dd>{report.lifecycle.isolation || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Port</dt>
              <dd>
                {report.lifecycle.auto_discovered_port
                  ? `${report.lifecycle.auto_discovered_port} (auto)`
                  : (report.subject?.port ? `${report.subject.port}` : "Not recorded")}
              </dd>
            </div>
            <div>
              <dt>Wall time</dt>
              <dd>{report.lifecycle.wall_clock_s.toFixed(3)} s</dd>
            </div>
            <div>
              <dt>Requests</dt>
              <dd>{report.evidence.attempts.length}</dd>
            </div>
            <div>
              <dt>Cleanup</dt>
              <dd>
                {report.lifecycle.sandbox_deleted
                  ? "Deletion reported"
                  : "Not confirmed"}
              </dd>
            </div>
          </dl>
          <h3>Sandbox</h3>
          <code className="hash-value">{report.lifecycle.sandbox_name}</code>
          <p className="context-note">
            Job completion, the finding, and sandbox cleanup are separate
            outcomes. The cleanup value comes from this report.
          </p>
          <a href={download} className="report-download" download>
            <ArrowDownToLine size={16} />
            Original evidence
          </a>
        </aside>
      </div>
    </>
  );
}

function prettyBody(body: string) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
