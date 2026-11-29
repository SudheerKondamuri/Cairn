import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import s from "./sections.module.css";

export function ProofBand() {
  return (
    <section
      id="proof"
      className={s.bandDark}
      aria-labelledby="proof-heading"
    >
      <div className={s.railDark}>
        <span className={s.pinLeftDark} aria-hidden="true" />
        <span className={s.pinRightDark} aria-hidden="true" />

        <div className={s.proofInner}>
          <div className={s.proofGrid}>
            <div className={s.proofArtColumn}>
              <div className={s.proofArtStage}>
                <Image
                  src="/art/proof-verified.png"
                  alt="Isometric sealed containment cube locked in a confirmed verified state, with a recessed matte emerald-teal verification crystal set into the brushed-aluminum top deck above the enclosed dark silicon core"
                  width={766}
                  height={875}
                  sizes="(max-width: 760px) 80vw, 42vw"
                  className={s.proofArtImg}
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className={s.proofCopyColumn}>
              <h2 id="proof-heading" className={s.proofHeadline}>
                Proof you can inspect.
              </h2>

              <p className={s.proofLead}>
                Every run closes with a clear verdict—Verified, Not reproduced,
                or Inconclusive—bound to the exact source SHA-256 digest, HTTP
                trace, and independent marker check.
              </p>

              <div className={s.proofCaption} aria-label="Verified artifact sample">
                <span className={s.proofVerdict}>
                  <span className={s.proofEmeraldSquare} aria-hidden="true" />
                  <span>Verified</span>
                </span>
                <span className={s.proofCaptionSep} aria-hidden="true" />
                <code className={s.proofDigest}>sha256:df2e99034def</code>
              </div>

              <div className={s.proofLinkWrap}>
                <Link
                  href="/examples/northstar-vulnerable"
                  className={s.proofExampleLink}
                >
                  <span>Inspect recorded example</span>
                  <ArrowRight
                    size={15}
                    strokeWidth={1.85}
                    className={s.btnArrowInline}
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>
          </div>
        </div>

        <span className={s.pinBottomLeftDark} aria-hidden="true" />
        <span className={s.pinBottomRightDark} aria-hidden="true" />
      </div>
    </section>
  );
}
