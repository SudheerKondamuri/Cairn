import { CairnMark } from "@/components/brand";
import s from "./sections.module.css";

type PreviewRun = {
  id: string;
  title: string;
  workflow: string;
  scope: string;
  digest: string;
  verdict: string;
  emerald?: boolean;
  selected?: boolean;
};

const WORKSPACE_PREVIEW_RUNS: PreviewRun[] = [
  {
    id: "northstar-vuln",
    title: "Northstar Diagnostics 1.4.2",
    workflow: "Report verification",
    scope: "CWE-78",
    digest: "df2e99034def",
    verdict: "Verified",
    emerald: true,
    selected: true,
  },
  {
    id: "northstar-patched",
    title: "Northstar Diagnostics 1.4.3",
    workflow: "Report verification",
    scope: "CWE-78",
    digest: "9b41c7e208aa",
    verdict: "Not reproduced",
  },
  {
    id: "northstar-audit",
    title: "Northstar Config 1.4.2",
    workflow: "Application audit",
    scope: "4/6 checks",
    digest: "5fcb4b4b9afe",
    verdict: "2 findings",
  },
  {
    id: "northstar-retest",
    title: "Northstar Config Retest",
    workflow: "Application audit",
    scope: "4/6 checks",
    digest: "3a81e0c4d119",
    verdict: "Cleared",
    emerald: true,
  },
];

export function WorkspaceBand() {
  return (
    <section
      id="workspace"
      className={s.bandLight}
      aria-labelledby="workspace-heading"
    >
      <div className={s.railLight}>
        <span className={s.pinLeftLight} aria-hidden="true" />
        <span className={s.pinRightLight} aria-hidden="true" />

        <div className={s.workspaceInner}>
          <div className={s.workspaceHeader}>
            <h2 id="workspace-heading" className={s.workspaceHeadline}>
              Inside the workspace.
            </h2>
            <p className={s.workspaceLead}>
              Submit archives or pinned commits, follow live microVM teardown,
              compare revisions, and export redacted evidence bundles.
            </p>
          </div>

          <figure
            className={s.workspaceFrame}
            aria-label="Preview of the authenticated Cairn operator workspace showing recent verifications, audits, and an inspected verified finding"
          >
            {/* Minimal architectural window chrome */}
            <div className={s.wsChrome} aria-hidden="true">
              <div className={s.wsBrand}>
                <CairnMark className={s.wsMark} />
                <span className={s.wsBrandText}>cairn</span>
              </div>
              <div className={s.wsTabs}>
                <span className={s.wsTabActive}>Workspace</span>
                <span className={s.wsTab}>Investigations</span>
                <span className={s.wsTab}>Audits</span>
                <span className={s.wsTab}>Activity</span>
              </div>
              <div className={s.wsChromeMeta}>
                <span className={s.wsStatusDot} />
                <span className={s.wsChromePath}>/workspace</span>
              </div>
            </div>

            {/* Real Cairn workspace layout preview */}
            <div className={s.wsCanvas} aria-hidden="true">
              <div className={s.wsMainPane}>
                <div className={s.wsTopRow}>
                  <div>
                    <div className={s.wsPageTitle}>Workspace</div>
                    <div className={s.wsPageSub}>Recent verifications and repository audits</div>
                  </div>
                  <div className={s.wsActionRow}>
                    <span className={s.wsBtnDark}>Verify a report</span>
                    <span className={s.wsBtnLight}>Audit an application</span>
                  </div>
                </div>

                <div className={s.wsKpiRow}>
                  <div className={s.wsKpi}>
                    <span className={s.wsKpiLabel}>Shown runs</span>
                    <span className={s.wsKpiVal}>4</span>
                  </div>
                  <div className={s.wsKpi}>
                    <span className={s.wsKpiLabel}>Claim verifications</span>
                    <span className={s.wsKpiVal}>2</span>
                  </div>
                  <div className={s.wsKpi}>
                    <span className={s.wsKpiLabel}>Application audits</span>
                    <span className={s.wsKpiVal}>2</span>
                  </div>
                  <div className={s.wsKpi}>
                    <span className={s.wsKpiLabel}>Completed</span>
                    <span className={s.wsKpiVal}>4</span>
                  </div>
                </div>

                <div className={s.wsTableWrap}>
                  <div className={s.wsTableHead}>
                    <span>Target</span>
                    <span>Workflow</span>
                    <span>Digest</span>
                    <span>Outcome</span>
                  </div>

                  {WORKSPACE_PREVIEW_RUNS.map((run) => (
                    <div
                      key={run.id}
                      className={`${s.wsTableRow} ${
                        run.selected ? s.wsTableRowActive : ""
                      }`}
                    >
                      <span className={s.wsRowTitle}>{run.title}</span>
                      <span className={s.wsRowMuted}>
                        {run.workflow} · {run.scope}
                      </span>
                      <code className={s.wsRowDigest}>{run.digest}</code>
                      <span
                        className={
                          run.emerald ? s.wsOutcomeEmerald : s.wsOutcomeNeutral
                        }
                      >
                        <span
                          className={
                            run.emerald ? s.wsDotEmerald : s.wsDotNeutral
                          }
                        />
                        {run.verdict}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <aside className={s.wsDetailPane}>
                <div className={s.wsDetailHeader}>
                  <div className={s.wsDetailVerdict}>
                    <span className={s.wsDotEmerald} />
                    <span>Vulnerability verified</span>
                  </div>
                  <div className={s.wsDetailTitle}>Northstar Diagnostics 1.4.2</div>
                </div>

                <div className={s.wsDetailList}>
                  <div className={s.wsDetailRow}>
                    <span className={s.wsDetailKey}>Sandbox</span>
                    <code className={s.wsDetailVal}>sbx-cairn7b4b8d03</code>
                  </div>
                  <div className={s.wsDetailRow}>
                    <span className={s.wsDetailKey}>Network</span>
                    <code className={s.wsDetailVal}>egress: off · 127.0.0.1</code>
                  </div>
                  <div className={s.wsDetailRow}>
                    <span className={s.wsDetailKey}>Source</span>
                    <code className={s.wsDetailVal}>sha256:df2e99034def</code>
                  </div>
                  <div className={s.wsDetailRow}>
                    <span className={s.wsDetailKey}>Guest</span>
                    <code className={s.wsDetailVal}>deleted after run</code>
                  </div>
                </div>

                <div className={s.wsOracleBox}>
                  <div className={s.wsOracleTitle}>Independent recheck</div>
                  <code className={s.wsOracleToken}>
                    cairn-independent-79561e283747f199
                  </code>
                  <div className={s.wsOracleStatus}>Marker observed · HTTP 200</div>
                </div>
              </aside>
            </div>
          </figure>
        </div>

        <span className={s.pinBottomLeftLight} aria-hidden="true" />
        <span className={s.pinBottomRightLight} aria-hidden="true" />
      </div>
    </section>
  );
}
