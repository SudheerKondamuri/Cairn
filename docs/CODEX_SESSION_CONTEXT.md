# Cairn — Context imported from the Codex session

**Source:** `~/.codex/sessions/2026/11/21/rollout-2026-11-21T19-27-55-01a1fe66-3a9b-72e1-bfb6-ff635b7465b7.jsonl`
**Covers:** 21 Nov 2026 → 2 Dec 2026 (16:46 UTC). Codex compacted this session four times. This summary uses the full user and assistant messages, the recorded decision answers and the final tool calls.
**Session ended abnormally:** Codex hit its usage limit partway through the last task, so that work is unfinished (see §6).

---

## 1. What Cairn is

Cairn is an evidence-first application security tool. It has two **separate** workflows:

1. **Verify a finding:** check a supplied security report or claim against a specific source revision and return a cited verdict.
2. **Audit a repository:** run supported static and defensive checks on an uploaded snapshot or a pinned GitHub revision. The report says what was checked, what was skipped and what is unresolved.

The core questions every result must answer:
- **What evidence do we have?**
- **Which revision does it apply to?**
- **What happened after the fix?** (retest or compare revisions)

Verdict vocabulary: *Supported* / *Not reproduced under tested conditions* / *Inconclusive* / *Insufficient evidence*. These outcomes must stay visibly distinct: a completed audit with zero findings, an inconclusive or partial check, and a job that never ran or failed. Never claim "how secure the app really is". Report what was assessed, what was found and what remains unknown.

## 2. Owner decisions (authoritative, latest wins)

| Date | Decision |
|---|---|
| 22 Nov | Goal: a **production-grade**, well-documented app that shows off engineering skill. Focus on report verification and app security auditing before any other feature. Stay in the **app security and cybersecurity** domain. Don't pivot to "AI security". |
| 22 Nov | Audit should handle **all kinds of applications dynamically**: detect the stack and run the available checks. Unknown stacks still get a report with explicit gaps. |
| 22 Nov | Audit depth: **Source and evidence.** Review source and config, and accept existing test and scanner artifacts as optional evidence. |
| 22 Nov | Untrusted or harmful code must **not run on local systems**. Execution happens in a **microVM** (Celesto Firecracker). |
| 26 Nov | Keep **Celesto Cloud**. Don't switch to self-hosted Celesto. |
| 26 Nov | Deploy **local first**. Public domain and staging host aren't decided yet. Public deployment and paid infra need owner approval. |
| 26 Nov | Wanted: report conversations ("ask about this report", saved per report and commit, cited answers), an optional custom or self-hosted LLM endpoint for code privacy, and no heavy vendor lock-in. |
| 26 Nov → 28 Nov | Auth was first OAuth-only (GitHub for repo selection, plus Google). **Revised on 28 Nov:** GitHub, Google **and email/password**. |
| 28 Nov | Approved release scope (in `docs/PRODUCT_REDESIGN_CHECKPOINT.md`): uploaded snapshots and pinned GitHub revisions, publishing supported checks before submission, and **Retest this finding**. |
| 28 Nov | Landing page: keep **Gemini's design** (chamber artwork, light/dark section rhythm, both workflows equal weight). The hero must not claim repo audits run in Firecracker. Repo audits use a **read-only, network-disabled scanner**. Firecracker is for runtime checks. Redesigned footer: large mint Cairn wordmark on deep green. |
| 29 Nov | Routes standardized: `/sign-in`, `/workspace`, `/examples`. Old links redirect, and a compatibility rewrite covers browser API calls. |
| **2 Dec** | **"Verify a finding" is the PRIMARY action, "Audit a repository" is secondary**, and recorded examples should be easy to reach. (This **reverses** the 28 Nov "Audit code primary" note.) First-session goal: **a cited verdict tied to a specific revision**. |
| **2 Dec** | Workspace visual direction **approved**. Keep the illustrated hero for the **empty** workspace. In the **populated** workspace: make Verify a compact primary action, move recent reviews and projects higher, and demote "Open by ID" and environment details to quieter utilities. |

## 3. Owner design preferences (learned the hard way)

- Wants Awwwards-level, **meaningful, product-led** design. References: **outtake.ai** (closest) and **safetykit.com**.
- **Rejected:** designs built around the name "Cairn" (geology/stones), generated images (the "printer" concept), abstract or obvious metaphors, source filenames like `app/config.py` on the landing page, and landing pages centered on a demo or sample audit.
- Over-compressing layouts was rejected ("squeezed together"). Fix sparse layouts without making them cramped.
- Wants honest pushback rather than agreement, and doesn't want large specs condensed (the 1,400-line brief was cut to 90 lines and had to be restored).
- Skills used in Codex for design work: Impeccable, design-taste-frontend, frontend-design, browser-qa, production-audit and intent-driven-development.

## 4. Work completed in the Codex session

- **26 Nov:** Fixed access control: the workspace defaulted to a local operator, and the frontend sign-in check always returned true. Fixed a verdict bug where "Input Sanitization Verified Safe" was shown for a negative result and HTTP 200 was shown with no recorded response. Positive claims without proof are now marked inconclusive. Report Q&A persists across reloads. Postgres backup and restore were verified, and account isolation was tested.
- **26 Nov:** Wrote `ANTIGRAVITY_BUILD_BRIEF.md` (8 phases, a skill per phase, 18 acceptance checks). On 29 Nov it was revised to authorize **Phase 0 only**, with the full 1,469-line spec restored. It now lives at `docs/ANTIGRAVITY_BUILD_BRIEF.md`.
- **27 Nov review of the Antigravity build** found three key issues:
  1. A verdict could certify the wrong claim. An MIT-license claim came back "Supported" with a citation to a cookie setting.
  2. Comparison could imply a false fix history. A missing file read as "No longer observed".
  3. An inconclusive or partial check could look clean in the overview.
- **28 Nov:** Landing page redesigned (Gemini base, then density fixes), plus a sign-in page in the same style and the footer redesign.
- **29 Nov:** Route and naming cleanup. Fixed the API image and CI requirements paths. Fixed a security issue where a self-entered email could satisfy the admin or invite allowlist (now only verified OAuth identities can). Skipped checks moved under "Coverage & gaps". Contrast fixes. Lint, TypeScript, 17 browser checks and 4 Postgres-backed tests passed.
- **2 Dec:** New workspace shell and overview, with Verify as the focal point. Checkpoint captures are in `docs/design/workspace-checkpoint/` (empty and populated, light and dark, mobile, side by side with the landing page).

## 5. Known open items before production sign-off

- Live GitHub and Google OAuth, private repo selection, GitHub check import, custom model endpoints and Celesto Cloud execution are unverified because no credentials were configured.
- Email/password accounts lack address confirmation and password recovery.
- Account export and deletion, session expiry, worker-failure recovery and screen-reader accessibility need release-level verification.
- Hosted deployment hasn't been done (local first).
- Release guide: `docs/WORKSPACE_RELEASE.md`.

## 6. Where Codex stopped (2 Dec, 16:46 UTC), the task in progress

**Task:** Apply the approved workspace design to the **verification intake** and **cited-result** screens, and update the populated overview per the 2 Dec feedback. The result screen should group the **verdict, reviewed revision and supporting citation** together. Capture the overview, intake and result at full size, plus the result on mobile.

**State at cut-off:**
- A local review of the `fixtures/audit_express_vulnerable` Express cookie fixture returned **Supported**, citing `src/admin.ts:11`. The citation is placed directly below the archive digest and verdict.
- Captures were saved to `docs/design/verification-checkpoint/` (`overview.png`, `intake.png`, `result.png`, `mobile-result.png`, `README.md`).
- The last edit added a mobile fix for overlapping breadcrumbs (`@media (max-width:560px)` in `workbench.css`, hiding the non-final crumbs). The final re-capture and summary to the owner **did not complete**.
- Uncommitted changes: `workbench.css`, `workspace/layout.tsx`, `workspace/verifications/new/page.tsx`, `claim-review-intake.tsx`, `claim-review-view.tsx`, `workspace-dashboard.tsx`, `workspace-shell.tsx` and `Dockerfile.worker`.

**Next steps (from the 2 Dec brief):**
1. Re-verify the mobile result after the breadcrumb fix, then present the verification checkpoint to the owner.
2. Once approved, carry the design through **audit intake and progress, projects, history and settings**, giving each screen a layout suited to its task.
3. Preserve the landing page and the existing API, auth and data behavior. Use real data, with loading, empty, error and unavailable states. Label any fixtures.
4. Run lint, typecheck, build and the relevant tests. Use the full local stack to check sign-in, an evidence review, the cited result and reopening saved work. Report what passed and what still needs real providers.

---

## 7. Continued in Claude Code (2 Dec, evening)

The verification checkpoint was finished and re-captured (`docs/design/verification-checkpoint/`). Fixes on top of Codex's work:
- Mobile breadcrumb overlap: the CSS fix is now live (the preview had been serving a build from before it).
- "Review details" summary rendered raw backticks. It now uses `CodeProse`.
- Verdict panel: added a tone band and marker based on **how decisive the evidence is** (mint for supported or contradicted, amber for insufficient evidence). It deliberately carries no good/bad meaning, because a claim may describe a vulnerability or a fix.
- The report Q&A textarea and select were unstyled in the signed-in shell (styles were scoped to the legacy `.workspace`). Added workbench-scoped styles, plus a "Loading saved questions…" state.
- Exports panel: "Delete report" moved last and styled as destructive.
- Checkbox labels in intake forms no longer put the box on its own line (fixed in `workspace.css`, which also affects audit intake).

Checks: eslint, `tsc --noEmit`, `next build`, 28/28 frontend unit tests (`npx tsx --test tests/*.test.ts`), and the full local-stack journey (sign in → intake → saved Supported result citing `src/admin.ts:11` → mobile → reopen from overview).

**Open question for the owner:** the overview table colors *Supported* green and *Contradicted* red, which implies polarity the claim may not have. Should it be made polarity-neutral too?
**Next:** owner approval of this checkpoint, then audit intake and progress, projects, history and settings.
