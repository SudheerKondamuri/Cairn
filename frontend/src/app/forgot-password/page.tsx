import { AuthShell } from "@/components/auth-shell";
import { ForgotPasswordForm } from "@/components/forgot-password-form";
import { emailDeliveryEnabled, passwordAuthEnabled } from "@/lib/auth";

export const metadata = {
  title: "Reset password · Cairn",
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell skipLabel="Skip to password reset">
      <ForgotPasswordForm
        passwordAuth={passwordAuthEnabled()}
        emailDeliveryAvailable={emailDeliveryEnabled()}
      />
    </AuthShell>
  );
}
