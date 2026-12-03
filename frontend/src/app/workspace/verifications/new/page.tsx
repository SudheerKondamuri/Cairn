import { Suspense } from "react";
import Link from "next/link";
import { Box, FileSearch } from "lucide-react";
import { ClaimReviewIntake } from "@/components/claim-review-intake";
import { NewInvestigation } from "@/components/new-investigation";
import { RevisionIntake } from "@/components/revision-intake";
import { configuredProviders, localAccessEnabled } from "@/lib/auth";

export const metadata = { title: "Verify a finding · Cairn" };

type Method = "live" | "static";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ method?: string }>;
}) {
  const { method: rawMethod } = await searchParams;
  const method: Method = rawMethod === "static" ? "static" : "live";
  const local = await localAccessEnabled();
  const githubAvailable = configuredProviders().github;

  return (
    <div className="claim-intake vf-page">
      <div className="page-heading">
        <div>
          <h1>Verify a finding</h1>
          <p>
            Reproduce a reported vulnerability inside an isolated microVM, or
            check one claim against a source snapshot.
          </p>
        </div>
      </div>

      <nav className="vf-methods" aria-label="Verification method">
        <Link
          href="/workspace/verifications/new"
          className="vf-method"
          aria-current={method === "live" ? "page" : undefined}
        >
          <span className="vf-method-icon" aria-hidden="true">
            <Box size={20} />
          </span>
          <span className="vf-method-copy">
            <span className="vf-method-kicker">Recommended · Celesto microVM</span>
            <strong>Live reproduction</strong>
            <small>
              Boot the app in an air-gapped Firecracker guest, replay the
              claimed exploit, and confirm it with an independent recheck.
            </small>
          </span>
        </Link>
        <Link
          href="/workspace/verifications/new?method=static"
          className="vf-method"
          aria-current={method === "static" ? "page" : undefined}
        >
          <span className="vf-method-icon" aria-hidden="true">
            <FileSearch size={20} />
          </span>
          <span className="vf-method-copy">
            <span className="vf-method-kicker">Read-only · offline scanner</span>
            <strong>Static source check</strong>
            <small>
              Evaluate one claim against a deterministic source predicate,
              a saved audit finding, or recorded CI checks.
            </small>
          </span>
        </Link>
      </nav>

      {method === "live" ? (
        <NewInvestigation isLocal={local} githubAvailable={githubAvailable} />
      ) : (
        <>
          <Suspense
            fallback={
              <div className="loading-state" role="status">
                Loading claim verification…
              </div>
            }
          >
            <ClaimReviewIntake isLocal={local} githubAvailable={githubAvailable} />
          </Suspense>
          {!local && (
            <details className="vf-more">
              <summary>Save a GitHub check-run snapshot without sandbox execution</summary>
              <div>
                <RevisionIntake githubAvailable={githubAvailable} />
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}
