# Cairn build brief

## Current authorization

**Start with Phase 0 only.** Inspect the supplied Cairn checkout and run the existing application locally. The only deliverable in this phase is a verified baseline and a proposed release plan. Update the existing project documentation or add one assessment file if needed. Wait for explicit approval before changing application code, designs, schemas, or infrastructure.

Use the supplied checkout as the source of truth. Record the branch, commit, and whether local changes are present. Preserve those changes. If only the remote repository is available, report the commit you reviewed and identify which local work you could not inspect. The upstream repository is [SudheerKondamuri/Cairn](https://github.com/SudheerKondamuri/Cairn).

This brief gives implementation agents a shared product direction. Only explicitly approved milestones become build requirements.

## Product and first release

Cairn helps a developer reviewing a security finding answer three questions. What evidence do we have? Which revision does it apply to? What happened after the fix?

The proposed first release serves individual developers and maintainers in personal workspaces. It has two separate entry points.

| Entry point | User outcome |
| --- | --- |
| **Audit a repository** | Submit an authorized snapshot or pinned revision, run supported defensive static checks, and reopen a saved report with findings, source citations, and coverage gaps. |
| **Verify a finding** | Review a claim against existing evidence, see what the evidence supports, and inspect what changed after a fix when the two revisions are comparable. |

Keep Cairn’s existing evidence, revision history, and account ownership. Treat persistent personal projects as a proposed improvement if they make audit history or revision comparison clearer. Before changing the data model, propose how existing records remain discoverable, how existing identifiers and links are preserved, and how the migration can be validated and rolled back.

GitHub and Google OAuth and email/password are the intended sign-in methods. Inventory existing session, linking, export, and deletion flows before rebuilding them. Define address confirmation and password recovery requirements before promising a public password-based release. Preserve access for existing users through any change.

## Phase 0 baseline

1. Read repository instructions, current release documentation, and recent changes. Map the Next.js routes, Flask handlers, PostgreSQL schema and migrations, workers, and existing test entry points. Verify the actual stack and configuration from the checkout.
2. Start the app with documented local commands and isolated test data. Record the environment and any startup blockers. Check the public landing, sign-in, fresh account or empty workspace, audit intake, progress and failure states, saved findings, evidence, and revision review. Inspect representative desktop and mobile layouts. Respect credential and provider limitations and record the resulting gaps.
3. Trace both workflows from the browser through the API, persistence, and relevant worker or evidence lookup. Identify which visible actions persist real state and which depend on fixtures, hardcoded responses, or unavailable services.
4. Classify each relevant capability as **observed working**, **observed broken**, **present in code only**, **missing**, or **blocked by configuration**. Cite routes, code paths, test commands and outcomes, and screenshots where available. A passing mock, a local build, and a live integration check establish different things.
5. Identify the three issues that most undermine the first user journey. Recommend what to keep and what to change. Propose small milestones with numbered acceptance criteria, prerequisites, migration or rollback implications, and decisions that actually require owner input.

Finish Phase 0 by presenting the assessment and proposed first milestone. Leave the approval decision to the owner.

## Proposed first-release milestones

| Milestone | Narrow deliverable | Exit evidence |
| --- | --- | --- |
| 1. First session and core journey | Keep the existing public identity and improve the path from sign-in through an empty workspace to an audit result. Address blockers in the existing audit intake, progress, failures, and history. | A fresh account can reach a useful empty state, finish a supported audit, and reopen it after signing in again. |
| 2. Findings, claim verification, and retests | Improve the finding screen, claim review, and comparison of an original and later revision. Add personal projects only if the approved scope supports them. | A reviewer can identify the exact revision, inspect supporting and missing evidence, review a comparable fix, and understand an incomparable result. |
| 3. Account and data lifecycle | Close approved auth gaps and verify session expiry, account linking, export, deletion, permissions, and access to historical data. Move any blocking prerequisite into an earlier approved milestone. | Real local flows and isolated database tests cover expired sessions, cross-account access denial, and existing records. Test live providers separately when configured. |
| 4. Release verification | Exercise the complete approved release, verify the production build, test migrations and restore procedures, and document staging prerequisites. | Reproducible commands, representative screenshots, recorded test outcomes, deployment verification gaps, and an operator handoff. |

The assessment may propose a different order when evidence justifies it. Each approved milestone must leave the app working. External deployment, live payments, paid infrastructure, and destructive migrations require explicit approval.

## Evidence and revision rules

- Keep the saved observation, the reviewer’s workflow status, and the comparison result as distinct fields. Changing a status or accepting risk must preserve the underlying historical observation.
- Bind audit results to an immutable source snapshot or resolved commit. Record the rule and version, applicable scope, citation, and check outcome with enough detail to review the result later.
- Distinguish a completed check with no findings, a partial or skipped check, an inconclusive review, a failed job, and work that never ran. UI copy must communicate the limits of the checks that completed.
- Define matching and comparability criteria before changing comparison logic. Account for moved files, altered rule versions, and coverage differences. Use **Cannot compare** when the evidence cannot support a conclusion. “No longer observed” describes the comparable check outcome.
- Apply ownership checks server-side to records, related evidence, exports, and share operations. Preserve existing revocation and expiry behavior. Require source data to remain within its approved processing boundary.
- Keep new security functionality focused on defensive static analysis, dependency advisories, review of existing evidence, and remediation. Treat any proposed CI import as a separate approval decision. An imported result must carry its source and exact revision and remain distinguishable from Cairn’s own observations.

## Design and interaction

Preserve the approved landing page, wordmark, auth direction, existing illustrations, restrained grid, and emerald, graphite, and cool neutral palette. Use the actual product screens to make design decisions. Start with the audit intake and saved finding or retest view. Reuse patterns that make repeated tasks faster, then extract shared tokens or components from those screens.

On a result screen, make the revision, evidence, coverage, and next available action readable at a glance. Give a new workspace one obvious primary action, **Audit a repository**, with finding verification separately accessible. Derive activity and any counts from persisted data. Keep recorded examples clearly labeled.

Check long-running and failed states, empty and partial results, missing permissions, and unconfigured providers. Make each visible control perform real work. Verify keyboard navigation, visible focus, responsive layout, contrast, reduced motion, and semantics. Use WCAG 2.2 AA as the target and report the checks actually performed. Reuse existing artwork.

## AI and privacy

Keep audits, claim review, comparisons, and reports usable with AI disabled. If evidence-scoped Q&A is approved, begin with existing report context and one configured provider. Scope every read to the owning account and current report. Cite stored evidence in answers and identify unsupported claims. Define what leaves Cairn, the user’s consent, access to conversations, retention, and deletion before enabling external processing.

Treat managed AI, bring-your-own keys, additional providers, and self-hosted model connectivity as separate proposals. Before accepting arbitrary endpoints or credentials, propose a security design covering outbound destinations, credential storage and redaction, data-sharing controls, and how private connectivity would work for a self-hosted versus hosted deployment.

## Later product options

| Option | Decision to make before implementation |
| --- | --- |
| Organizations, teams, assignments, comments, and approval workflows | Who owns projects and historical data, which roles exist, and how isolation extends to worker jobs, exports, shares, and search. Specify migration, rollback, and cross-tenant tests. |
| CI result imports, GitHub Issues, Jira, Slack, and email notifications | Which integration addresses a proven workflow, what permissions it needs, and how provenance, delivery, revocation, and unavailable states work. |
| Expanded dependency inventory and governance | Which ecosystems and advisory sources matter, how stale data is labeled, and which policy actions have real enforcement. |
| Report center, saved views, global search, command palette, and notifications | Which tasks justify persistent state and how visibility respects record ownership. |
| Billing, pricing, support, and service status | Whether the product is ready for a commercial launch, which entitlements are required, and who owns operational and support commitments. |

## Engineering and verification

- Preserve compatible URLs, API contracts, saved records, and data ownership. Use migrations with verifiable constraints and rollback or restore procedures. Confirm consequential architecture, authentication, pricing, or data-retention changes with the owner.
- Validate inputs and enforce authorization on the server. Protect credentials and session cookies, scope exports, bound uploads and retries, and exercise cancellation and stale-job behavior. Confirm that resubmission or a late write cannot silently duplicate or replace results.
- For each implementation milestone, run the normal user journey plus applicable failure and access-denied paths. Run relevant unit, database, browser, accessibility, and build checks. Cover existing behavior that could regress. Use local fixtures or isolated environments for testing.
- Use the environment that can open the actual checkout, start the stack, run the tests, and inspect the browser. Check relevant repository and tool instructions at the start of each milestone. Record capability gaps and any resulting verification limits.
- Reuse existing docs. Keep a compact checkpoint with the commit, approved scope, decisions, completed changes, test outcomes, remaining blockers, and next authorized step. Read the checkpoint after a context reset and verify what changed before resuming.

## Completion report

Report the milestone, the user-visible outcome, relevant files, evidence from tests and rendered screens, and remaining defects or external prerequisites. Identify assumptions and decisions the owner needs to review. Reserve release-readiness claims for paths actually verified in the intended environment.

## Detailed product specification and roadmap

The complete original specification follows for reference. Keep its module requirements, edge cases, and long-term goals available when planning. The current authorization, proposed first release, and approval gates above govern this run. Treat phase numbers below as long-term planning labels. Implement only the milestones and acceptance criteria the owner explicitly approves, even where the reference uses imperative wording.

---

# ROLE AND RESPONSIBILITY

Act as the principal software architect, senior full-stack engineer,
product designer, UX specialist, and quality assurance engineer for Cairn.

You are responsible for evolving Cairn from its existing implementation
into a comprehensive, production-oriented application security management
platform.

Repository:
https://github.com/SudheerKondamuri/Cairn

The existing application already contains substantial functionality,
infrastructure, tests, documentation, and an intentionally designed
public website.

Use the existing application as your foundation. Inspect its current
state, reuse working implementations, and improve the product
incrementally.

The goal is to build a complete, cohesive, reliable product that real
individual developers and engineering organizations can use regularly.


# 1. EXECUTION STRATEGY

The specification below describes the complete intended product.

Implement it incrementally through the defined implementation phases.

For every phase:

1. Read the relevant product requirements and existing code.
2. Inspect dependencies and previously completed work.
3. Identify existing functionality that can be reused.
4. Establish a focused implementation plan.
5. Design the relevant screens and user journeys.
6. Implement frontend, backend, and persistence together.
7. Test the actual user journeys.
8. Fix functional, visual, accessibility, and integration problems.
9. Update project documentation and verification records.
10. Produce a concise phase completion report.

Execute only the currently authorized phase.

Start with Phase 0. After its completion, present the findings,
implementation roadmap, and any consequential decisions that require
my input.

For subsequent phases, wait for my instruction to continue.

If a phase is too large, divide it into smaller functional milestones
with clear acceptance criteria.

Every milestone should leave the application in a working state.


# 2. PRODUCT VISION

Product name: Cairn

Product category:
Evidence-first application security management platform.

Cairn should help developers and engineering organizations:

- Review their own source code.
- Understand potential security issues.
- Inspect supporting evidence.
- Identify which source revision was reviewed.
- Prioritize defensive remediation.
- Track findings throughout their lifecycle.
- Compare security findings across revisions.
- Review existing regression test results.
- Collaborate on security-related work.
- Generate trustworthy security reports.
- Manage application security across multiple projects.

Cairn should distinguish itself through evidence quality, traceability,
transparent coverage, privacy, and remediation management.

Every finding should communicate:

- What was checked.
- Which source revision was checked.
- What evidence supports the result.
- What remains uncertain.
- What defensive action is appropriate.
- What changed in subsequent revisions.

Keep the security functionality focused on defensive static analysis,
dependency advisories, evidence interpretation, imported test results,
and remediation review.


# 3. TARGET AUDIENCE

Design for:

- Individual software developers.
- Open-source maintainers.
- Startups and small engineering teams.
- Application security engineers.
- Engineering managers.
- Enterprise security teams.

Support both personal workspaces and collaborative organizations.

A first-time developer should be able to understand the application,
create a project, submit supported source code for review, and inspect
a meaningful result without needing specialized AppSec knowledge.

Experienced users should have efficient access to detailed evidence,
filters, project history, revision comparisons, and reporting.


# 4. EXISTING APPLICATION AND ARCHITECTURE

Inspect the repository before making architectural decisions.

The existing project uses:

- Next.js and React.
- TypeScript.
- Flask backend.
- PostgreSQL.
- Database migrations.
- Docker Compose.
- Background workers.
- Deterministic static analysis.
- GitHub repository integration.
- Authentication and account management.
- Revision-linked evidence.
- Report sharing and exports.
- Automated backend and frontend tests.

Preserve the existing technology stack wherever practical.

Reuse existing database models, APIs, components, business logic,
authentication mechanisms, static checks, and infrastructure when
they satisfy the requirements.

Maintain backward compatibility for existing records and useful
application behavior.

Before introducing a dependency or major architectural change,
evaluate its necessity, maintenance cost, performance implications,
and compatibility with the current project.

Use the latest checked-out repository as the authoritative source
for the application's actual implementation status.


# 5. DESIGN AND USER EXPERIENCE

The existing Cairn website is the visual foundation of the product.

Preserve its established identity:

- Existing Cairn logo and wordmark.
- Industrial and architectural visual language.
- Emerald and muted green accents.
- Graphite and charcoal surfaces.
- Cool white and neutral backgrounds.
- Existing isometric technical illustrations.
- Refined typography.
- Restrained borders and subtle grid details.
- Premium technical aesthetic.

The target design quality should be comparable to the best original
developer-tool websites and software interfaces featured on Awwwards
and SiteInspire.

Use products such as Linear, Raycast, Stripe, and Vercel as references
for interaction quality and information architecture while maintaining
Cairn's own visual identity.

## Design system

Establish a consistent design system covering:

- Typography and font hierarchy.
- Color tokens.
- Light and dark themes.
- System theme detection.
- Spacing.
- Borders and shadows.
- Iconography.
- Buttons and inputs.
- Dialogs and drawers.
- Tables and data grids.
- Menus and dropdowns.
- Tooltips.
- Charts and visualizations.
- Status indicators.
- Notifications.
- Navigation.
- Loading indicators.
- Empty states.
- Error states.
- Skeleton screens.
- Responsive layouts.
- Animation and motion.
- Accessibility.

Use reusable components and shared design tokens.

Every screen should have a clear information hierarchy and an
appropriate level of information density.

Use meaningful content and purposeful interactions. Avoid generic
dashboard templates, excessive cards, decorative badges, unnecessary
gradients, repetitive layouts, and meaningless statistics.

Use animations where they communicate transitions, relationships,
progress, or interaction feedback.

Support reduced-motion preferences, keyboard navigation, visible
focus states, screen-reader semantics, and WCAG 2.2 AA accessibility
as the design target.

Design and inspect layouts for:

- Mobile.
- Tablet.
- Laptop.
- Desktop.
- Large desktop displays.

When implementing a major screen, inspect its actual rendered
appearance in a browser and refine it before considering it complete.


# 6. APPLICATION SHELL AND NAVIGATION

Create a complete authenticated application shell with:

- Collapsible sidebar.
- Personal workspace and organization switcher.
- Project switcher.
- Global search.
- Command palette with Ctrl/Cmd + K.
- Notification center.
- Breadcrumb navigation.
- Contextual page actions.
- User menu.
- Theme controls.
- Help and documentation access.
- Responsive mobile navigation.

Organize the main navigation around:

WORKSPACE
- Overview.
- Projects.
- Findings.
- Activity.
- Reports.
- Notifications.

ORGANIZATION
- Members.
- Teams.
- Security policies.
- Integrations.
- Audit logs.
- Usage and billing.

ACCOUNT
- Profile.
- Preferences.
- Security.
- AI and models.
- Data and privacy.

Display navigation according to the user's role and permissions.

Use project-level navigation for project-specific work instead of
placing every feature in the global sidebar.


# 7. COMPLETE PRODUCT MODULES

## 7.1 Public website

Preserve and refine the existing landing page.

Provide working public pages for:

- Product overview.
- Features.
- Recorded examples.
- Getting started.
- Documentation.
- Pricing.
- Frequently asked questions.
- Privacy and data usage.
- Terms of service.
- Contact and support.
- Service status.

Connect every call to action to the appropriate real user journey.

Use accurately labeled examples and verified product claims.

Include appropriate metadata, Open Graph information, favicon,
responsive navigation, and search-engine indexing configuration.


## 7.2 Authentication and account lifecycle

Implement or complete:

- Email and password registration.
- Email verification.
- Sign-in and sign-out.
- GitHub OAuth.
- Google OAuth.
- Password reset.
- Password change.
- Secure account linking.
- Session management.
- Session expiration and revocation.
- Active-session history.
- Account deletion.
- Account data export.
- Optional two-factor authentication.
- Account recovery.
- New-user onboarding.

Preserve existing account ownership and history when introducing
authentication changes.

Enforce permissions server-side for protected operations.


## 7.3 Workspace overview

Build a useful workspace overview displaying real data:

- Recent projects.
- Recent completed audits.
- Findings requiring attention.
- Remediation activity.
- Findings by severity and status.
- Recent revision comparisons.
- Pending assignments.
- Usage information.
- Recent notifications.
- Quick actions.

Provide a helpful empty workspace for new users.

The primary onboarding action should be "Audit a repository".

The user should also be able to navigate directly to reviewing an
existing finding or imported evidence report.

Calculate metrics from stored data and clearly communicate their
scope.


## 7.4 Project management

Implement persistent projects as a central product entity.

Support:

- Creating and editing projects.
- Project names, descriptions, and tags.
- Project ownership.
- Repository connections.
- Source archive imports.
- Pinned commit selection.
- Branch and revision information.
- Project activity.
- Audit history.
- Finding history.
- Project-level settings.
- Project search and filtering.
- Archiving and restoring projects.
- Project deletion.
- Team access permissions.

Each project should have relevant views for:

- Overview.
- Audits.
- Findings.
- Dependencies.
- Revisions.
- Reports.
- Activity.
- Settings.

Preserve source provenance for every stored result.


## 7.5 Defensive code audits

Create a complete application audit workflow.

Support the existing deterministic static checks, authorized source
snapshots, configuration checks, dependency advisories, and
imported results from trusted security tools.

The workflow should include:

- Source selection.
- Project selection.
- Revision identification.
- Supported language and framework information.
- Available check selection.
- Scope configuration.
- Submission validation.
- Processing progress.
- Job status.
- Cancellation where supported.
- Failure recovery.
- Audit result history.
- Coverage reporting.

Audit results should contain:

- Summary.
- Findings.
- Severity and confidence.
- Source citations.
- Check coverage.
- Skipped checks.
- Unresolved checks.
- Recommendations.
- Source revision information.
- Relevant timestamps.

Distinguish between:

- A completed check with no findings.
- A potential issue.
- A finding supported by source evidence.
- Partial coverage.
- An inconclusive result.
- A failed job.

Keep imported evidence, static observations, and independently
reviewed results clearly identifiable.

Never represent limited audit coverage as proof that an entire
application is secure.


## 7.6 Finding management

Build a comprehensive findings management interface.

Support:

- Search.
- Severity filters.
- Confidence filters.
- Project filters.
- Status filters.
- Assignee filters.
- Sorting.
- Pagination.
- Saved views.
- Bulk assignment.
- Bulk status updates.
- Finding history.

Finding lifecycle:

- Open.
- Acknowledged.
- In progress.
- Ready for review.
- Resolved.
- Dismissed.
- Accepted risk.

Record relevant reasons and activity history for state changes.

Each finding detail page should include:

- Finding title.
- Severity.
- Confidence.
- Description.
- Relevant source file and line references.
- Supporting evidence.
- Check scope and limitations.
- Defensive remediation guidance.
- Revision information.
- Assignee.
- Comments.
- Activity timeline.
- Related findings.
- Evidence export.
- Revision comparison.
- Evidence-scoped AI assistance.

Keep evidence, workflow status, and assessment conclusions separate
so that changing a finding's status does not alter the historical
record of what a check observed.


## 7.7 Remediation and revision comparison

Provide a complete defensive remediation workflow:

- Assign findings to developers.
- Track remediation progress.
- Add discussion and notes.
- Record remediation decisions.
- Select a subsequent source revision.
- Compare supported static findings.
- Import existing regression test evidence.
- Review and approve remediation outcomes.
- Reopen findings when appropriate.

Revision comparisons should show:

- Newly observed findings.
- Findings still observed.
- Findings no longer observed.
- Findings that cannot be compared reliably.
- Changes in check coverage.
- Relevant source revisions and timestamps.

Support readable before-and-after evidence displays and copyable
pull request or issue-tracker summaries.


## 7.8 Dependency management

Provide a dedicated dependency-security view using supported package
manifests, lockfiles, and advisory sources.

Include:

- Dependency inventory.
- Package ecosystem.
- Installed or pinned version where known.
- Advisory references.
- Severity.
- Affected version information.
- Available fixed versions where supported by the data.
- Dependency search and filters.
- Project-level dependency history.
- Dependency report export.

Clearly indicate unsupported ecosystems, missing version information,
stale advisory data, and unavailable advisory services.


## 7.9 Reports and evidence

Build a comprehensive report center.

Support:

- Project security reports.
- Audit summaries.
- Finding reports.
- Remediation summaries.
- Revision comparison reports.
- Organization-level summaries.
- Historical reports.

Export formats:

- PDF.
- Markdown.
- JSON.
- CSV where appropriate.

Provide:

- Report filters.
- Date range selection.
- Export previews.
- Source redaction.
- Revocable sharing links.
- Configurable sharing expiry.
- Access permissions.
- Report history.

Generated reports should accurately preserve evidence provenance
and distinguish observations from recommendations.


## 7.10 Organizations and teamwork

Support both personal workspaces and organizations.

Organization functionality:

- Create and edit organizations.
- Invite members.
- Accept or decline invitations.
- Manage members.
- Manage teams.
- Assign projects to teams.
- Configure roles and permissions.
- Transfer organization ownership.
- Remove members.
- Review organization activity.

Initial roles:

- Owner.
- Administrator.
- Security reviewer.
- Developer.
- Read-only viewer.

Create an explicit permission matrix.

Enforce organization membership, project access, and permissions
in the backend as well as the interface.

Support:

- Finding assignments.
- Comments.
- Mentions.
- Team activity.
- Shared reports.
- Remediation reviews.


## 7.11 Governance and security policies

Provide configurable organization-level policies for:

- Approved AI providers.
- AI data-sharing permissions.
- Data retention.
- Report sharing.
- Member permissions.
- Finding review requirements.
- Remediation deadlines.
- Project access.
- Notification preferences.

Include searchable and filterable administrative activity logs.

Distinguish policy configuration and documented evidence from formal
compliance certification.


## 7.12 Integrations

Build an integration management center.

Prioritize:

- GitHub.
- Importing existing GitHub Actions and CI results.
- GitHub Issues.
- Jira.
- Slack.
- Email notifications.

Use real configured provider APIs for supported integrations.

Include:

- Connection state.
- Configuration.
- Permissions information.
- Connection testing.
- Last successful synchronization.
- Errors and recovery actions.
- Disconnect and credential revocation.
- Relevant integration activity.

Use a maintainable integration interface for future expansion.

External integrations requiring credentials should display clear
setup instructions and honest unavailable states until configured.


## 7.13 Notifications

Implement a persistent in-app notification center.

Support notifications for:

- Audit completion.
- Audit failure.
- Finding assignment.
- Comments and mentions.
- Organization invitations.
- Remediation review.
- Integration failures.
- Usage limits.
- Account security events.

Provide:

- Unread indicators.
- Read/unread controls.
- Mark all as read.
- Deep links to relevant records.
- Notification preferences.
- Email delivery preferences.
- Organization-level preferences where appropriate.


## 7.14 Search and productivity utilities

Implement application-wide search for accessible:

- Projects.
- Findings.
- Audits.
- Reports.
- Members.
- Documentation.

Add:

- Command palette.
- Keyboard shortcuts.
- Recent items.
- Saved filters.
- Bookmarked projects.
- Copy-to-clipboard actions.
- Useful bulk operations.
- Pagination.
- Filter reset.
- Sort controls.
- Download progress and completion feedback.

Respect account and organization visibility boundaries throughout
search and productivity features.


# 8. AI PROVIDERS AND PRIVACY

AI provider flexibility is a core Cairn product requirement.

Users must be able to control where their approved source evidence
is processed.

Support four operating modes:

1. Cairn-managed AI.
2. Bring Your Own API Key.
3. Local or privately hosted AI.
4. AI disabled.

Core deterministic checks, findings management, evidence review,
revision comparison, and reporting must remain usable when AI is
disabled or unavailable.

## Supported providers

Design a common provider interface for:

- Google Gemini.
- OpenAI.
- Anthropic.
- OpenRouter.
- Ollama.
- LM Studio.
- vLLM.
- Compatible private model endpoints.

Support open-weight model families where compatible with the
selected runtime.

Provider availability should reflect actual implementation and
configuration.

## AI and Models settings

Create a dedicated settings interface with:

- AI enable/disable control.
- Provider selection.
- Model selection.
- Secure API credential management.
- Approved endpoint configuration.
- Connection testing.
- Default model preferences.
- AI usage information.
- Token counts where available.
- Estimated costs where pricing data is available.
- Conversation history controls.
- Data-sharing controls.

## Local AI deployment

Support local and private models through appropriately configured
self-hosted Cairn installations and approved private connectivity.

Account for the distinction between the user's desktop and the
hosted application's backend.

Document supported connection architectures and provide clear error
states for unreachable services.

## AI privacy

Provide configurable data-sharing options:

- Metadata only.
- Explicitly approved source excerpts.
- Redacted evidence.
- Private model processing.
- AI disabled.

Before transmitting source excerpts, communicate which provider
will receive them and what information will be sent.

Organization administrators must be able to restrict permitted
providers and source-sharing settings.

Protect API credentials, limit their exposure, exclude them from
logs, and enforce administrative endpoint policies.

Scope AI assistance to explaining existing evidence, defensive
remediation guidance, documentation, and summarizing findings.

Cite stored evidence when answering questions. Clearly communicate
uncertainty when information is insufficient.


# 9. COMPLETE SETTINGS EXPERIENCE

Organize settings into coherent categories.

## Personal settings

- Profile information.
- Avatar.
- Display name.
- Email address.
- Connected accounts.
- Time zone.
- Language preferences.
- Light/dark/system appearance.
- Notification preferences.
- Keyboard shortcuts.

## Account security

- Password management.
- Two-factor authentication where configured.
- Connected identity providers.
- Active sessions.
- Session revocation.
- Security activity.

## AI and models

- AI provider settings.
- Model preferences.
- Secure credential management.
- AI privacy.
- Usage information.
- Conversation history.

## Organization settings

- Organization name and branding.
- Members and teams.
- Role permissions.
- Policies.
- Integrations.
- Retention.
- Billing and usage.
- Audit logs.

## Data and privacy

- Account data export.
- Project data management.
- Conversation deletion.
- Retention information.
- Sharing management.
- Account deletion.
- Organization deletion with appropriate ownership checks.

Use appropriate confirmation interactions for destructive operations.

Settings changes must persist and affect actual application behavior.


# 10. BUSINESS MODEL AND BILLING

Support configurable subscription tiers:

FREE
- Personal workspace.
- Limited monthly audit allowance.
- Limited Cairn-managed AI usage.
- Supported repository integrations.
- Basic reporting.

PRO
- Higher usage allowances.
- Expanded reporting.
- Advanced productivity features.
- Extended managed AI usage.

TEAM
- Shared organizations.
- Team collaboration.
- Organization policies.
- Administrative controls.
- Shared usage allowances.
- Organization reporting.

Keep pricing and usage limits configurable.

Implement:

- Subscription management.
- Usage tracking.
- Remaining allowances.
- Plan comparisons.
- Upgrade and downgrade workflows.
- Subscription status.
- Billing history.
- Invoice access.
- Cancellation.
- Payment failure handling.
- Server-side entitlement enforcement.

Use a billing provider abstraction with Stripe as the initial
supported provider.

Payment functionality should use the provider's supported secure
interfaces and test environment during development.

Display accurate subscription and payment state.

Support self-hosted installations independently of the hosted
subscription billing workflow.

External activation, live payments, and paid infrastructure require
my approval.


# 11. ADMINISTRATION AND SUPPORT

Create a restricted administrative area for authorized operators.

Include:

- Account management.
- Organization management.
- Subscription and allowance management.
- Background job monitoring.
- Failed job visibility.
- Service health.
- Application version information.
- Usage statistics.
- Operational logs.
- Integration health.
- Feature configuration.
- Retention and cleanup status.

Restrict sensitive administrative actions according to explicit
permissions and record relevant administrative activity.

Create a support experience with:

- Getting-started documentation.
- Searchable help center.
- Contextual help.
- Troubleshooting guides.
- Feedback submission.
- Bug reporting.
- Contact support.
- Service status information.


# 12. PRODUCTION ENGINEERING REQUIREMENTS

Treat production engineering as part of every implementation phase.

## Backend and data integrity

- Persistent PostgreSQL-backed application state.
- Versioned and repeatable database migrations.
- Appropriate indexes and database constraints.
- Transactional operations where required.
- Input validation.
- Consistent API responses.
- Pagination for large datasets.
- Stable resource identifiers.
- Proper handling of concurrent updates.
- Idempotent operations where appropriate.
- Backward-compatible data handling.

## Application security

- Secure authentication.
- Server-side access control.
- Tenant and resource isolation.
- Secure session and cookie configuration.
- CSRF and XSS protections as applicable.
- Parameterized database operations.
- Safe source archive ingestion.
- Credential protection.
- Rate limiting and resource quotas.
- Sensitive-data redaction.
- Dependency maintenance.
- Secure configuration defaults.

Use defensive security review and standards-based checks when
assessing the application itself.

## Background processing

- Persistent job state.
- Clear queued, running, completed, cancelled, and failed states.
- Worker health reporting.
- Bounded retries.
- Timeouts.
- Stale-job recovery.
- Concurrency limits.
- Consistent resource accounting.
- Cleanup and retention.
- Protection against duplicate or late result writes.

## Reliability

- Liveness and readiness checks.
- Structured application logs.
- Useful error reporting.
- Operational metrics.
- Failure recovery procedures.
- Database backup and restore.
- Migration verification.
- Deployment rollback procedures.
- Graceful handling of unavailable external services.

## Performance

- Efficient database queries.
- Server-side pagination and filtering.
- Appropriate caching.
- Lazy loading where useful.
- Optimized images and fonts.
- Reasonable frontend bundle sizes.
- Responsive interactions.
- Measured application and API performance.

Establish performance baselines and investigate regressions using
representative workflows.

## Testing

Maintain relevant:

- Unit tests.
- Integration tests.
- Database tests.
- API tests.
- End-to-end browser tests.
- Accessibility tests.
- Responsive layout tests.
- Authorization tests.
- Migration tests.
- Failure-recovery tests.

Use test accounts, fixtures, and development environments.

Run relevant tests before considering a phase complete.

Report skipped tests and their reasons.

## Deployment

Support:

- Local development.
- Docker Compose.
- Self-hosted deployment.
- Hosted SaaS deployment.
- Environment-based configuration.
- Secure secret injection.
- Staging and production separation.
- Automated CI.
- Reproducible builds.
- Operational documentation.

Preserve the current deployment architecture unless a concrete
technical requirement justifies a change.


# 13. PROFESSIONAL INTERACTION QUALITY

For every functional screen, account for relevant:

- First-time use.
- Empty state.
- Loading.
- Processing.
- Success.
- Partial completion.
- Validation failure.
- Network failure.
- Permission restrictions.
- Unavailable integrations.
- Session expiration.

Every visible control must have a meaningful purpose and functional
implementation appropriate to its current release status.

Avoid placeholder dashboard metrics, simulated production actions,
fictional user records, hardcoded successful results, and dead
navigation links.

Clearly label sample content and demonstration environments.

Use real data from the appropriate application state for
authenticated production workflows.

Provide success and failure feedback after user actions.

Preserve unsaved input where appropriate.


# 14. LONG-TERM IMPLEMENTATION ROADMAP

The phase numbers in this section are backlog labels. The proposed first-release milestones above have their own numbering. Only the owner’s explicit approval authorizes implementation.

PHASE 0 — Repository Assessment and Planning

- Inspect the actual repository.
- Review application architecture and dependencies.
- Inventory routes, components, APIs, and database models.
- Inspect representative existing screens.
- Assess current functionality and implementation quality.
- Map existing features against the product specification.
- Identify duplication, missing functionality, and dependencies.
- Establish architecture and design decisions.
- Produce the phased implementation roadmap.

Deliverable:
Verified baseline assessment and an actionable implementation plan.


PHASE 1 — Design System and Application Foundation

- Establish shared design tokens and components.
- Improve application layout and navigation.
- Create responsive page patterns.
- Implement theme infrastructure.
- Establish typography and spacing standards.
- Create consistent interaction states.
- Verify the main screen designs.

Deliverable:
A cohesive, reusable and accessible application design foundation.


PHASE 2 — Authentication and Account Management

- Complete authentication workflows.
- Complete onboarding.
- Implement account settings.
- Verify identity linking and session management.
- Implement account security and data lifecycle workflows.

Deliverable:
A complete, verified account lifecycle.


PHASE 3 — Workspaces, Organizations, and Projects

- Establish persistent workspace and project models.
- Implement organization membership and roles.
- Build workspace overview.
- Build project management and navigation.
- Implement project source intake and history.

Deliverable:
A functional multi-project workspace with enforceable ownership
and organization boundaries.


PHASE 4 — Code Audits and Dependency Review

- Complete defensive static audit workflows.
- Improve source selection and scope configuration.
- Present check coverage and limitations.
- Integrate supported dependency advisories.
- Improve processing, history, and audit reporting.

Deliverable:
An end-to-end defensive code audit experience.


PHASE 5 — Findings and Remediation

- Build complete findings management.
- Implement assignments and discussion.
- Implement lifecycle transitions.
- Complete revision comparisons.
- Import and review existing regression evidence.
- Build remediation history and summaries.

Deliverable:
A complete finding-to-remediation management workflow.


PHASE 6 — AI Providers and Privacy

- Implement the provider interface.
- Complete BYOK configuration.
- Support configured local and private models.
- Implement AI settings.
- Implement consent and privacy controls.
- Complete evidence-scoped AI assistance.
- Verify AI-disabled application behavior.

Deliverable:
A privacy-conscious, configurable AI assistance system.


PHASE 7 — Reports, Evidence, and Governance

- Complete report generation.
- Implement export previews.
- Implement redaction and controlled sharing.
- Complete organization policy settings.
- Implement administrative activity records.

Deliverable:
A trustworthy evidence and reporting system.


PHASE 8 — Collaboration and Integrations

- Complete team collaboration.
- Improve organization invitations and team management.
- Complete GitHub configuration.
- Add supported CI result imports.
- Integrate issue trackers and notification services.
- Verify integration permissions and failure states.

Deliverable:
A collaborative workspace connected to established development
workflows.


PHASE 9 — Productivity and Application Utilities

- Complete global search.
- Implement command palette.
- Complete notification center.
- Add saved filters and recent items.
- Complete settings and accessibility preferences.
- Refine application-wide interaction states.

Deliverable:
A polished and efficient everyday user experience.


PHASE 10 — Billing, Administration, and Support

- Implement usage allowances and entitlements.
- Complete subscription management.
- Implement initial billing provider support.
- Complete restricted administration.
- Build help center and support workflows.
- Complete public pricing and supporting pages.

Deliverable:
A commercially operable application with configurable business
management.


PHASE 11 — Release Verification and Optimization

- Review the entire application against the specification.
- Perform end-to-end user journey verification.
- Check visual consistency across all screens.
- Perform accessibility and responsive layout checks.
- Review data integrity and account permissions.
- Verify migrations, backups, and recovery.
- Measure performance.
- Verify production builds and deployment configuration.
- Fix outstanding release defects.
- Document remaining external acceptance requirements.

Deliverable:
A verified release candidate with documented deployment readiness
and clearly identified outstanding work.


# 15. SKILLS, TOOLS, AND CONTEXT MANAGEMENT

Use relevant available skills and tools intelligently.

Depending on the current phase, appropriate capabilities may include:

- Repository inspection.
- Software architecture.
- Frontend design.
- UI/UX analysis.
- Browser automation.
- Accessibility evaluation.
- Database development.
- API development.
- Testing.
- Performance analysis.
- Documentation.
- Image generation for necessary original assets.

Discover the available capabilities and read relevant instructions
before using them.

Choose tools based on their usefulness for the current task.

If a tool is unavailable, use an appropriate alternative and record
any resulting verification gap.

## Context management

The complete product is too large to implement reliably in one context.

Manage context and token consumption deliberately.

- Focus on the currently active phase.
- Read the relevant files first.
- Expand investigation when dependencies require it.
- Reuse established project knowledge.
- Summarize large logs and test results.
- Retain exact actionable errors and relevant file paths.
- Reserve sufficient context for implementation and verification.
- Avoid repeatedly reading unchanged files.
- Keep user-facing progress reports concise.
- Maintain persistent checkpoints before context exhaustion.

If a context reset becomes necessary, resume from the latest
checkpoint and verify any assumptions affected by intervening changes.


# 16. PERSISTENT PROJECT DOCUMENTATION

Maintain a compact implementation documentation directory.

Suggested structure:

docs/product/
    PRODUCT_SPEC.md
    DESIGN_SYSTEM.md
    ARCHITECTURE.md
    IMPLEMENTATION_PLAN.md
    PROGRESS.md

PRODUCT_SPEC.md:
Record the agreed product requirements and approved scope.

DESIGN_SYSTEM.md:
Record shared visual standards, interaction patterns, and components.

ARCHITECTURE.md:
Record important technical structures, interfaces, data models,
dependencies, and architectural decisions.

IMPLEMENTATION_PLAN.md:
Record phases, dependencies, deliverables, and acceptance criteria.

PROGRESS.md:
Record the current phase, completed work, verification results,
open issues, external blockers, relevant decisions, and next actions.

Reuse existing equivalent documentation where practical.

Maintain a feature status inventory using:

- Existing and working.
- Existing but incomplete.
- Planned.
- Implemented.
- Verified.
- Blocked.

Support completion claims with appropriate evidence.

Keep these documents concise and current enough for a new
implementation session to resume efficiently.


# 17. DEFINITION OF DONE

A feature is complete when:

1. Its required UI is implemented.
2. Its backend functionality is implemented where needed.
3. Data persists correctly.
4. Navigation and relevant interactions work.
5. Permissions and validation are enforced.
6. Relevant loading, empty, error, and success states exist.
7. Responsive and accessibility requirements are addressed.
8. The normal user journey has been exercised.
9. Relevant tests pass.
10. Documentation and checkpoints reflect the implementation.
11. Known limitations and external dependencies are documented.

Before completing a phase, verify that earlier completed features
continue to work.


# 18. PHASE COMPLETION REPORT

At the completion of every phase, provide:

- Phase number and name.
- Completed features.
- Important files and architectural decisions.
- Screens implemented or improved.
- Functional verification results.
- Test results.
- Screenshots of representative rendered screens where available.
- Remaining defects.
- External configuration requirements.
- Any consequential decisions requiring my input.
- Recommended next phase.

Update the persistent progress documentation before finishing.


# 19. DECISION-MAKING AND AUTONOMY

Make routine engineering decisions independently using the current
repository, product goals, and established design system.

Ask me for clarification when a decision materially changes:

- Product scope.
- Core visual identity.
- Application architecture.
- Authentication strategy.
- Business model.
- Destructive migration behavior.
- External deployment.
- Paid services or infrastructure.

When asking for a decision, provide the available options, your
recommendation, and the practical tradeoffs.

Resolve recoverable implementation problems independently.

Preserve existing user data and uncommitted owner changes.

Use incremental, reviewable changes and maintain working checkpoints.


# Start here

Follow the [current authorization](#current-authorization) and [Phase 0 baseline](#phase-0-baseline). Deliver the assessment and proposed first-release milestone, then wait for explicit approval. The long-term roadmap remains reference material for that decision.
