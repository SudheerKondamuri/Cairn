"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Wordmark } from "@/components/brand";
import s from "./landing.module.css";

function subscribeScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}

const isScrolled = () => window.scrollY > 12;
const serverFalse = () => false;

export function LandingHeader() {
  const scrolled = useSyncExternalStore(subscribeScroll, isScrolled, serverFalse);

  return (
    <header className={s.header} data-scrolled={scrolled}>
      <div className={`${s.shell} ${s.headerInner}`}>
        <Link href="/" aria-label="Cairn home" className={s.brandLink}>
          <Wordmark />
        </Link>

        <nav aria-label="Primary navigation" className={s.navLinks}>
          <a href="#architecture" className={s.navLink}>
            Architecture
          </a>
          <a href="#workflows" className={s.navLink}>
            Workflows
          </a>
          <a href="#evidence" className={s.navLink}>
            Evidence
          </a>
          <Link href="/guide" className={s.navLink}>
            Guide
          </Link>
        </nav>

        <Link href="/workspace" className={s.headerCta}>
          Open workspace
        </Link>
      </div>
    </header>
  );
}
