"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowLeft, ArrowRight, Check, Minus, X } from "lucide-react";
import { type Report, formatDate, verdictLabel } from "@/lib/reports";

type Tab = "chain" | "requests" | "source" | "dependencies" | "sandbox";
type StepState = "ok" | "fail" | "skip";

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
  const [tab, setTab] = useState<Tab>("chain");
  const [attempt, setAttempt] = useState(0);

  const attempts = report.evidence.attempts || [];
  const selected = attempts[attempt];
  const inspections = report.evidence.inspections || [];
  const dependencyEvents = report.dependencies?.events || [];
  const statuses = [...new Set(attempts.map((a) => a.status).filter((s) => s !== null))];
  const markerHits = attempts.filter((a) => a.marker_detected).length;
  const recheck = report.evidence.independent_recheck;
  const port = report.lifecycle.auto_discovered_port ?? report.subject?.port;
  const rationale = report.evidence.agent_rationale || report.summary;
  const tone =
    report.verdict === "verified" ? "alert" : report.verdict === "not_reproduced" ? "clear" : "unresolved";
  const sourceHash = report.evidence.source_hash || report.subject?.source_hash || null;

  const chain: { title: string; state: StepState; detail: React.ReactNode; action?: { label: string; tab: Tab } }[] = [
    {
      title: "Claim received",
      state: "ok",
      detail: (
        <>
          {report.claim.runtime} · {report.claim.subject_type.replaceAll("_", " ")}
          <details className="rp-claim">
            <summary>Read the supplied report</summary>
            <pre>{report.claim.report}</pre>
          </details>
        </>
      ),
    },
    {
      title: "Source inspected",
      state: inspections.length ? "ok" : "skip",
      detail: inspections.length ? (
        <span className="rp-chips">
          {inspections.slice(0, 6).map((insp, i) => (
            <code key={i}>{insp.path}:{insp.start_line}–{insp.end_line}</code>
          ))}
        </span>
      ) : (
        "No source excerpts were recorded."
      ),
      action: inspections.length ? { label: `${inspections.length} excerpt${inspections.length === 1 ? "" : "s"}`, tab: "source" } : undefined,
    },
    {
      title: "Application started in the guest",
      state: report.lifecycle.application_started === false ? "fail" : "ok",
      detail: port
        ? `Listening on 127.0.0.1:${port}${report.lifecycle.auto_discovered_port ? " · discovered from /proc/net/tcp" : ""}`
        : "Port not recorded",
    },
    {
      title: "Exploit replayed",
      state: attempts.length ? (markerHits ? "ok" : "skip") : "skip",
      detail: attempts.length
        ? `${attempts.length} request${attempts.length === 1 ? "" : "s"} · HTTP ${statuses.join(", ") || "n/a"} · marker observed in ${markerHits}`
        : "No requests were recorded.",
      action: attempts.length ? { label: "Inspect requests", tab: "requests" } : undefined,
    },
    {
      title: "Independent recheck",
      state: recheck ? (recheck.marker_detected ? "ok" : "fail") : "skip",
      detail: recheck ? (
        <>
          {recheck.marker_detected ? "Marker confirmed" : "Marker not observed"} by a fresh
          control-plane request{recheck.status ? ` · HTTP ${recheck.status}` : ""}
          {recheck.fresh_token && <code className="rp-token">{recheck.fresh_token}</code>}
        </>
      ) : (
        "No independent recheck was recorded. A negative result doesn't prove every code path is safe."
      ),
    },
    {
      title: "Guest deleted",
      state: report.lifecycle.sandbox_deleted ? "ok" : "fail",
      detail: (
        <>
          <code>{report.lifecycle.sandbox_name}</code> · {report.lifecycle.wall_clock_s.toFixed(1)} s in the guest
        </>
      ),
    },
  ];

  const tabs: { id: Tab; label: string }[] = [
    { id: "chain", label: "Evidence chain" },
    { id: "requests", label: `Requests · ${attempts.length}` },
    { id: "source", label: `Source · ${inspections.length}` },
    { id: "dependencies", label: "Dependencies" },
    { id: "sandbox", label: "Sandbox & provenance" },
  ];

  return (
    <div className="rp">
      <Link className="back-link" href={back}>
        <ArrowLeft size={15} aria-hidden="true" />
        {recorded ? "Recorded examples" : "Workspace"}
      </Link>

      <article className="rp-hero" data-tone={tone}>
        <header className="rp-hero-top">
          <p className="rp-eyebrow">
            <span className="rp-eyebrow-mark" aria-hidden="true" />
            {recorded ? "Recorded example" : "Live verification"} · Celesto microVM
            <span className="rp-eyebrow-date">{formatDate(report.generated_at)}</span>
          </p>
          <a className="rp-download" href={download} download>
            <ArrowDownToLine size={15} aria-hidden="true" />
            <span>Download JSON</span>
          </a>
        </header>
        {title && title !== "Investigation result" && <p className="rp-target">{title}</p>}
        <h1>{verdictLabel(report.verdict)}</h1>
        <p className="rp-summary">{report.summary}</p>
        <dl className="rp-facts">
          <div>
            <dt>Route</dt>
            <dd className="rp-mono">{report.evidence.request?.path || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Observed status</dt>
            <dd className="rp-mono">{statuses.length ? statuses.join(", ") : "Not recorded"}</dd>
          </div>
          <div>
            <dt>Proof marker</dt>
            <dd>{markerHits ? `Observed · ${markerHits}/${attempts.length}` : attempts.length ? "Not observed" : "No requests"}</dd>
          </div>
          <div>
            <dt>Independent recheck</dt>
            <dd>{recheck ? (recheck.marker_detected ? "Confirmed" : "Not confirmed") : "Not recorded"}</dd>
          </div>
        </dl>
        <div className="rp-revision">
          <span className="rp-revision-label">Source</span>
          {report.subject?.repository && <span>{report.subject.repository}</span>}
          {report.subject?.commit && <code>commit {report.subject.commit.slice(0, 12)}</code>}
          <code>SHA-256 {sourceHash || "not recorded"}</code>
        </div>
      </article>

      <div className="detail-tabs rp-tabs" role="tablist" aria-label="Report sections">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="rp-layout">
        <div className="rp-primary">
          {tab === "chain" && (
            <>
              <section className="rp-panel">
                <h2>How Cairn reached this verdict</h2>
                <ol className="rp-chain">
                  {chain.map((step, i) => (
                    <li key={step.title} data-state={step.state}>
                      <span className="rp-chain-mark" aria-hidden="true">
                        {step.state === "ok" ? <Check size={13} strokeWidth={3} /> : step.state === "fail" ? <X size={13} strokeWidth={3} /> : <Minus size={13} strokeWidth={3} />}
                      </span>
                      <div className="rp-chain-body">
                        <p className="rp-chain-title">
                          <span className="rp-chain-num">0{i + 1}</span>
                          {step.title}
                        </p>
                        <div className="rp-chain-detail">{step.detail}</div>
                      </div>
                      {step.action && (
                        <button type="button" className="text-button rp-chain-action" onClick={() => setTab(step.action!.tab)}>
                          {step.action.label} <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rp-panel">
                <h2>Why this verdict</h2>
                {!!report.explanation?.why.length && (
                  <ul className="rp-why">
                    {report.explanation.why.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
                <p className="rp-rationale">{rationale}</p>
              </section>

              {report.explanation && (
                <section className="rp-panel">
                  <h2>Next steps</h2>
                  <p className="rp-next">{report.explanation.next_action}</p>
                  <ol className="rp-remediation">
                    {report.explanation.remediation.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          )}

          {tab === "requests" && (
            <section className="rp-panel rp-requests">
              <h2>Recorded requests</h2>
              <p className="rp-muted">Every response is kept exactly as observed and shown as text.</p>
              {attempts.length ? (
                <div className="rp-req-grid">
                  <div className="rp-req-list" role="listbox" aria-label="Requests">
                    {attempts.map((a, i) => (
                      <button
                        key={i}
                        role="option"
                        aria-selected={attempt === i}
                        onClick={() => setAttempt(i)}
                      >
                        <span className="rp-req-num">#{i + 1}</span>
                        <span className="rp-req-main">
                          <span className="rp-mono">HTTP {a.status ?? "—"}</span>
                          <small>{a.elapsed_ms} ms</small>
                        </span>
                        <span className={`rp-req-marker ${a.marker_detected ? "is-hit" : ""}`}>
                          {a.marker_detected ? "Marker" : "No marker"}
                        </span>
                      </button>
                    ))}
                  </div>
                  {selected && (
                    <div className="rp-req-detail">
                      <pre className="rp-code rp-reqline">
                        <span className="rp-verb">GET</span> {selected.path}?{selected.param_name}={selected.param_value}
                      </pre>
                      <dl className="rp-kv">
                        <div><dt>Status</dt><dd className="rp-mono">{selected.status ?? "unknown"}</dd></div>
                        <div><dt>Latency</dt><dd className="rp-mono">{selected.elapsed_ms} ms</dd></div>
                        <div><dt>Outcome</dt><dd>{selected.outcome}</dd></div>
                        <div><dt>Marker</dt><dd>{selected.marker_detected ? "Observed" : "Not observed"}</dd></div>
                      </dl>
                      <h3>Input · {selected.param_name}</h3>
                      <pre className="rp-code">{selected.param_value}</pre>
                      <h3>Response body</h3>
                      <pre className="rp-code rp-scroll">{prettyBody(selected.body)}</pre>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rp-muted">No requests were recorded.</p>
              )}
            </section>
          )}

          {tab === "source" && (
            <section className="rp-panel">
              <h2>Source excerpts</h2>
              <p className="rp-muted">
                Line ranges the agent read to confirm the route, parameter and sink. Files are never modified.
              </p>
              {inspections.length ? (
                <div className="rp-excerpts">
                  {inspections.map((insp, i) => (
                    <figure key={i} className="rp-excerpt">
                      <figcaption>
                        <span className="rp-mono">{insp.path}</span>
                        <span>L{insp.start_line}–{insp.end_line}</span>
                      </figcaption>
                      <pre className="rp-code rp-scroll">
                        <code>{numbered(insp.text, insp.start_line)}</code>
                      </pre>
                    </figure>
                  ))}
                </div>
              ) : (
                <p className="rp-muted">No source excerpts were recorded.</p>
              )}
            </section>
          )}

          {tab === "dependencies" && (
            <section className="rp-panel">
              <h2>Dependencies</h2>
              <dl className="rp-kv rp-kv-wide">
                <div><dt>Mode</dt><dd>{report.dependencies?.mode || "Not recorded"}</dd></div>
                <div>
                  <dt>Network during install</dt>
                  <dd>
                    {report.dependencies?.network_during_install_allowed == null
                      ? "Not recorded"
                      : report.dependencies.network_during_install_allowed
                        ? "Open for the whole run · no registry limit"
                        : "Off for the whole run"}
                  </dd>
                </div>
                <div>
                  <dt>Install scripts</dt>
                  <dd>
                    {report.dependencies?.install_scripts_allowed == null
                      ? "Not recorded"
                      : report.dependencies.install_scripts_allowed
                        ? "Permitted"
                        : "Blocked by policy"}
                  </dd>
                </div>
              </dl>
              {dependencyEvents.length ? (
                dependencyEvents.map((ev, i) => (
                  <div key={i} className="rp-dep">
                    <p className="rp-dep-head">
                      <span className="rp-mono">{ev.manifest || "No manifest"}</span>
                      <span className={ev.installed ? "rp-ok" : "rp-warn"}>
                        {ev.installed ? "Installed" : ev.reason || "Not installed"}
                      </span>
                      {ev.exit_code !== undefined && <span className="rp-mono">exit {ev.exit_code}</span>}
                    </p>
                    {ev.command && <pre className="rp-code">$ {ev.command.join(" ")}</pre>}
                    {ev.stdout && <pre className="rp-code rp-scroll">{ev.stdout}</pre>}
                    {ev.stderr && <pre className="rp-code rp-scroll rp-stderr">{ev.stderr}</pre>}
                  </div>
                ))
              ) : (
                <p className="rp-muted">No dependency installation events were recorded for this run.</p>
              )}
            </section>
          )}

          {tab === "sandbox" && (
            <>
              <section className="rp-panel">
                <h2>Celesto microVM</h2>
                <dl className="rp-kv rp-kv-wide">
                  <div><dt>Isolation</dt><dd>{report.lifecycle.isolation || "Not recorded"}</dd></div>
                  <div>
                    <dt>Network policy</dt>
                    <dd>
                      {report.lifecycle.network_policy === "enforced_offline"
                        ? "Off for the whole run"
                        : report.lifecycle.network_policy === "controlled_network"
                          ? "Open for the whole run · no registry limit"
                          : report.lifecycle.network_policy || "Not recorded"}
                    </dd>
                  </div>
                  <div><dt>Guest</dt><dd className="rp-mono">{report.lifecycle.sandbox_name}</dd></div>
                  <div><dt>Lifecycle</dt><dd>{report.lifecycle.sandbox_deleted ? "Deleted after the run" : "Deletion unconfirmed"}</dd></div>
                  <div><dt>Time in guest</dt><dd className="rp-mono">{report.lifecycle.wall_clock_s.toFixed(3)} s</dd></div>
                </dl>
              </section>
              <section className="rp-panel">
                <h2>Provenance</h2>
                <dl className="rp-kv rp-kv-wide">
                  {report.subject?.repository && <div><dt>Repository</dt><dd className="rp-mono">{report.subject.repository}</dd></div>}
                  {report.subject?.commit && <div><dt>Commit</dt><dd className="rp-mono">{report.subject.commit}</dd></div>}
                  <div><dt>Source SHA-256</dt><dd className="rp-mono">{sourceHash || "Not recorded"}</dd></div>
                  <div><dt>Investigation</dt><dd className="rp-mono">{report.investigation_id}</dd></div>
                </dl>
              </section>
              {report.lifecycle.subject_manifest && (
                <section className="rp-panel">
                  <h2>Uploaded files · {report.lifecycle.subject_manifest.file_count}</h2>
                  <ul className="rp-files">
                    {report.lifecycle.subject_manifest.files.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        <aside className="rp-aside" aria-label="Run context">
          <h2>Run context</h2>
          <dl>
            <div><dt>Runtime</dt><dd>{report.claim.runtime}</dd></div>
            <div><dt>Subject</dt><dd>{report.claim.subject_type.replaceAll("_", " ")}</dd></div>
            <div><dt>Port</dt><dd className="rp-mono">{port ? `${port}${report.lifecycle.auto_discovered_port ? " · auto" : ""}` : "—"}</dd></div>
            <div><dt>Requests</dt><dd className="rp-mono">{attempts.length}</dd></div>
            <div><dt>Wall time</dt><dd className="rp-mono">{report.lifecycle.wall_clock_s.toFixed(1)} s</dd></div>
            <div><dt>Cleanup</dt><dd>{report.lifecycle.sandbox_deleted ? "Guest deleted" : "Not confirmed"}</dd></div>
          </dl>
          <p className="rp-aside-note">
            The job finishing, the finding, and the guest cleanup are recorded as separate outcomes.
          </p>
        </aside>
      </div>
    </div>
  );
}

function numbered(text: string, start: number) {
  const lines = text.replace(/\n$/, "").split("\n");
  const width = String(start + lines.length - 1).length;
  return lines.map((line, i) => (
    <span key={i} className="rp-codeline">
      <span className="rp-ln">{String(start + i).padStart(width, " ")}</span>
      {line || " "}
      {"\n"}
    </span>
  ));
}

function prettyBody(body: string) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
