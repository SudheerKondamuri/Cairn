import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand";
import { display, body } from "@/lib/public-fonts";
import s from "./sign-in.module.css";
import {
  configuredProviders,
  currentAccount,
  passwordAuthEnabled,
  sanitizeReturnTo,
} from "@/lib/auth";
import { SignInForm } from "@/components/sign-in-form";

export const metadata = { title: "Sign in · Cairn", robots: { index: false } };

const ERROR_MESSAGES: Record<string, string> = {
  denied:
    "Sign-in was cancelled with the identity provider. Choose an option below when ready.",
  expired:
    "Your sign-in window expired before completion. Start sign-in again below.",
  provider_unavailable:
    "That OAuth provider is not configured on this deployment. Sign in with workspace credentials or browse recorded examples.",
  invited:
    "This workspace requires an invited account. Confirm access with your administrator before retrying.",
  session_expired:
    "Your previous session ended. Sign in again to continue to your workspace.",
  session_required:
    "Sign in to open your private workspace, static audits, and claim reviews.",
  signin:
    "Sign-in could not be completed. Check your credentials or invitation and try again.",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    returnTo?: string;
    reset?: string;
    verified?: string;
  }>;
}) {
  const params = await searchParams;
  const returnTo = sanitizeReturnTo(params.returnTo);
  if (await currentAccount()) redirect(returnTo);
  const providers = configuredProviders();
  const passwordAuth = passwordAuthEnabled();
  const errorMessage =
    params.error && params.error !== "session_required"
      ? ERROR_MESSAGES[params.error] || ERROR_MESSAGES.signin
      : "";
  const entryNotice =
    params.reset === "1"
      ? "Your password was updated and all previous sessions were signed out. Sign in with your new password."
      : params.verified === "1"
        ? "Your email address is verified. Sign in to open your workspace."
        : "";

  return (
    <div className={`${s.page} ${display.variable} ${body.variable}`}>
      <a className={s.skip} href="#auth">
        Skip to sign in
      </a>
      <div className={s.frame}>
        <header className={s.header}>
          <Link href="/" aria-label="Cairn home">
            <Wordmark />
          </Link>
          <nav aria-label="Public navigation">
            <Link href="/examples">Examples</Link>
            <Link href="/guide">Guide</Link>
          </nav>
        </header>
        <main id="auth" tabIndex={-1} className={s.main}>
          <div className={s.panel}>
            <SignInForm
              returnTo={returnTo}
              passwordAuth={passwordAuth}
              providers={providers}
              entryError={errorMessage}
              entryNotice={entryNotice}
            />
          </div>
          <aside className={s.art} aria-label="Workspace guide">
            <Image
              src="/art/cairn-isolation-stack.png"
              width="588"
              height="824"
              sizes="(max-width: 740px) 1px, (max-width: 1100px) 32vw, 350px"
              alt=""
              priority
            />
            <Link className={s.guideLink} href="/guide">
              How Cairn reviews code{" "}
              <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
          </aside>
        </main>
        <footer className={s.footer}>
          <Link href="/">Back to Cairn</Link>
          <Link href="/privacy">Data use &amp; privacy</Link>
        </footer>
      </div>
    </div>
  );
}
