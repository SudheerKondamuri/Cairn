import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { ProjectsView } from "@/components/projects-view";

export const metadata = {
  title: "Projects · Cairn",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const account = await currentAccount();
  if (!account) redirect("/sign-in?returnTo=%2Fworkspace%2Fprojects");
  return <ProjectsView />;
}
