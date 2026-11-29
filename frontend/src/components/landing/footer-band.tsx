import Link from "next/link";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { Wordmark } from "@/components/brand";
import s from "./sections.module.css";

const directory = [
  {
    title: "Workspace",
    links: [
      ["Verify a finding", "/workspace/verifications/new"],
      ["Audit a repository", "/workspace/audits/new"],
      ["Open workspace", "/workspace"],
      ["Activity log", "/workspace/activity"],
    ],
  },
  {
    title: "Examples",
    links: [
      ["Original finding", "/examples/northstar-vulnerable"],
      ["After the fix", "/examples/northstar-patched"],
      ["All recorded runs", "/examples"],
    ],
  },
  {
    title: "Reference",
    links: [
      ["Using Cairn", "/guide"],
      ["Data use & privacy", "/privacy"],
      ["GitHub", "https://github.com/SudheerKondamuri/Cairn"],
    ],
  },
] as const;

export function FooterBand() {
  return (
    <footer id="site-footer" className={s.bandFooter}>
      <div className={s.footerRail}>
        <div className={s.footerBody}>
          <div className={s.signature}>
            <Link href="/" aria-label="Cairn home">
              <Wordmark />
            </Link>
            <p>Code audits and security claim verification.</p>
          </div>
          <nav aria-label="Footer navigation" className={s.footerDirectory}>
            {directory.map(({ title, links }) => (
              <div className={s.directoryRow} key={title}>
                <h2>{title}</h2>
                <ul>
                  {links.map(([label, href]) => (
                    <li key={href}>
                      {href.startsWith("https:") ? (
                        <a href={href} target="_blank" rel="noreferrer">
                          {label}
                          <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                      ) : (
                        <Link href={href}>{label}</Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className={s.footerBase}>
          <span>© Cairn</span>
          <a href="#cairn-home">
            Back to top <ArrowUp size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
