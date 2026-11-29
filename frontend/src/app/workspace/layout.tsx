import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentAccount, defaultCapabilitiesFromEnv, sanitizeReturnTo } from "@/lib/auth";
import { WorkspaceShell } from "@/components/workspace-shell";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Your workspace · Cairn",
  robots: { index: false, follow: false },
};

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const account = await currentAccount();
  if (!account) {
    const hdrs = await headers();
    const requested = sanitizeReturnTo(hdrs.get("x-cairn-return-to"));
    const target =
      requested !== "/workspace"
        ? `/sign-in?error=session_required&returnTo=${encodeURIComponent(requested)}`
        : "/sign-in?error=session_required";
    redirect(target);
  }
  return (
    <WorkspaceShell
      operator
      local={!!account.local}
      initialAccount={account}
      initialCapabilities={account.capabilities ?? defaultCapabilitiesFromEnv()}
    >
      {children}
    </WorkspaceShell>
  );
}
