import { notFound } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace-shell";
import {
  WorkspaceDashboard,
  type WorkbenchPreviewFixture,
} from "@/components/workspace-dashboard";
import type { Account, Capabilities } from "@/lib/auth";

export const dynamic = "force-dynamic";

const PREVIEW_CAPABILITIES: Capabilities = {
  mode: "hosted",
  features: {
    application_audit: true,
    claim_review: true,
    legacy_verification: true,
    password_auth: true,
    mfa_totp: true,
  },
  dependencies: {
    local_scanner: "available",
    cloud_isolation: "unavailable",
    configured_model: "unavailable",
    github_app: "available",
    email_delivery: "available",
    local_lookup: "available",
  },
};

const PREVIEW_ACCOUNT: Account = {
  account_id: "acct-preview-local",
  admin: false,
  display_name: "Elena Rostova",
  email: "elena@northstar.dev",
  email_verified: true,
  has_password: true,
  mfa_enabled: true,
  identities: ["email:elena@northstar.dev", "github:erostova"],
  allowance: {
    limit: 20,
    used: 6,
    remaining: 14,
    trial_remaining: 14,
    paused: false,
    request_pending: false,
  },
  capabilities: PREVIEW_CAPABILITIES,
};

const POPULATED_FIXTURE: WorkbenchPreviewFixture = {
  items: [
    {
      investigation_id: "inv-aud-8f91c2",
      title: "Northstar Edge Gateway",
      repository: "northstar/edge-gateway",
      commit: "9f8c2a1b4d7e8f0123456789abcdef0123456789",
      status: "completed",
      verdict: "findings_present",
      created_at: "2026-11-30T14:22:00Z",
      updated_at: "2026-11-30T14:24:00Z",
      runtime: "audit",
      subject_type: "application_audit",
    },
    {
      investigation_id: "inv-ver-4b20d9",
      title: "Diagnostics host shell interpolation",
      repository: "northstar/diagnostics",
      commit: "3a1d7c9e2f5b6a8c0d1e2f3a4b5c6d7e8f9a0b1c",
      status: "completed",
      verdict: "verified",
      created_at: "2026-11-30T11:05:00Z",
      updated_at: "2026-11-30T11:08:00Z",
      runtime: "python",
      subject_type: "http_app",
    },
    {
      investigation_id: "inv-aud-7c04e1",
      title: "Billing webhook worker",
      repository: "northstar/billing-worker",
      commit: "7e5b0f2a1c4d9e8f3b2a1c0d9e8f7a6b5c4d3e2f",
      status: "running",
      verdict: null,
      created_at: "2026-12-01T02:05:00Z",
      updated_at: "2026-12-01T02:06:00Z",
      runtime: "audit",
      subject_type: "application_audit",
    },
    {
      investigation_id: "inv-aud-5a19f0",
      title: "Northstar Diagnostics Config",
      repository: "northstar/diagnostics",
      commit: "c81e4b2d9a0f1e2d3c4b5a69788796a5b4c3d2e1",
      status: "completed",
      verdict: "no_findings_in_assessed_checks",
      created_at: "2026-11-28T19:40:00Z",
      updated_at: "2026-11-28T19:42:00Z",
      runtime: "audit",
      subject_type: "application_audit",
    },
    {
      investigation_id: "inv-clm-2d77a4",
      title: "Flask session cookie Secure attribute",
      repository: "northstar/admin-portal",
      commit: "1b9e6d4c2a0f8e7d6c5b4a39281706f5e4d3c2b1",
      status: "completed",
      verdict: "supported",
      created_at: "2026-11-27T16:12:00Z",
      updated_at: "2026-11-27T16:13:00Z",
      runtime: "claim_review",
      subject_type: "claim_review",
    },
    {
      investigation_id: "inv-aud-0e33b8",
      title: "Customer archive bundle",
      repository: null,
      commit: null,
      status: "completed",
      verdict: "no_findings_with_incomplete_coverage",
      created_at: "2026-11-25T09:30:00Z",
      updated_at: "2026-11-25T09:32:00Z",
      runtime: "audit",
      subject_type: "application_audit",
    },
  ],
  projects: [
    {
      project_id: "prj-northstar-edge",
      organization_id: null,
      slug: "northstar-edge-gateway",
      project_key: "gh:northstar/edge-gateway",
      name: "Northstar Edge Gateway",
      description: "Ingress proxy and session termination service",
      source_kind: "github_repository",
      repository_id: 101,
      repository_full_name: "northstar/edge-gateway",
      default_ref: "main",
      settings: {},
      archived_at: null,
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-30T14:24:00Z",
      audit_count: 5,
      latest_audit_status: "completed",
      latest_audit_outcome: "findings_present",
    },
    {
      project_id: "prj-northstar-diag",
      organization_id: null,
      slug: "northstar-diagnostics",
      project_key: "gh:northstar/diagnostics",
      name: "Northstar Diagnostics",
      description: "Internal diagnostic runner and config bundle",
      source_kind: "github_repository",
      repository_id: 102,
      repository_full_name: "northstar/diagnostics",
      default_ref: "release/1.4",
      settings: {},
      archived_at: null,
      created_at: "2026-10-18T00:00:00Z",
      updated_at: "2026-11-28T19:42:00Z",
      audit_count: 4,
      latest_audit_status: "completed",
      latest_audit_outcome: "no_findings_in_assessed_checks",
    },
    {
      project_id: "prj-billing-worker",
      organization_id: null,
      slug: "billing-webhook-worker",
      project_key: "gh:northstar/billing-worker",
      name: "Billing Webhook Worker",
      description: "Async webhook intake and verification service",
      source_kind: "github_repository",
      repository_id: 103,
      repository_full_name: "northstar/billing-worker",
      default_ref: "main",
      settings: {},
      archived_at: null,
      created_at: "2026-11-12T00:00:00Z",
      updated_at: "2026-12-01T02:06:00Z",
      audit_count: 2,
      latest_audit_status: "running",
      latest_audit_outcome: null,
    },
  ],
};

const EMPTY_FIXTURE: WorkbenchPreviewFixture = {
  items: [],
  projects: [],
};

export default async function WorkbenchDesignPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; sidebar?: string }>;
}) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const params = await searchParams;
  const isEmpty = params.state === "empty";
  const initialCollapsed = params.sidebar === "collapsed";

  return (
    <WorkspaceShell
      operator
      local={false}
      initialAccount={PREVIEW_ACCOUNT}
      initialCapabilities={PREVIEW_CAPABILITIES}
      initialCollapsed={initialCollapsed}
      previewMode
    >
      <div className="wb-preview-banner" role="note">
        <span>
          <strong>Design preview</strong> · Rendering local fixture data (not
          live backend records)
        </span>
        <code>state={isEmpty ? "empty" : "populated"}</code>
      </div>
      <WorkspaceDashboard
        previewFixture={isEmpty ? EMPTY_FIXTURE : POPULATED_FIXTURE}
      />
    </WorkspaceShell>
  );
}
