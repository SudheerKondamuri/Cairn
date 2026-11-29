export type JobProgressStage = {
  num: string;
  key: string;
  name: string;
  desc: string;
};

export type JobEventLike = {
  message: string;
  stage?: string | null;
  created_at: string;
};

export type JobProgressModel = {
  workflowKind: "application_audit" | "claim_review" | "legacy_verification";
  stages: JobProgressStage[];
  currentStep: number; // 1-indexed
  queuedHeadline: string;
  runningHeadline: string;
  subtitle: string;
  logTitle: string;
  waitingMessage: string;
  cancelLabel: string;
  cancelledTitle: string;
  failedTitle: string;
  retryHref: string;
  retryLabel: string;
  backLabel: string;
};

const AUDIT_STAGES: JobProgressStage[] = [
  { num: "01", key: "queued", name: "Queued", desc: "Audit scheduler" },
  { num: "02", key: "validating", name: "Validating", desc: "Archive boundary" },
  { num: "03", key: "analyzing", name: "Analyzing", desc: "Read-only static rules" },
  { num: "04", key: "publishing", name: "Publishing", desc: "Advisories & findings" },
];

const CLAIM_REVIEW_STAGES: JobProgressStage[] = [
  { num: "01", key: "queued", name: "Queued", desc: "Review scheduler" },
  { num: "02", key: "validating", name: "Validating", desc: "Snapshot boundary" },
  { num: "03", key: "analyzing", name: "Analyzing", desc: "Source predicate" },
  { num: "04", key: "publishing", name: "Evaluating", desc: "Evidence & verdict" },
];

const LEGACY_VERIFICATION_STAGES: JobProgressStage[] = [
  { num: "01", key: "boot", name: "Sandbox boot", desc: "Firecracker KVM" },
  { num: "02", key: "dependencies", name: "Dependencies", desc: "Package setup" },
  { num: "03", key: "application", name: "Application", desc: "Process & port" },
  { num: "04", key: "claim_review", name: "Claim review", desc: "Dynamic probe" },
  { num: "05", key: "verification", name: "Verification", desc: "Independent check" },
];

function computeAuditStep(
  status: string,
  stageName: string | null | undefined,
  events: JobEventLike[],
): number {
  let step = status === "running" ? 2 : 1;
  const stageOrder: Record<string, number> = {
    queued: 1,
    validating: 2,
    analyzing: 3,
    enriching: 4,
    publishing: 4,
    completed: 4,
  };
  if (stageName) {
    const mapped = stageOrder[stageName.toLowerCase()];
    if (mapped) step = Math.max(step, mapped);
  }
  for (const ev of events) {
    const s = (ev.stage || "").toLowerCase();
    if (s && stageOrder[s]) {
      step = Math.max(step, stageOrder[s]);
      continue;
    }
    const msg = ev.message.toLowerCase();
    if (msg.includes("validating")) step = Math.max(step, 2);
    if (msg.includes("analyzing") || msg.includes("static scanner")) {
      step = Math.max(step, 3);
    }
    if (
      msg.includes("publishing") ||
      msg.includes("enriching") ||
      msg.includes("evaluating claim")
    ) {
      step = Math.max(step, 4);
    }
  }
  return step;
}

function computeLegacyVerificationStep(events: JobEventLike[]): number {
  let step = 1;
  for (const ev of events) {
    const msg = ev.message.toLowerCase();
    if (
      msg.includes("upload") ||
      msg.includes("dependencies") ||
      msg.includes("dependency")
    ) {
      step = Math.max(step, 2);
    }
    if (
      msg.includes("starting supplied application") ||
      msg.includes("ready on guest loopback") ||
      msg.includes("auto-adopting")
    ) {
      step = Math.max(step, 3);
    }
    if (
      msg.includes("running bounded") ||
      msg.includes("tool:") ||
      msg.includes("inspect")
    ) {
      step = Math.max(step, 4);
    }
    if (
      msg.includes("verdict") ||
      msg.includes("recheck") ||
      msg.includes("completed")
    ) {
      step = Math.max(step, 5);
    }
  }
  return step;
}

export function buildJobProgressModel(input: {
  job_kind?: string | null;
  status: string;
  stage_name?: string | null;
  events?: JobEventLike[];
}): JobProgressModel {
  const events = input.events || [];
  if (input.job_kind === "application_audit") {
    return {
      workflowKind: "application_audit",
      stages: AUDIT_STAGES,
      currentStep: computeAuditStep(input.status, input.stage_name, events),
      queuedHeadline: "Waiting for offline audit scanner",
      runningHeadline: "Repository audit in progress",
      subtitle:
        "Your source snapshot is inspected strictly as untrusted data inside Cairn's read-only offline scanner with outbound networking disabled.",
      logTitle: "Audit worker log",
      waitingMessage:
        "Waiting for an available offline audit worker. Archive validation will begin automatically.",
      cancelLabel: "Cancel audit",
      cancelledTitle: "Audit cancelled",
      failedTitle: "Audit interrupted",
      retryHref: "/workspace/audits/new",
      retryLabel: "Start a new audit",
      backLabel: "Workspace",
    };
  }

  if (input.job_kind === "claim_review") {
    return {
      workflowKind: "claim_review",
      stages: CLAIM_REVIEW_STAGES,
      currentStep: computeAuditStep(input.status, input.stage_name, events),
      queuedHeadline: "Waiting for claim review worker",
      runningHeadline: "Claim verification in progress",
      subtitle:
        "Evaluating your submitted claim predicate against the pinned source snapshot inside the read-only offline scanner.",
      logTitle: "Claim review log",
      waitingMessage:
        "Waiting for an available offline review worker. Snapshot validation will begin automatically.",
      cancelLabel: "Cancel verification",
      cancelledTitle: "Verification cancelled",
      failedTitle: "Verification interrupted",
      retryHref: "/workspace/verifications/new",
      retryLabel: "Verify another finding",
      backLabel: "Workspace",
    };
  }

  return {
    workflowKind: "legacy_verification",
    stages: LEGACY_VERIFICATION_STAGES,
    currentStep: computeLegacyVerificationStep(events),
    queuedHeadline: "Waiting for sandbox allocation",
    runningHeadline: "Finding verification in progress",
    subtitle:
      "Execution is isolated inside a dedicated Celesto Firecracker microVM with outbound egress disabled. Telemetry updates automatically.",
    logTitle: "Sandbox telemetry log",
    waitingMessage:
      "Waiting for an available Firecracker sandbox worker. MicroVM allocation will begin momentarily.",
    cancelLabel: "Cancel verification",
    cancelledTitle: "Verification cancelled",
    failedTitle: "Verification interrupted",
    retryHref: "/workspace/verifications/new",
    retryLabel: "Start a new verification",
    backLabel: "Workspace",
  };
}
