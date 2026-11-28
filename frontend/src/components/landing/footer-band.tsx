import Link from "next/link";
import { Wordmark } from "@/components/brand";
import s from "./sections.module.css";

export function FooterBand() {
  return (
    <footer className={s.bandFooter}>
      <div className={s.footerRail}>
        {/* Small architectural corner-bracket accents (permitted in footer only) */}
        <span className={s.footerCornerTL} aria-hidden="true" />
        <span className={s.footerCornerTR} aria-hidden="true" />
        <span className={s.footerCornerBL} aria-hidden="true" />
        <span className={s.footerCornerBR} aria-hidden="true" />

        <div className={s.footerInner}>
          <div className={s.footerTop}>
            <div className={s.footerBrandCol}>
              <Link
                href="/"
                aria-label="Cairn home"
                className={s.footerBrandLink}
              >
                <Wordmark />
              </Link>
              <p className={s.footerTagline}>
                Isolated exploit verification and repository audits inside
                Firecracker microVMs.
              </p>
            </div>

            <nav
              className={s.footerColumns}
              aria-label="Footer navigation"
            >
              <div className={s.footerCol}>
                <h3 className={s.footerColHeading}>Workflows</h3>
                <ul className={s.footerList}>
                  <li>
                    <Link
                      href="/operator/investigations/new"
                      className={s.footerLink}
                    >
                      Verify a finding
                    </Link>
                  </li>
                  <li>
                    <Link href="/operator/audits/new" className={s.footerLink}>
                      Audit a repository
                    </Link>
                  </li>
                  <li>
                    <Link href="/operator" className={s.footerLink}>
                      Open workspace
                    </Link>
                  </li>
                  <li>
                    <Link href="/operator/activity" className={s.footerLink}>
                      Activity log
                    </Link>
                  </li>
                </ul>
              </div>

              <div className={s.footerCol}>
                <h3 className={s.footerColHeading}>Examples</h3>
                <ul className={s.footerList}>
                  <li>
                    <Link
                      href="/investigations/northstar-vulnerable"
                      className={s.footerLink}
                    >
                      Northstar vulnerable
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/investigations/northstar-patched"
                      className={s.footerLink}
                    >
                      Northstar patched
                    </Link>
                  </li>
                  <li>
                    <Link href="/investigations" className={s.footerLink}>
                      All recorded runs
                    </Link>
                  </li>
                </ul>
              </div>

              <div className={s.footerCol}>
                <h3 className={s.footerColHeading}>Reference</h3>
                <ul className={s.footerList}>
                  <li>
                    <Link href="/guide" className={s.footerLink}>
                      Using Cairn
                    </Link>
                  </li>
                  <li>
                    <Link href="/privacy" className={s.footerLink}>
                      Data use &amp; privacy
                    </Link>
                  </li>
                  <li>
                    <a
                      href="https://github.com/SudheerKondamuri/Cairn"
                      target="_blank"
                      rel="noreferrer"
                      className={s.footerLink}
                    >
                      GitHub
                    </a>
                  </li>
                </ul>
              </div>
            </nav>
          </div>

          <div className={s.footerBottom}>
            <span className={s.footerCopy}>© Cairn</span>
            <code className={s.footerRuntime}>FIRECRACKER KVM · EGRESS: OFF</code>
          </div>
        </div>
      </div>
    </footer>
  );
}
