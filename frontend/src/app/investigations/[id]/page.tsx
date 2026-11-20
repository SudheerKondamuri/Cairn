import { Suspense } from "react";
import { notFound } from "next/navigation";
import { published, publishedAudits } from "@/lib/reports";
import { WorkspaceShell } from "@/components/workspace-shell";
import { AuditReportView } from "@/components/audit-report-view";
import { ReportView } from "@/components/report-view";
import { signedIn, localAccessEnabled } from "@/lib/auth";
export function generateStaticParams() {
  return [
    ...published.map((item) => ({ id: item.slug })),
    ...publishedAudits.map((item) => ({ id: item.slug })),
  ];
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item =
    published.find((item) => item.slug === id) ||
    publishedAudits.find((item) => item.slug === id);
  return {
    title: item
      ? `${item.title} ${item.version} · Cairn`
      : "Investigation not found · Cairn",
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = published.find((item) => item.slug === id);
  const auditItem = publishedAudits.find((item) => item.slug === id);
  if (!item && !auditItem) notFound();
  const isAuth = await signedIn();
  const isLocal = await localAccessEnabled();
  return (
    <WorkspaceShell operator={isAuth} local={isLocal}>
      {item ? (
        <ReportView
          report={item.report}
          title={`${item.title} / ${item.version}`}
          download={`/evidence/${item.slug}.json`}
        />
      ) : (
        <Suspense fallback={<div className="loading-state" role="status">Loading audit example…</div>}>
          <AuditReportView
            audit={auditItem!.audit}
            auditId={auditItem!.slug}
            download={auditItem!.download}
            back="/investigations"
            readOnly
          />
        </Suspense>
      )}
    </WorkspaceShell>
  );
}
