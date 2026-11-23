# Cairn landing page design proposal

28 November 2026 · Awaiting owner review · Public home page

## Reading the reference

On Outtake’s desktop home page, the headline, one sentence naming its services, and the two entry links sit low on the left. The other half is an isometric scene of equipment inspecting digital objects. A warning symbol on an object in the hero reappears on a phishing graphic further down. That repetition gives the pictures a vocabulary. The headline remains understandable by itself. [Outtake home](https://www.outtake.ai/?ref=saaspo.com)

The composition changes with the content. A light, ruled surface introduces the problem. A dark, full-width section explains the platform by connecting sources to threat analysis and protection. The console and customer cases appear later, once the visitor knows why they matter. On a 390 × 844 viewport the illustration moves above the copy and the headline starts around 538 pixels from the top. Cairn has two immediate user tasks, which deserve that space on a phone. [Outtake home](https://www.outtake.ai/?ref=saaspo.com)

## One direction

Use the visual language of a **reviewer's margin**. The two things a developer can do in Cairn are the biggest things on the page. A single squared annotation bracket connects each action to the input it needs. Further down, that same mark ties an evidence question to its answer. In the finding view it can later connect a conclusion to its citation. Its meaning stays consistent at each scale.

### Opening composition and copy

Keep the current Cairn wordmark. Place “Check coverage”, “Guide” and “Open workspace” in the header. Give the category a short visible heading, **Application security review**. Below it sit two oversized, independently actionable lines.

| Action | Margin note | Destination |
| --- | --- | --- |
| **Audit your code →** | Start with a GitHub revision or a source archive. | /operator/audits/new |
| **Verify a finding →** | Start with a specific claim from a security report. | /operator/investigations/new |

Close the opening with one sentence. “See what the evidence supports, which revision it applies to, and where questions remain.” Both links preserve their intended destinations through sign-in. A returning user can open their workspace directly.

On a wide display the verbs occupy eight columns and the margin notes occupy four. Keep the actions vertically close so the two lines read as one typographic composition. The first line starts at the left edge. The second sits slightly inset. Align the notes to the baselines of their actions. Both arrows remain visible at rest. Each whole row is a native link. On hover or keyboard focus, the bracket picks up its action’s ink color and the arrow advances a few pixels. Focus also has a visible outline.

Warm paper for the opening, near-black ink, burnt red for the active annotation. Use Cairn’s existing Schibsted Grotesk for the large actions and Manrope for reading. Set action type around 80–100 px at 1440 px and 42–48 px on a 390 px phone. Protect the words and both arrows when type is enlarged. On phones, put each note immediately under its action, remove the inset and keep both choices visible at ordinary text size. The reading order makes sense with CSS, motion or JavaScript disabled.

### Scroll sequence

1. **What can Cairn check?** Change to charcoal across the full width. Set the heading to the left and a generously spaced list on the right. Each row pairs a supported check with what Cairn can examine and where its evidence stops. For example, a source check can read a literal session-cookie setting. The deployed cookie needs separate evidence. Derive the published coverage from the checks actually shipped. Clearly mark conditional capabilities.
2. **What comes back from a review?** Return to paper. Use three questions in the left column and plain answers in the annotation margin. “What was observed?” leads to the check and its evidence. “Which revision?” leads to the Git commit or archive digest. “What changed after the fix?” leads to the original finding, revised evidence and any remaining uncertainty. Publish that last workflow as a feature after the finding-specific retest is verified end to end.
3. **Before connecting your code.** Close with short answers on repository access, archive upload, and private records. Link to the existing guide, privacy information, and workspace. Check each answer against the deployed configuration before release.

## Acceptance for a design review

- Inspect at 1440 × 900 and 390 × 844. A repository owner can identify and start either job from the opening. Each entry is independently accessible from the keyboard and directly reachable without visiting the other.
- After one scroll, a reader can name a supported check and understand the boundary between source evidence and runtime behavior. The copy never implies an overall security certification.
- Check the 320 px layout, 200% text zoom, visible focus, and reduced motion. Keep focus and reading order consistent with the visual order. The product and both workflows remain legible with all decoration hidden.
- The next visual review pairs the coded landing at desktop and phone sizes with one signed-in finding view using the same annotation style. This is a proposal for approval before implementation.

## Product references

The first user, two distinct workflows and release boundary are recorded in the [product scope](../../docs/PRODUCT_REDESIGN_CHECKPOINT.md). Actual inputs and verification modes are defined by [audit intake](../../frontend/src/components/audit-intake.tsx) and [claim review intake](../../frontend/src/components/claim-review-intake.tsx).
