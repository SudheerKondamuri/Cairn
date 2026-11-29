import { Suspense } from "react";
import { ClaimReviewIntake } from "@/components/claim-review-intake";
import { NewInvestigation } from "@/components/new-investigation";
import { RevisionIntake } from "@/components/revision-intake";
import { configuredProviders, localAccessEnabled } from "@/lib/auth";
export const metadata = { title: "Verify a finding · Cairn" };
export default async function Page() {
  const local = await localAccessEnabled();
  const githubAvailable = configuredProviders().github;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Verify a finding</h1>
          <p>
            Evaluate one specific security claim against deterministic static
            predicates, saved audit findings, or recorded CI checks.
          </p>
        </div>
      </div>
      <Suspense fallback={<div className="loading-state" role="status">Loading claim verification…</div>}>
        <ClaimReviewIntake isLocal={local} githubAvailable={githubAvailable} />
      </Suspense>
      <details className="content-panel" style={{ marginTop: "24px" }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>
          Advanced · Live VM reproduction (legacy Celesto sandbox)
        </summary>
        <div style={{ marginTop: "16px" }}>
          <NewInvestigation isLocal={local} githubAvailable={githubAvailable} />
        </div>
      </details>
      {!local && (
        <details className="content-panel" style={{ marginTop: "24px" }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            Save a GitHub check-run snapshot without sandbox execution
          </summary>
          <div style={{ marginTop: "16px" }}>
            <RevisionIntake githubAvailable={githubAvailable} />
          </div>
        </details>
      )}
    </>
  );
}
