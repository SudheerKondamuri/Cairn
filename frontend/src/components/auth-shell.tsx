import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import { display, body } from "@/lib/public-fonts";
import s from "@/app/sign-in/sign-in.module.css";

export function AuthShell({
  skipLabel = "Skip to form",
  children,
}: {
  skipLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`${s.page} ${display.variable} ${body.variable}`}>
      <a className={s.skip} href="#auth">
        {skipLabel}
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
          <div className={s.panel}>{children}</div>
          <aside className={s.art} aria-label="Workspace guide">
            <Image
              src="/art/cairn-isolation-stack.png"
              width={588}
              height={824}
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
