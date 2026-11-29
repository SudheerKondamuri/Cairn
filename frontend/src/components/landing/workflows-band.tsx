import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./sections.module.css";

type WorkflowBlock = {
  id: string;
  title: string;
  phrase: string;
  cta: string;
  href: string;
  imageSrc: string;
  imageAlt: string;
  width: number;
  height: number;
};

const WORKFLOW_BLOCKS: WorkflowBlock[] = [
  {
    id: "verify",
    title: "Verify a reported finding",
    phrase:
      "Boot the target inside an air-gapped microVM, replay the claimed exploit over loopback, and confirm the marker independently.",
    cta: "Verify a finding",
    href: "/workspace/verifications/new",
    imageSrc: "/art/workflow-verify.png",
    width: 1156,
    height: 831,
    imageAlt:
      "Isometric cutaway of a sealed cylindrical frosted-glass verification chamber on a carbon baseplate with an external overhead optical sight lens and emerald confirmation sensor",
  },
  {
    id: "audit",
    title: "Audit a repository",
    phrase:
      "Mount an archive or pinned commit read-only to check cookies, TLS, secrets, and dependencies—with explicit coverage gaps.",
    cta: "Audit a repository",
    href: "/workspace/audits/new",
    imageSrc: "/art/workflow-audit.png",
    width: 1145,
    height: 726,
    imageAlt:
      "Isometric cutaway of stacked frosted-glass source plates locked inside a bolted read-only rack on a carbon baseplate beneath a stationary optical emerald scan bridge",
  },
];

export function WorkflowsBand() {
  return (
    <section
      id="workflows"
      className={s.bandDark}
      aria-labelledby="workflows-heading"
    >
      <div className={s.railDark}>
        <span className={s.pinLeftDark} aria-hidden="true" />
        <span className={s.pinRightDark} aria-hidden="true" />

        <div className={s.workflowsInner}>
          <div className={s.workflowsHeader}>
            <h2 id="workflows-heading" className={s.workflowsHeadline}>
              Two ways into containment.
            </h2>
            <p className={s.workflowsSub}>
              Submit a disputed security report for live reproduction, or sweep
              a pinned source revision read-only.
            </p>
          </div>

          <div className={s.workflowsSplit}>
            <span className={s.splitPinTL} aria-hidden="true" />
            <span className={s.splitPinTM} aria-hidden="true" />
            <span className={s.splitPinTR} aria-hidden="true" />
            <span className={s.splitPinBL} aria-hidden="true" />
            <span className={s.splitPinBM} aria-hidden="true" />
            <span className={s.splitPinBR} aria-hidden="true" />

            {WORKFLOW_BLOCKS.map((item, idx) => (
              <article
                key={item.id}
                className={`${s.workflowBlock} ${
                  idx === 1 ? s.workflowBlockRight : ""
                }`}
              >
                <div className={s.workflowArtStage}>
                  <Image
                    src={item.imageSrc}
                    alt={item.imageAlt}
                    width={item.width}
                    height={item.height}
                    sizes="(max-width: 760px) 90vw, 42vw"
                    className={s.workflowArtImg}
                    referrerPolicy="no-referrer"
                  />
                </div>

                <div className={s.workflowText}>
                  <h3 className={s.workflowTitle}>{item.title}</h3>
                  <p className={s.workflowPhrase}>{item.phrase}</p>

                  <div className={s.workflowCtaWrap}>
                    <Link href={item.href} className={s.heroMatchBtnDark}>
                      <span>{item.cta}</span>
                      <ArrowRight
                        size={15}
                        strokeWidth={1.85}
                        className={s.btnArrowInline}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        <span className={s.pinBottomLeftDark} aria-hidden="true" />
        <span className={s.pinBottomRightDark} aria-hidden="true" />
      </div>
    </section>
  );
}
