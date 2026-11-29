import { WorkspaceDashboard } from "@/components/workspace-dashboard";
import { configuredProviders, currentAccount } from "@/lib/auth";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [account, query] = await Promise.all([currentAccount(), searchParams]);
  const providers = Object.entries(configuredProviders()).filter(
    ([, enabled]) => enabled,
  );
  return (
    <>
      {query.error === "connection" && (
        <p className="error-notice" role="alert">
          The account connection failed. Check the selected provider account and
          try again.
        </p>
      )}
      <WorkspaceDashboard />
      {account && !account.local && providers.length > 0 && (
        <section className="content-panel workspace-entry">
          <h2>Connected accounts</h2>
          {providers.map(([provider]) => (
            <div key={provider}>
              <a
                className="subtle-button"
                href={`/api/auth/${provider}?link=1`}
              >
                {account.identities.some((id) => id.startsWith(provider + ":"))
                  ? "Reconnect"
                  : "Connect"}{" "}
                {provider === "github" ? "GitHub" : "Google"}
              </a>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
