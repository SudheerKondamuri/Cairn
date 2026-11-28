import s from "./hero.module.css";

type TrustMark = {
  id: string;
  label: string;
  glyph: React.ReactNode;
};

const TRUST_MARKS: TrustMark[] = [
  {
    id: "firecracker",
    label: "Firecracker",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <path
          d="M10 2.5L16.5 6.25V13.75L10 17.5L3.5 13.75V6.25L10 2.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path
          d="M10 6.5L13 8.25V11.75L10 13.5L7 11.75V8.25L10 6.5Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
  {
    id: "celesto",
    label: "Celesto",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <rect
          x="3"
          y="3"
          width="14"
          height="14"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M7 10H13M10 7V13" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: "cwe",
    label: "CWE-78",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <path
          d="M4.5 6.5L8 10L4.5 13.5M10.5 13.5H15.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="square"
        />
      </svg>
    ),
  },
  {
    id: "python-ast",
    label: "Python AST",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <circle cx="6" cy="5.5" r="2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="14" cy="14.5" r="2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="6" cy="14.5" r="2" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M6 7.5V12.5M6 10H11.5C13 10 14 11 14 12.5"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
    ),
  },
  {
    id: "express-ts",
    label: "Express · TS",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <path
          d="M7 5L3 10L7 15M13 5L17 10L13 15"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>
    ),
  },
  {
    id: "osv",
    label: "OSV.dev",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M7.5 10.2L9.3 12L12.8 8.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>
    ),
  },
  {
    id: "sha256",
    label: "SHA-256",
    glyph: (
      <svg viewBox="0 0 20 20" fill="none" className={s.trustGlyph} aria-hidden="true">
        <path
          d="M7.5 3.5L6 16.5M14 3.5L12.5 16.5M3.5 7.5H16.5M3.5 12.5H16.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      </svg>
    ),
  },
];

export function TrustStrip() {
  return (
    <section
      className={s.trustStrip}
      aria-label="Isolation and verification standards"
    >
      <div className={s.trustInner}>
        <ul className={s.trustList}>
          {TRUST_MARKS.map((mark) => (
            <li key={mark.id} className={s.trustItem}>
              {mark.glyph}
              <span className={s.trustWord}>{mark.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
