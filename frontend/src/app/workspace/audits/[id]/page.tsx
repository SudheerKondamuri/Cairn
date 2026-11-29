import { notFound } from "next/navigation";
import { VerificationDetail } from "@/components/verification-detail";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^(inv|aud)-[a-zA-Z0-9-]{1,100}$/.test(id)) notFound();
  return <VerificationDetail id={id} />;
}

