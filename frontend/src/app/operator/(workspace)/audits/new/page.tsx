import { redirect } from "next/navigation";
import {
  configuredProviders,
  currentAccount,
  defaultCapabilitiesFromEnv,
} from "@/lib/auth";
import { AuditIntake } from "@/components/audit-intake";

export const metadata = {
  title: "Audit an application · Cairn",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const account = await currentAccount();
  if (!account) redirect("/operator/sign-in?returnTo=%2Foperator%2Faudits%2Fnew");
  const capabilities = account.capabilities ?? defaultCapabilitiesFromEnv();
  const providers = configuredProviders();
  return (
    <AuditIntake
      capabilities={capabilities}
      hasGitHub={providers.github || capabilities.dependencies.github_app === "available"}
    />
  );
}

