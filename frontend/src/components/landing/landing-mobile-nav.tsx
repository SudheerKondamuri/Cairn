"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import s from "./hero.module.css";

const LANDING_LINKS = [
  { href: "/workspace/audits/new", label: "Audit a repository" },
  { href: "/workspace/verifications/new", label: "Verify a finding" },
  { href: "/examples", label: "Recorded examples" },
  { href: "/guide", label: "Using Cairn" },
];

export function LandingMobileNav() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className={s.mobileNavWrap} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={s.mobileMenuBtn}
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={open}
        aria-controls="cairn-landing-mobile-menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        {open ? (
          <X size={18} strokeWidth={1.85} aria-hidden="true" />
        ) : (
          <Menu size={18} strokeWidth={1.85} aria-hidden="true" />
        )}
      </button>

      {open && (
        <nav
          id="cairn-landing-mobile-menu"
          className={s.mobileMenuPanel}
          aria-label="Mobile navigation"
        >
          {LANDING_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={s.mobileMenuLink}
              onClick={() => setOpen(false)}
            >
              <span>{item.label}</span>
              <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
