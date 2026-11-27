# Cairn after the hackathon

**Assessment date:** 21 November 2026  
**Repository reviewed:** `0d69f1b`  
**Decision:** Continue as a portfolio project and run a time-boxed product discovery pilot. Defer a public multi-tenant launch and major feature investment.

## Verdict

Cairn is a strong systems-engineering demo with an unproven product thesis. It turns a security claim about supplied source into an auditable result tied to a specific test environment. The clearest customer value is helping an AppSec analyst hand engineering a finding they can act on, then recording what happened when the team retested the fix. The code, UI, worker, run ledger, and retained artifacts make this substantially more credible than a concept deck.

The largest commercial risk is that the current supported case is too narrow to recur often enough in one team. The largest engineering risk is getting a real customer application into a representative, repeatable environment without a lot of manual work. The largest evidence gap is whether the model saves analyst time or improves outcomes compared with a predictable workflow and human review.

| Dimension | Judgment | Rationale |
|---|---:|---|
| Hackathon execution | **8/10** | A coherent application with recorded cloud runs, an operator interface, a results ledger, and a patched comparison. The benchmark summary overstates the raw result. |
| Problem importance | **8/10** | AppSec teams need trustworthy evidence and retests. MITRE ranked OS command injection ninth in its 2025 Top 25. Severity and frequency in a specific buyer's queue are different questions. [MITRE CWE Top 25](https://cwe.mitre.org/top25/archive/2025/2025_cwe_top25.html) |
| Innovation | **5/10** | The combination of source provenance, isolation, controller rechecking, and explicit uncertainty is thoughtful. Automated validation and retesting already exist commercially. |
| Use case as shipped | **5/10** | Clear value for a team with recurring, authorized cases and runnable test artifacts. Intake and environment setup can erase the savings for everyone else. |
| Technical feasibility | **7/10 for a scoped pilot** | A suitable test artifact and bounded environment are realistic prerequisites. The repository provides limited evidence about representative production applications. |
| Production readiness | **3/10** | The evidence lacks paid-tier load, crash recovery guarantees, current hosted verification, and independent assurance for confidential customer workloads. |
| Commercial validation | **2/10** | The reviewed evidence includes no measured customer adoption, analyst time savings, willingness to pay, or recurrent case volume. This score reflects the available evidence. |

Scores are editorial judgments on a ten-point scale. Five is plausible with major unresolved risks, seven is credible in a defined scope, and nine requires repeated evidence under the intended real-world conditions.

## What the evidence actually shows

The raw files under [reports/live](../reports/live/) contain 20 runs across **two fixture families**, each with vulnerable and patched variants and five report styles. Those are 20 attempts on closely related inputs.

| Ground truth | Verified | Not reproduced | No verdict |
|---|---:|---:|---:|
| Vulnerable | 8 | 1 | 1 |
| Patched | 0 | 9 | 1 |

- **Completion was 18/20 (90%).** The two no-verdict rows record cloud creation failures. Across all ten vulnerable inputs, eight were verified. Among the nine vulnerable inputs that completed, eight were verified. The completed miss is [a-v-stale](../reports/live/a-v-stale.json). There were no false verifications among nine completed patched runs. That sample is too small and related to establish a real-world false-positive rate.
- **All 18 completed fixture runs record `finding.controller_fallback: true`.** The fixture matrix cannot establish the model's incremental value. The submission documents separate dynamic examples through the model loop, and retained artifacts show positive and patched outcomes. These are selected demonstrations, with no comparative baseline. [Submission](../SUBMISSION.md) · [Dynamic reports](../reports/investigations/)
- **The headline confusion matrix is inconsistent with the retained files.** The README and postmortem report TP=9, FP=0, FN=1, TN=10. The completed rows yield **TP=8, FP=0, FN=1, TN=9**, plus the two cloud failures. The current evaluation script also classifies by whether a verification occurred, which can fold setup failures into the wrong categories. Published summaries should derive from individual runs and track setup failures separately. [README](../README.md) · [Postmortem](../reports/postmortem.md) · [Evaluation aggregation](../scripts/run_evals.py#L55)
- The retained timing summary reports a median of **68.6 seconds** and p90 of **82.2 seconds**. The recorded **$0.005299** is a sandbox runtime estimate for the matrix. It excludes model costs, retries outside the recorded runs, storage, billing overhead, and analyst effort. The separate concurrency experiment completed **one of five** jobs under the provider's free-trial cap. That establishes a quota constraint and leaves paid-tier throughput unknown. [Reliability](../reports/reliability.json) · [Concurrency](../reports/concurrency.json)

The report validator passed against the retained artifacts despite the summary mismatch. I ran a targeted local backend suite for API, history, startup, and web-account behavior. **19 passed and 4 PostgreSQL-dependent tests skipped.** Frontend TypeScript checking passed. ESLint reported one error in the theme control and ten warnings. I used static review and retained evidence for the live workflow. Current deployment health, fresh cloud outcomes, and results on customer repositories remain unverified.

## Market and differentiation

| Alternative | What it already does | Implication for Cairn |
|---|---|---|
| HackerOne Hai Triage | Agentic validation, analyst triage, evidence for supported reports, and retests | Direct overlap. A credible wedge needs a different workflow or buyer, such as internal teams that validate findings on their own build artifacts. [Hai Triage](https://docs.hackerone.com/en/articles/8837878-how-hai-triage-works) · [Retests](https://docs.hackerone.com/en/articles/8520079-request-a-retest) |
| GitHub Code Security | Code scanning, remediation workflows, and AI-assisted fixes | The scanner and engineering workflow already exist. Cairn's evidence would have to fit the team's current ticket or alert workflow to earn recurring use. [GitHub Code Security](https://github.com/security/advanced-security/code-security) |
| Manual AppSec triage and existing regression tests | Analysts inspect context, engineering owns the test environment, and existing tooling fits team conventions | The comparison that matters is analyst effort per correctly resolved case, including setup, inconclusive outcomes, and review. |

Cairn's defensible angle, if it earns one, is **revision-linked evidence that an internal AppSec team can review and carry into remediation**. MicroVMs and model access are purchasable components. A track record of trusted results on representative workloads, a low-effort intake path, and integration into repeat customer workflows would be more durable. A model improvement would help Cairn and its competitors.

**First user:** An AppSec engineer at a software company that owns the source, can supply a sanitized runnable build, and repeatedly handles incoming findings or remediation retests. **Likely buyer:** The AppSec lead who owns remediation turnaround and analyst capacity. **Poor initial fits:** Teams that receive a supported case only a few times a year, have no runnable artifact, or cannot send code or report excerpts to a third party. A portfolio or teaching deployment remains valuable even if the commercial hypothesis fails.

## Feasibility and readiness

1. **Environment fidelity dominates.** The fixtures and retained dynamic demos prove that selected inputs can run. Enterprise repositories may need internal packages, service dependencies, credentials, or environment state. Test the workflow with approved, prebuilt artifacts and sanitized configuration. Track setup coverage and setup time independently of the final result.
2. **Confidential source handling is part of the product.** The agent exposes a bounded source inspection tool and sends conversation messages to its configured model endpoint. A guest egress policy does not govern that control-plane data flow. Before taking customer source, document what leaves the system, provider retention, access and deletion policies, and what happens to exported evidence. [Agent integration](../core/agent.py#L87)
3. **Worker crash recovery needs proof.** The web queue atomically claims jobs and marks them running. Its expiry and purge logic handles queued and terminal jobs, with no stale-running reclaim shown in that path. An abrupt worker exit could leave a running job and its associated resources pending reconciliation. Verify crash recovery, quota accounting, and cleanup under forced interruption before hosted pilots with private data. [Web job storage](../api/web_store.py#L176)
4. **Containment evidence has a defined scope.** Retained probes show specific network and lifecycle behaviors. A hosted service accepting untrusted archives needs independent review of tenant isolation, infrastructure configuration, resource limits, and deletion. A successful probe on one configuration cannot stand in for that review. [Containment evidence](../reports/containment.json) · [Lifecycle evidence](../reports/lifecycle.json)
5. **Economics depend on operator time.** Measure cost per analyst-accepted result as total model, compute, storage, and human support costs divided by accepted results. Include failed and inconclusive attempts in the costs. Price and delivery model should follow measured volume and a paid pilot conversation.

## 90-day plan and decision gates

The thresholds below are proposed discovery targets. They are neither measured results nor industry standards.

| When | Work | Continue if |
|---|---|---|
| Days 1–15 | Correct the benchmark summary and publish a small evidence table with completion, verdicts, and fallback use. Interview 8–12 AppSec practitioners. Review their actual triage and retest volumes, current tools, and setup time using sanitized examples. | At least two teams can name a recurring workflow, supply approved representative cases, and nominate an owner for a pilot. |
| Days 16–45 | Run a human-reviewed shadow pilot on about 30 historical, independently labeled cases from at least two teams, including negative and environment-inconclusive examples. Compare current practice with a workflow that removes the model contribution. Record setup coverage, analyst minutes, overrides, and end-to-end cost. | Aim for at least 80% setup coverage on the agreed inputs, at least 30% lower median active analyst time, and zero unsupported verified findings in the sample. Treat any false verification as a stop-and-investigate event. A small sample is a discovery gate. |
| Days 46–90 | If the pilot clears those gates, validate authorized single-tenant delivery, forced-crash cleanup, documented data handling, and one workflow integration selected by the pilot teams. Seek a paid continuation. | At least one team agrees to pay and a second commits to ongoing use. If recurrent volume or time savings fails to materialize, retain Cairn as a portfolio project and preserve the evidence/reporting work. |

Build decisions should follow the bottleneck observed in the pilot. If setup dominates, improve environment intake. If review dominates, improve evidence clarity and traceability. If the model shows little incremental value, keep the simplest workflow the analysts accept. The most credible next milestone is a team bringing a second batch of cases on its own because the first batch saved time.
