import { ActivityHistory } from "@/components/activity-history";

export const metadata = {
  title: "Verifications · Cairn",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ActivityHistory
      lockedWorkflow="verification"
      title="Verifications"
      description="Claim reviews, deterministic source predicate checks, revision check snapshots, and sandboxed verification reports."
    />
  );
}

