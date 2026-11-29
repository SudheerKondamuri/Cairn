import { notFound, redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import { ProjectDetailView } from "@/components/project-detail-view";

export const metadata = {
  title: "Project · Cairn",
  robots: { index: false, follow: false },
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^prj-[a-zA-Z0-9-]{4,64}$/.test(id)) notFound();
  const account = await currentAccount();
  if (!account) {
    redirect(
      `/sign-in?returnTo=${encodeURIComponent(`/workspace/projects/${id}`)}`,
    );
  }
  return <ProjectDetailView id={id} />;
}
