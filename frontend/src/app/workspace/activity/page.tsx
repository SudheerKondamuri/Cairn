import { ActivityHistory } from "@/components/activity-history";

export const metadata = {
  title: "Activity · Cairn",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ActivityHistory />;
}

