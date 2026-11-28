import s from "./sections.module.css";

type ContainmentStage = {
  id: string;
  label: string;
  caption: string;
  highlight?: boolean;
};

const CONTAINMENT_STAGES: ContainmentStage[] = [
  {
    id: "intake",
    label: "Intake",
    caption:
      "Stage the source archive or pinned commit and compute its SHA-256 digest.",
  },
  {
    id: "chamber",
    label: "Sealed chamber",
    caption:
      "Run the target inside an air-gapped Firecracker microVM with egress off.",
  },
  {
    id: "external-check",
    label: "External check",
    caption:
      "Send a fresh control-plane token from outside the loop to confirm the marker.",
    highlight: true,
  },
  {
    id: "output",
    label: "Sealed output",
    caption:
      "Record the verdict with the source digest and delete the ephemeral guest.",
  },
];

export function ContainmentBand() {
  return (
    <section
      id="containment"
      className={s.bandMistSoft}
      aria-labelledby="containment-heading"
    >
      <div className={s.railLight}>
        <span className={s.pinLeftLight} aria-hidden="true" />
        <span className={s.pinRightLight} aria-hidden="true" />

        <div className={s.containmentInner}>
          <header className={s.containmentHeader}>
            <h2 id="containment-heading" className={s.containmentHeadline}>
              Verified from outside the chamber.
            </h2>
            <p className={s.containmentSub}>
              Untrusted code never writes its own verdict—confirmation happens
              strictly across the isolation boundary.
            </p>
          </header>

          <figure className={s.containmentStage}>
            <div className={s.containmentArtWrap}>
              <img
                src="/art/containment-sequence.png"
                alt="Continuous isometric hardware sequence on a single matte carbon baseplate: a brushed-metal intake slot feeding an airlock bulkhead, a bolted frosted-glass execution chamber enclosing an isolated circuit core, a stationary external optical verifier with an emerald prism lens observing passively outside the glass wall, and a sealed tamper-evident proof capsule behind a solid divider"
                className={s.containmentArtImg}
                referrerPolicy="no-referrer"
              />
            </div>

            <figcaption className={s.containmentLegend}>
              <ol className={s.containmentStageList}>
                {CONTAINMENT_STAGES.map((stage) => (
                  <li
                    key={stage.id}
                    className={`${s.containmentStageItem} ${
                      stage.highlight ? s.containmentStageHighlight : ""
                    }`}
                  >
                    <div className={s.stageTitleRow}>
                      <span
                        className={
                          stage.highlight
                            ? s.stageMarkEmerald
                            : s.stageMarkNeutral
                        }
                        aria-hidden="true"
                      />
                      <span className={s.stageLabelText}>{stage.label}</span>
                    </div>
                    <p className={s.stageCaptionText}>{stage.caption}</p>
                  </li>
                ))}
              </ol>
            </figcaption>
          </figure>
        </div>

        <span className={s.pinBottomLeftLight} aria-hidden="true" />
        <span className={s.pinBottomRightLight} aria-hidden="true" />
      </div>
    </section>
  );
}
