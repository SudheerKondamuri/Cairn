import { AuthShell } from "@/components/auth-shell";
import { VerifyEmailView } from "@/components/verify-email-view";

export const metadata = {
  title: "Verify email · Cairn",
  robots: { index: false },
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <AuthShell skipLabel="Skip to email verification">
      <VerifyEmailView token={token} />
    </AuthShell>
  );
}
