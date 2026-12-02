import { WorkspaceDashboard } from "@/components/workspace-dashboard";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const query = await searchParams;
  return (
    <>
      {query.error === "connection" && (
        <div className="wb-alert" role="alert">
          <span>
            The account connection failed. Check the selected provider account
            in Settings and try again.
          </span>
        </div>
      )}
      <WorkspaceDashboard />
    </>
  );
}
