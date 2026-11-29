import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./sections.module.css";

export function WorkflowFrame() {
  return (
    <div className={s.flushGridTwo}>
      <span className={s.tickTL} aria-hidden="true" />
      <span className={s.tickTM} aria-hidden="true" />
      <span className={s.tickTR} aria-hidden="true" />
      <span className={s.tickBL} aria-hidden="true" />
      <span className={s.tickBM} aria-hidden="true" />
      <span className={s.tickBR} aria-hidden="true" />

      {/* LEFT COLUMN: VERIFY A FINDING */}
      <article className={s.workflowPane}>
        <div className={s.telemetryWindow} aria-label="Exploit verification telemetry preview">
          <div className={s.telemetryWindowHead}>
            <span className={s.telemetryMonoCommand}>
              POST /verify · air-gapped kvm
            </span>
            <span className={s.verdictTagVerified}>VERIFIED</span>
          </div>

          <div className={s.telemetryBody}>
            <div className={s.traceStepRow}>
              <span className={s.traceStepKey}>runtime</span>
              <span className={s.traceStepVal}>
                firecracker-kvm · 127.0.0.1:5002
              </span>
            </div>
            <div className={s.traceStepRow}>
              <span className={s.traceStepKey}>egress</span>
              <span className={s.traceStepVal}>0B · blocked before boot</span>
            </div>
            <div className={s.traceStepRow}>
              <span className={s.traceStepKey}>oracle</span>
              <span className={s.traceStepValAccent}>
                fresh-token marker observed out-of-loop
              </span>
            </div>
          </div>

          <div className={s.telemetryFoot}>
            <span className={s.telemetryDigest}>sha256:df2e99034def</span>
            <span className={s.telemetryLatency}>0ms egress · guest deleted</span>
          </div>
        </div>

        <div className={s.workflowCopyBlock}>
          <h3 className={s.workflowHeading}>Verify a finding</h3>
          <p className={s.workflowSummary}>
            Run reported exploits inside a sealed Firecracker microVM and
            confirm real impact with an independent external oracle.
          </p>
          <div className={s.workflowActionRow}>
            <Link
              href="/workspace/verifications/new"
              className={s.pillCtaDark}
            >
              <span>Verify a finding</span>
              <ArrowRight
                size={15}
                strokeWidth={1.85}
                className={s.ctaArrow}
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </article>

      {/* RIGHT COLUMN: AUDIT A REPOSITORY */}
      <article className={`${s.workflowPane} ${s.workflowPaneRight}`}>
        <div className={s.telemetryWindow} aria-label="Repository audit telemetry preview">
          <div className={s.telemetryWindowHead}>
            <span className={s.telemetryMonoCommand}>
              snapshot: read-only · 6 deterministic rules
            </span>
            <span className={s.verdictTagAssessed}>ASSESSED</span>
          </div>

          <div className={s.telemetryBody}>
            <div className={s.traceStepRow}>
              <span className={s.traceStepKey}>mount</span>
              <span className={s.traceStepVal}>
                /scan/input:ro · UID 10001 · offline
              </span>
            </div>
            <div className={s.traceStepRow}>
              <span className={s.traceStepKey}>ast rules</span>
              <span className={s.traceStepVal}>
                app/config.py:4 · client/http.ts:19
              </span>
            </div>
            <div className={s.traceStepRow}>
              <span className={s.traceStepKey}>ledger</span>
              <span className={s.traceStepValAccent}>
                2 findings · 4 assessed · 2 skipped explicit
              </span>
            </div>
          </div>

          <div className={s.telemetryFoot}>
            <span className={s.telemetryDigest}>sha256:5fcb4b4b9afe</span>
            <span className={s.telemetryLatency}>0 secrets retained</span>
          </div>
        </div>

        <div className={s.workflowCopyBlock}>
          <h3 className={s.workflowHeading}>Audit a repository</h3>
          <p className={s.workflowSummary}>
            Sweep pinned source snapshots read-only across six deterministic
            rules with line-cited findings and explicit coverage gaps.
          </p>
          <div className={s.workflowActionRow}>
            <Link href="/workspace/audits/new" className={s.pillCtaDark}>
              <span>Audit a repository</span>
              <ArrowRight
                size={15}
                strokeWidth={1.85}
                className={s.ctaArrow}
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}
