"use client";

import { motion, useAnimate, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Pause, Play } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import s from "./landing.module.css";

const noSubscription = () => () => {};
const onClient = () => true;
const onServer = () => false;

function useMotionEnabled() {
  const reduced = useReducedMotion();
  const hydrated = useSyncExternalStore(noSubscription, onClient, onServer);
  return hydrated && !reduced;
}

function subscribeToScroll(callback: () => void) {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}
const scrolled = () => window.scrollY > 8;

export function Masthead({ children }: { children: ReactNode }) {
  const solid = useSyncExternalStore(subscribeToScroll, scrolled, onServer);
  return (
    <header className={s.mast} data-solid={solid}>
      {children}
    </header>
  );
}

export function WorkflowLink({
  href,
  label,
  description,
}: {
  href: string;
  label: string;
  description?: string;
}) {
  const enabled = useMotionEnabled();
  return (
    <motion.a
      href={href}
      className={description ? s.workflow : s.action}
      initial="rest"
      animate="rest"
      whileHover="active"
      whileFocus="active"
    >
      <span className={s.actionCopy}>
        <span>{label}</span>
        {description && <small>{description}</small>}
      </span>
      <motion.span
        aria-hidden="true"
        className={s.arrow}
        variants={{ rest: { x: 0 }, active: { x: enabled ? 4 : 0 } }}
        transition={{ duration: enabled ? 0.15 : 0, ease: "easeOut" }}
      >
        <ArrowRight strokeWidth={1.5} />
      </motion.span>
    </motion.a>
  );
}

export function Reveal({
  children,
  delay = 0,
}: {
  children: ReactNode;
  delay?: number;
}) {
  const enabled = useMotionEnabled();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const inView = useInView(scope, { once: true, amount: 0.15 });
  const played = useRef(false);
  useEffect(() => {
    if (!inView || !enabled || !scope.current || played.current) return;
    played.current = true;
    const animation = animate(
      scope.current,
      { opacity: [0.35, 1], y: [9, 0] },
      { duration: 0.34, delay, ease: "easeOut" },
    );
    return () => {
      animation.complete();
    };
  }, [animate, delay, enabled, inView, scope]);
  return (
    <div className={s.reveal} ref={scope}>
      {children}
    </div>
  );
}

export function Boundary() {
  const enabled = useMotionEnabled();
  const [paused, setPaused] = useState(false);
  const [scope, animate] = useAnimate<SVGSVGElement>();
  const drew = useRef(false);
  useEffect(() => {
    if (!enabled || !scope.current || drew.current) return;
    drew.current = true;
    const animation = animate(
      "[data-seal]",
      { strokeDashoffset: [1, 0] },
      { duration: 0.78, ease: "easeOut" },
    );
    return () => {
      animation.complete();
    };
  }, [enabled, animate, scope]);
  return (
    <figure
      className={s.boundary}
      aria-label="Celesto Firecracker runtime isolation boundary"
    >
      <svg
        ref={scope}
        className={s.boundarySvg}
        viewBox="0 0 480 352"
        role="img"
        aria-labelledby="boundary-title boundary-description"
      >
        <title id="boundary-title">Celesto Firecracker microVM</title>
        <desc id="boundary-description">
          Runtime isolation policy with outbound network access off and an
          independent recheck. The diagram illustrates the policy.
        </desc>
        <defs>
          <clipPath id="guest-space">
            <rect x="14" y="30" width="452" height="290" rx="16" />
          </clipPath>
        </defs>
        <g clipPath="url(#guest-space)">
          <motion.line
            className={s.scan}
            x1="14"
            x2="466"
            y1="30"
            y2="30"
            initial={false}
            animate={{ y: enabled && !paused ? [0, 290] : 145 }}
            transition={
              enabled && !paused
                ? { duration: 3.8, repeat: Infinity, ease: "linear" }
                : { duration: 0 }
            }
          />
        </g>
        <rect
          data-seal=""
          className={s.seal}
          x="14"
          y="30"
          width="452"
          height="290"
          rx="16"
          pathLength="1"
          strokeDasharray="1"
          strokeDashoffset="0"
        />
        <g className={s.boundaryTick} aria-hidden="true">
          <path d="M40 24v12 M440 314v12" />
          <rect x="48" y="17" width="117" height="25" />
          <text x="56" y="34">
            EGRESS: OFF
          </text>
          <rect x="244" y="308" width="188" height="25" />
          <text x="423" y="324" textAnchor="end">
            RECHECK: INDEPENDENT
          </text>
        </g>
        <g className={s.guestType} textAnchor="middle">
          <text className={s.guestLabel} x="240" y="148">
            CELESTO FIRECRACKER
          </text>
          <text className={s.guestName} x="240" y="206">
            microVM
          </text>
        </g>
      </svg>
      {enabled && (
        <button
          className={s.pause}
          type="button"
          aria-label={
            paused ? "Resume boundary animation" : "Pause boundary animation"
          }
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? (
            <Play size={14} aria-hidden="true" />
          ) : (
            <Pause size={14} aria-hidden="true" />
          )}
        </button>
      )}
    </figure>
  );
}
