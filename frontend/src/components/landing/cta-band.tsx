import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./sections.module.css";

export function CtaBand() {
  return (
    <section
      id="start"
      className={s.bandCta}
      aria-labelledby="cta-heading"
    >
      <div className={s.ctaIsoBackdrop} aria-hidden="true" />

      <div className={s.railLight}>
        <span className={s.pinLeftLight} aria-hidden="true" />
        <span className={s.pinRightLight} aria-hidden="true" />

        <div className={s.ctaInner}>
          <h2 id="cta-heading" className={s.ctaHeadline}>
            Verify the claim before you trust it.
          </h2>

          <p className={s.ctaLead}>
            Reproduce reported vulnerabilities inside air-gapped Firecracker
            microVMs or audit a repository read-only.
          </p>

          <div className={s.ctaActions}>
            <Link
              href="/workspace/verifications/new"
              className={s.ctaBtnPrimary}
            >
              <span>Verify a finding</span>
              <ArrowRight
                size={15}
                strokeWidth={1.85}
                className={s.btnArrowInline}
                aria-hidden="true"
              />
            </Link>

            <Link href="/workspace/audits/new" className={s.ctaBtnSecondary}>
              <span>Audit a repository</span>
              <ArrowRight
                size={15}
                strokeWidth={1.85}
                className={s.btnArrowInline}
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>

        <span className={s.pinBottomLeftLight} aria-hidden="true" />
        <span className={s.pinBottomRightLight} aria-hidden="true" />
      </div>
    </section>
  );
}
