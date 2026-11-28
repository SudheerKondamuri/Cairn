"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { WORKFLOW_SPECS, type WorkflowId } from "@/lib/landing-data";
import s from "./landing.module.css";

export function HeroSpecimen() {
  const [mode, setMode] = useState<WorkflowId>("verify");
  const [activeStep, setActiveStep] = useState<number>(3);
  const [replaying, setReplaying] = useState(false);

  const spec = WORKFLOW_SPECS[mode];

  useEffect(() => {
    if (!replaying) return;
    if (activeStep >= spec.steps.length - 1) {
      const doneTimer = setTimeout(() => setReplaying(false), 300);
      return () => clearTimeout(doneTimer);
    }
    const timer = setTimeout(() => {
      setActiveStep((prev) => prev + 1);
    }, 520);
    return () => clearTimeout(timer);
  }, [replaying, activeStep, spec.steps.length]);

  function handleSelectMode(nextMode: WorkflowId) {
    setMode(nextMode);
    setReplaying(false);
    setActiveStep(WORKFLOW_SPECS[nextMode].steps.length - 1);
  }

  function handleReplay() {
    setActiveStep(0);
    setReplaying(true);
  }

  const verdictClass =
    spec.specimenVerdictTone === "verified"
      ? s.verdictTextAlert
      : spec.specimenVerdictTone === "findings"
        ? s.verdictTextWarn
        : s.verdictTextSafe;

  return (
    <div
      className={s.specimenFrame}
      role="region"
      aria-label="Live verification proof specimen"
    >
      <div className={s.specimenBar}>
        <div
          className={s.segmentedControl}
          role="group"
          aria-label="Inspect workflow trace"
        >
          <button
            type="button"
            className={s.segmentBtn}
            aria-pressed={mode === "verify"}
            onClick={() => handleSelectMode("verify")}
          >
            Verify a finding
          </button>
          <button
            type="button"
            className={s.segmentBtn}
            aria-pressed={mode === "audit"}
            onClick={() => handleSelectMode("audit")}
          >
            Audit a repository
          </button>
        </div>

        <button
          type="button"
          className={s.replayBtn}
          onClick={handleReplay}
          aria-label="Replay containment execution trace"
        >
          <RotateCcw size={13} aria-hidden="true" />
          {replaying ? "Replaying…" : "Replay trace"}
        </button>
      </div>

      <div className={s.specimenHeader}>
        <div className={s.specimenMetaRow}>
          <span>{spec.specimenMeta}</span>
          <span className={verdictClass}>{spec.specimenVerdict}</span>
        </div>
        <div className={s.specimenTitleRow}>
          <span className={s.specimenTitle}>{spec.specimenTitle}</span>
        </div>
      </div>

      <ol className={s.specimenSteps}>
        {spec.steps.map((step, index) => {
          const isCurrent = index === activeStep;
          const isDim = replaying && index > activeStep;
          return (
            <li
              key={`${mode}-${step.index}`}
              className={s.specimenStep}
              data-active={isCurrent}
              data-dim={isDim}
            >
              <span className={s.stepNum}>{step.index}</span>
              <div className={s.stepBody}>
                <div className={s.stepTitle}>{step.label}</div>
                <p className={s.stepDesc}>{step.detail}</p>
                <code className={s.stepArtifact}>{step.artifact}</code>
              </div>
            </li>
          );
        })}
      </ol>

      <div className={s.specimenFooter}>
        <span className={s.specimenDigest}>
          Revision digest <strong>{spec.specimenDigest}</strong> · Isolated run
        </span>
        <Link
          href={`/investigations/${spec.specimenSlug}`}
          className={s.specimenLink}
        >
          Open recorded report
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
