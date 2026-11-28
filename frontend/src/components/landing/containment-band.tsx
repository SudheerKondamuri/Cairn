import s from "./sections.module.css";

type ContainmentStage = {
  id: string;
  label: string;
  highlight?: boolean;
};

const CONTAINMENT_STAGES: ContainmentStage[] = [
  { id: "intake", label: "Intake" },
  { id: "chamber", label: "Sealed chamber" },
  { id: "external-check", label: "External check", highlight: true },
  { id: "output", label: "Sealed output" },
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
                    <span
                      className={
                        stage.highlight
                          ? s.stageMarkEmerald
                          : s.stageMarkNeutral
                      }
                      aria-hidden="true"
                    />
                    <span className={s.stageLabelText}>{stage.label}</span>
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
