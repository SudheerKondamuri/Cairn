# Cairn Design System

## 1. Visual Identity & Aesthetic Principles

Cairn uses an architectural, restrained developer-tool visual language grounded in the approved public landing page (`/`):

- **Brand mark:** Cairn stacked stone mark + geometric lowercase `cairn` wordmark.
- **Visual tone:** Cool-neutral stone surfaces, deep graphite/chamber panels, crisp 1px borders, emerald verification accents, and high-contrast ink.
- **Artwork:** Existing isometric containment-chamber illustrations reused across public landing and auth screens.
- **Information hierarchy:** One obvious primary action per workspace state (**Audit a repository** in an empty workspace, with **Verify a finding** separately accessible); honest provenance and coverage banners on every result view; zero decorative badges, fictional KPIs, or unbacked status telemetry.

---

## 2. Color Tokens

### Public & Workspace Light Palette (`frontend/src/app/workspace.css`, `frontend/src/app/sign-in/sign-in.module.css`)
| Role | Token | Value |
| --- | --- | --- |
| Primary ink | `--app-text` | `#101918` |
| Secondary / muted ink | `--app-muted` | `#465652` |
| Surface (card / sheet) | `--app-surface` | `#ffffff` / `#f8faf9` |
| Soft canvas / subtle fill | `--app-soft` | `#e9efee` |
| Hover fill | `--app-hover` | `#dde6e4` |
| Structural hairline | `--app-line` / `--rule` | `#cfd7d5` / `#bec9c6` |
| Emerald primary / verified | `--accent` / primary emerald | `#166e60` |
| Deep chamber callout | Chamber panel background | `#102724` |

### Dark & Containment Palette (`frontend/src/app/containment-theme.css`, `frontend/src/app/workspace.css` dark theme)
| Role | Token | Value |
| --- | --- | --- |
| Base canvas | `--bg-primary` / `--color-cairn-base` | `#0a0e0f` |
| Dark workspace surface | `--app-surface` (dark) / `--bg-surface` | `#151f1d` / `#12171a` |
| Raised surface | `--app-soft` (dark) / `--bg-surface-raised` | `#1d2b28` / `#1a2124` |
| Primary ink (dark) | `--app-text` (dark) / `--text-primary` | `#e7efed` / `#f2f4f3` |
| Secondary ink (dark) | `--app-muted` (dark) / `--text-secondary` | `#9fb2ad` / `#8a9290` |
| Subtle border (dark) | `--app-line` (dark) / `--border-subtle` | `#293835` / `#22292c` |
| Verified emerald highlight | `--accent-verified` | `#38f2b8` |
| Alert / contradiction accent | `--accent-alert` | `#ff5a3c` |

Light, dark, and system theme switching is supported across public example, guide, and workspace shells.

---

## 3. Typography & Layout Grid

- **Display / Headings:** `Schibsted Grotesk` with tight tracking on display headers and clear single-`<h1>` hierarchy per page.
- **Body / UI Controls:** `Manrope` for readable prose, form labels, and data rows.
- **Technical / Code / Hashes:** Monospace font stack for commit SHAs, file paths, rule IDs (`CFG-ENV-FILE`, `SRC-FLASK-COOKIE`, `CFG-TLS-VERIFY`, etc.), digests, TOTP manual keys, and recovery codes.
- **Responsive Viewport Targets:** Verified at Desktop (`1440x900`) and Mobile (`390x844`) with `0px` horizontal overflow across all public and authentication routes, plus collapsible mobile navigation drawer (`aria-expanded`) on `/`.

---

## 4. Shared Shells & Component Patterns

- **Public Shell (`SiteHeader` / `PublicHeader`):** Consistent navigation (`Examples`, `Using Cairn`, `Workspace`, theme toggle, `Sign in`), skip link to `#main-content`, and responsive mobile menu drawer on `/`.
- **Auth Shell (`frontend/src/components/auth-shell.tsx`):** Unified layout shared by `/sign-in`, `/forgot-password`, `/reset-password`, and `/verify-email`, preserving the architectural Cairn framing, skip-to-form link, honest unconfigured-provider notices, and accessible inline errors (`role="alert"`).
- **Workspace Shell (`frontend/src/components/workspace-shell.tsx`):** Persistent navigation for `Overview`, `Projects`, `Audit a repository`, `Verify a finding`, and `Account & Settings`.
- **Honest Coverage & Provenance Banners:**
  - Static audit results distinguish **No findings in assessed checks**, **Partial coverage**, **Failed checks**, and **No supported checks applied**.
  - Revision comparisons separate **New**, **Still observed**, **No longer observed**, and **Cannot compare**.
  - Claim reviews explicitly badge **Static analysis observation**, **Provider-fetched evidence · GitHub API**, **User-supplied evidence · Not provider-authenticated**, and **Historical recorded evidence**.
- **Account Security Panel (`frontend/src/components/account-security-panel.tsx`):** Integrated into `/workspace/settings` for email verification status/resend, password change, optional TOTP 2FA enrollment/disable, and one-time recovery code regeneration.

---

## 5. Accessibility & Motion Standards (WCAG 2.2 AA Target)

Verified via automated headless Chromium (`playwright-cli`) checks across 9 public & auth routes at `1440x900` and `390x844`:

- `<html lang="en">` and unique descriptive `<title>` on every page.
- Single visible `<h1>`, semantic landmarks (`<header>`, `<nav>`, `<main>`), and working skip link on every page.
- Zero images missing `alt` attributes; zero visible form inputs missing `<label>` / `aria-label`; zero interactive buttons/links without accessible names.
- Logical keyboard `Tab` progression and visible `:focus-visible` outlines.
- `prefers-reduced-motion: reduce` media queries honored in both global and workspace stylesheets.
