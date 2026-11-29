import { ActivityHistory } from "@/components/activity-history";

export const metadata = {
  title: "Application audits · Cairn",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ActivityHistory
      lockedWorkflow="audit"
      title="Application audits"
      description="Read-only static audits of source archives and pinned GitHub revisions, ready for triage and revision comparison."
    />
  );
}

