import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  configuredProviders,
  currentAccount,
  defaultCapabilitiesFromEnv,
} from "@/lib/auth";
import { AuditIntake } from "@/components/audit-intake";

export const metadata = {
  title: "Audit a repository · Cairn",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const account = await currentAccount();
  if (!account) redirect("/sign-in?returnTo=%2Fworkspace%2Faudits%2Fnew");
  const capabilities = account.capabilities ?? defaultCapabilitiesFromEnv();
  const providers = configuredProviders();
  return (
    <Suspense
      fallback={
        <div className="loading-state" role="status">
          Loading repository audit form…
        </div>
      }
    >
      <AuditIntake
        capabilities={capabilities}
        hasGitHub={providers.github || capabilities.dependencies.github_app === "available"}
      />
    </Suspense>
  );
}

