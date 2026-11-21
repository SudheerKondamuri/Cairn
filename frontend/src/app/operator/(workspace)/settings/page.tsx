import { redirect } from "next/navigation";
import {
  configuredProviders,
  currentAccount,
  defaultCapabilitiesFromEnv,
} from "@/lib/auth";
import { SettingsView } from "@/components/settings-view";

export const metadata = {
  title: "Settings · Cairn",
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const account = await currentAccount();
  if (!account) redirect("/operator/sign-in?returnTo=%2Foperator%2Fsettings");
  const params = await searchParams;
  return (
    <SettingsView
      account={account}
      capabilities={account.capabilities ?? defaultCapabilitiesFromEnv()}
      providers={configuredProviders()}
      connectedProvider={params.connected}
      errorCode={params.error}
    />
  );
}

