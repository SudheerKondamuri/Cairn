import s from "./sections.module.css";

type StatItem = {
  value: string;
  label: string;
};

const EVALUATION_STATS: StatItem[] = [
  {
    value: "0",
    label: "false positives across our 20-run evaluation matrix",
  },
  {
    value: "9.1s",
    label: "median Firecracker microVM boot-to-ready, egress off",
  },
  {
    value: "68.6s",
    label: "median wall-clock from submission to verified proof",
  },
];

export function StatsBand() {
  return (
    <section
      id="stats"
      className={s.bandLight}
      aria-label="Evaluation benchmarks"
    >
      <div className={s.railLight}>
        <span className={s.pinLeftLight} aria-hidden="true" />
        <span className={s.pinRightLight} aria-hidden="true" />

        <div className={s.statsInner}>
          <dl className={s.statsGrid}>
            {EVALUATION_STATS.map((stat) => (
              <div key={stat.label} className={s.statItem}>
                <dt className={s.statLabel}>{stat.label}</dt>
                <dd className={s.statValue}>{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <span className={s.pinBottomLeftLight} aria-hidden="true" />
        <span className={s.pinBottomRightLight} aria-hidden="true" />
      </div>
    </section>
  );
}
