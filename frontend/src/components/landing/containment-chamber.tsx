"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { WORKFLOW_SPECS, type WorkflowId } from "@/lib/landing-data";
import s from "./landing.module.css";

export function ContainmentChamber() {
  const [selected, setSelected] = useState<WorkflowId>("verify");
  const spec = WORKFLOW_SPECS[selected];
  const bothWorkflows = [WORKFLOW_SPECS.verify, WORKFLOW_SPECS.audit];

  return (
    <section
      id="architecture"
      className={s.chamber}
      aria-labelledby="chamber-heading"
    >
      <div className={s.shell}>
        <div className={s.chamberTop}>
          <div>
            <span className={s.chamberIndex}>02. Isolation architecture</span>
            <h2 id="chamber-heading" className={s.chamberTitle}>
              Untrusted code runs inside. Only proof crosses out.
            </h2>
          </div>
          <p className={s.chamberLead}>
            Every exploit attempt and repository sweep executes inside a
            hardware-isolated Celesto Firecracker microVM or unprivileged
            read-only scanner. Nothing untrusted ever touches the host or leaves
            the boundary.
          </p>
        </div>

        <div className={s.enclaveDiagram}>
          <div className={s.enclaveBar}>
            <span className={s.enclaveBarMeta}>
              Celesto Firecracker enclave · Boundary inspection
            </span>
            <div
              className={s.segmentedControl}
              role="tablist"
              aria-label="Enclave workflow mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selected === "verify"}
                className={s.segmentBtn}
                onClick={() => setSelected("verify")}
              >
                Verify a finding
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selected === "audit"}
                className={s.segmentBtn}
                onClick={() => setSelected("audit")}
              >
                Audit a repository
              </button>
            </div>
          </div>

          <div className={s.enclaveBody} role="tabpanel">
            <div className={s.enclaveVisualCol}>
              <div className={s.enclaveMediaWrap}>
                <img
                  src="/art/cairn-microvm-enclave.jpg"
                  alt="Isometric hardware cutaway of a sealed anodized dark-graphite Firecracker microVM containment chamber with an optical isolation barrier separating execution from verification"
                  className={s.enclaveImg}
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className={s.enclavePolicyStrip}>
                <div>
                  <span className={s.policyCellLabel}>Isolation runtime</span>
                  <span className={s.policyCellVal}>
                    {selected === "verify" ? "firecracker kvm" : "non-root uid 10001"}
                  </span>
                </div>
                <div>
                  <span className={s.policyCellLabel}>Network policy</span>
                  <span className={s.policyCellVal}>
                    {selected === "verify" ? "egress: off · 127.0.0.1" : "network_mode: none"}
                  </span>
                </div>
                <div>
                  <span className={s.policyCellLabel}>Verification trust</span>
                  <span className={s.policyCellVal}>
                    {selected === "verify" ? "independent oracle" : "/scan/input:ro"}
                  </span>
                </div>
              </div>
            </div>

            <div className={s.enclavePipelineCol}>
              <div className={s.pipelineStages}>
                <div className={s.pipelineCard}>
                  <div className={s.pipelineCardHeader}>
                    <span className={s.pipelineCardTitle}>
                      Stage 01. Host intake &amp; digest
                    </span>
                    <span className={s.pipelineCardTag}>Host boundary</span>
                  </div>
                  <ul className={s.pipelineList}>
                    {spec.inputs.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className={s.pipelineCard}>
                  <div className={s.pipelineCardHeader}>
                    <span className={s.pipelineCardTitle}>
                      Stage 02. Contained execution
                    </span>
                    <span className={s.pipelineCardTag}>Sealed enclave</span>
                  </div>
                  <ul className={s.pipelineList}>
                    {spec.enclavePolicy.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className={s.pipelineCard}>
                  <div className={s.pipelineCardHeader}>
                    <span className={s.pipelineCardTitle}>
                      Stage 03. Verifiable proof bundle
                    </span>
                    <span className={s.pipelineCardTag}>Signed output</span>
                  </div>
                  <ul className={s.pipelineList}>
                    {spec.outputs.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div id="workflows" className={s.workflowsWrap}>
          <div className={s.workflowsHead}>
            <h3 className={s.workflowsHeading}>Two workflows. One evidence standard.</h3>
            <p className={s.workflowsSub}>
              Start from an incoming vulnerability report or sweep an entire revision.
            </p>
          </div>

          <div className={s.workflowGrid}>
            {bothWorkflows.map((flow) => (
              <article key={flow.id} className={s.workflowCard}>
                <div>
                  <span className={s.workflowNum}>
                    {flow.index}. {flow.shortLabel}
                  </span>
                  <h4 className={s.workflowTitle}>{flow.title}</h4>
                  <p className={s.workflowSummary}>{flow.summary}</p>
                </div>

                <dl className={s.workflowMetaBlock}>
                  <div className={s.workflowMetaRow}>
                    <dt>Input</dt>
                    <dd>{flow.inputs[0]}</dd>
                  </div>
                  <div className={s.workflowMetaRow}>
                    <dt>Boundary</dt>
                    <dd>{flow.enclavePolicy[0]}</dd>
                  </div>
                  <div className={s.workflowMetaRow}>
                    <dt>Output</dt>
                    <dd>{flow.outputs[0]}</dd>
                  </div>
                </dl>

                <Link href={flow.href} className={s.workflowAction}>
                  <span>{flow.ctaLabel}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
