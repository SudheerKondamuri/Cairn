"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./sections.module.css";

type PreviewPhase = "input" | "execution" | "verdict";

const PHASE_LABELS: Array<{ id: PreviewPhase; label: string }> = [
  { id: "input", label: "Input" },
  { id: "execution", label: "Execution" },
  { id: "verdict", label: "Verdict artifact" },
];

export function WorkflowShowcase() {
  const [verifyPhase, setVerifyPhase] = useState<PreviewPhase>("verdict");
  const [auditPhase, setAuditPhase] = useState<PreviewPhase>("verdict");

  return (
    <div className={s.workflowGrid}>
      {/* WORKFLOW 1: Verify a reported finding */}
      <article className={`${s.workflowPlate} ${s.cadFrame}`}>
        <span className={s.cadTL} aria-hidden="true" />
        <span className={s.cadTR} aria-hidden="true" />
        <span className={s.cadBL} aria-hidden="true" />
        <span className={s.cadBR} aria-hidden="true" />

        <div>
          <div className={s.workflowPlateHead}>
            <span className={s.workflowMode}>Dynamic microVM execution</span>
            <span className={s.workflowRuntimeHint}>127.0.0.1:5002 · egress=off</span>
          </div>

          <h3 className={s.workflowTitle}>Verify a reported finding</h3>
          <p className={s.workflowDesc}>
            Prove whether a reported vulnerability actually executes against
            your real source code without risking your own machine or CI
            runners.
          </p>

          {/* Interactive Live Exploit Trace & Verdict Preview */}
          <div className={s.artifactConsole}>
            <div className={s.artifactConsoleBar}>
              <div
                className={s.artifactTabRow}
                role="tablist"
                aria-label="Finding verification artifact preview"
              >
                {PHASE_LABELS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={verifyPhase === tab.id}
                    onClick={() => setVerifyPhase(tab.id)}
                    className={s.artifactTab}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className={s.artifactDigest}>df2e99034defd017</span>
            </div>

            <div className={s.artifactBody} role="tabpanel">
              {verifyPhase === "input" && (
                <>
                  <div className={s.artifactLines}>
                    <span className={s.lineMuted}># Submitted finding &amp; pinned revision</span>
                    <span>claim: &quot;/api/v1/diagnostics/resolve executes shell input via host&quot;</span>
                    <span>source: northstar-diagnostics-1.4.2.tar.gz</span>
                    <span>digest: sha256:df2e99034defd017</span>
                  </div>
                  <div className={s.artifactFooterStrip}>
                    <span className={`${s.artifactStatusText} ${s.verdictCleared}`}>
                      Archive bounded &amp; hashed
                    </span>
                    <span className={s.artifactMetaMono}>3 files staged</span>
                  </div>
                </>
              )}

              {verifyPhase === "execution" && (
                <>
                  <div className={s.artifactLines}>
                    <span className={s.lineMuted}># Sealed Firecracker loopback probe (6.4ms)</span>
                    <span>GET http://127.0.0.1:5002/api/v1/diagnostics/resolve?host=; touch /tmp/cairn-markers/probe; #</span>
                    <span className={s.lineDiffRemove}>HTTP/1.1 200 OK -&gt; marker observed at /tmp/cairn-markers/probe</span>
                    <span className={s.lineMuted}>vm=sbx-cairn7b4b8d03a423  egress=off</span>
                  </div>
                  <div className={s.artifactFooterStrip}>
                    <span className={`${s.artifactStatusText} ${s.verdictAlert}`}>
                      Exploit marker observed
                    </span>
                    <span className={s.artifactMetaMono}>egress: off</span>
                  </div>
                </>
              )}

              {verifyPhase === "verdict" && (
                <>
                  <div className={s.artifactLines}>
                    <span className={s.lineMuted}># Independent control-plane recheck (outside agent loop)</span>
                    <span className={s.lineOracle}>oracle_token: cairn-independent-79561e283747f199</span>
                    <span>recheck_http: 200 OK  |  fresh_marker: confirmed</span>
                    <span>teardown: sbx-cairn7b4b8d03a423 deleted (109.0s)</span>
                  </div>
                  <div className={s.artifactFooterStrip}>
                    <span className={`${s.artifactStatusText} ${s.verdictAlert}`}>
                      Verdict: Vulnerability verified
                    </span>
                    <span className={s.artifactMetaMono}>CWE-78</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <dl className={s.workflowSpecs}>
            <div className={s.workflowSpecRow}>
              <dt>Input</dt>
              <dd>
                Free-text security claim paired with a source archive or pinned
                GitHub commit SHA.
              </dd>
            </div>
            <div className={s.workflowSpecRow}>
              <dt>Execution</dt>
              <dd>
                Boots the real application inside an air-gapped Celesto
                Firecracker microVM and probes over loopback.
              </dd>
            </div>
            <div className={s.workflowSpecRow}>
              <dt>Output</dt>
              <dd>
                Verified, Not reproduced, or Inconclusive verdict backed by the
                HTTP trace, source digest, and fresh oracle token.
              </dd>
            </div>
          </dl>
        </div>

        <Link
          href="/workspace/verifications/new"
          className={s.workflowActionLink}
        >
          <span>Start a finding verification</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </article>

      {/* WORKFLOW 2: Audit a repository */}
      <article className={`${s.workflowPlate} ${s.cadFrame}`}>
        <span className={s.cadTL} aria-hidden="true" />
        <span className={s.cadTR} aria-hidden="true" />
        <span className={s.cadBL} aria-hidden="true" />
        <span className={s.cadBR} aria-hidden="true" />

        <div>
          <div className={s.workflowPlateHead}>
            <span className={s.workflowMode}>Offline deterministic sweep</span>
            <span className={s.workflowRuntimeHint}>/scan/input:ro · UID 10001</span>
          </div>

          <h3 className={s.workflowTitle}>Audit a repository</h3>
          <p className={s.workflowDesc}>
            Sweep a complete codebase or revision across multiple security
            classes and get an honest accounting of what was flagged, cleared,
            and left unassessed.
          </p>

          {/* Interactive AST Code Diff & Coverage Artifact Preview */}
          <div className={s.artifactConsole}>
            <div className={s.artifactConsoleBar}>
              <div
                className={s.artifactTabRow}
                role="tablist"
                aria-label="Repository audit artifact preview"
              >
                {PHASE_LABELS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={auditPhase === tab.id}
                    onClick={() => setAuditPhase(tab.id)}
                    className={s.artifactTab}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className={s.artifactDigest}>5fcb4b4b9afe</span>
            </div>

            <div className={s.artifactBody} role="tabpanel">
              {auditPhase === "input" && (
                <>
                  <div className={s.artifactLines}>
                    <span className={s.lineMuted}># Pinned repository snapshot</span>
                    <span>target: northstar-diagnostics (1.4.2 -&gt; retest)</span>
                    <span>digest: sha256-framed-v2:5fcb4b4b9afe</span>
                    <span>inventory: 3 files indexed (python, env)</span>
                  </div>
                  <div className={s.artifactFooterStrip}>
                    <span className={`${s.artifactStatusText} ${s.verdictCleared}`}>
                      Snapshot framed read-only
                    </span>
                    <span className={s.artifactMetaMono}>cairn-static/1.1.0</span>
                  </div>
                </>
              )}

              {auditPhase === "execution" && (
                <>
                  <div className={s.artifactLines}>
                    <span className={s.lineMuted}># Unprivileged offline scanner run</span>
                    <span>mount: /scan/input:ro  |  uid=10001  |  network_mode=none</span>
                    <span>assessed: CFG-ENV-FILE, SRC-FLASK-COOKIE, CFG-TLS-VERIFY, CFG-KEY-MATERIAL</span>
                    <span className={s.lineMuted}>skipped: SRC-EXPRESS-COOKIE (0 JS/TS), DEP-ADVISORY (offline)</span>
                  </div>
                  <div className={s.artifactFooterStrip}>
                    <span className={`${s.artifactStatusText} ${s.verdictCleared}`}>
                      4 of 6 rules assessed
                    </span>
                    <span className={s.artifactMetaMono}>cap_drop=ALL</span>
                  </div>
                </>
              )}

              {auditPhase === "verdict" && (
                <>
                  <div className={s.artifactLines}>
                    <span className={s.lineMuted}># app/config.py:4 — SRC-FLASK-COOKIE (1.4.2 vs retest)</span>
                    <span className={s.lineDiffRemove}>- SESSION_COOKIE_SECURE = False</span>
                    <span className={s.lineDiffAdd}>+ SESSION_COOKIE_SECURE = True</span>
                    <span className={s.lineMuted}>secrets_retained: 0  |  unassessed_scopes: 3 listed</span>
                  </div>
                  <div className={s.artifactFooterStrip}>
                    <span className={`${s.artifactStatusText} ${s.verdictFindings}`}>
                      2 findings cited · 2 skipped disclosed
                    </span>
                    <span className={s.artifactMetaMono}>app/config.py:4</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <dl className={s.workflowSpecs}>
            <div className={s.workflowSpecRow}>
              <dt>Input</dt>
              <dd>
                Pinned GitHub commit SHA or bounded source archive covering the
                revision under review.
              </dd>
            </div>
            <div className={s.workflowSpecRow}>
              <dt>Execution</dt>
              <dd>
                Mounts the snapshot read-only inside an offline, non-root
                scanner for AST, config, key-material, and pin checks.
              </dd>
            </div>
            <div className={s.workflowSpecRow}>
              <dt>Output</dt>
              <dd>
                Line-cited findings with source excerpts alongside cleared
                checks, skipped rules, and unassessed gaps.
              </dd>
            </div>
          </dl>
        </div>

        <Link href="/workspace/audits/new" className={s.workflowActionLink}>
          <span>Start a repository audit</span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </article>
    </div>
  );
}
