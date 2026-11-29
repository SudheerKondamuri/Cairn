"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, FileCheck2, Link2, Upload } from "lucide-react";
import {
  safeRandomUUID,
  isApplicationAudit,
  type ApplicationAudit,
  type AuditFinding,
} from "@/lib/reports";
import { stripInlineTicks } from "./code-prose";
import type { HistoryRow } from "./workspace-dashboard";

type EvidenceMode = "source_check" | "saved_finding" | "github_checks";

type RuleSpec = {
  label: string;
  conditions: { value: string; label: string; examplePath: string }[];
};

const RULE_SPECS: Record<string, RuleSpec> = {
  "SRC-FLASK-COOKIE": {
    label: "SRC-FLASK-COOKIE · Flask session cookie flags",
    conditions: [
      { value: "secure_false", label: "SESSION_COOKIE_SECURE = False", examplePath: "app/config.py" },
      { value: "httponly_false", label: "SESSION_COOKIE_HTTPONLY = False", examplePath: "app/config.py" },
    ],
  },
  "SRC-EXPRESS-COOKIE": {
    label: "SRC-EXPRESS-COOKIE · Express session cookie flags",
    conditions: [
      { value: "cookie_secure_false", label: "cookie.secure: false", examplePath: "src/server.js" },
      { value: "cookie_httponly_false", label: "cookie.httpOnly: false", examplePath: "src/server.js" },
    ],
  },
  "CFG-TLS-VERIFY": {
    label: "CFG-TLS-VERIFY · Requests TLS verification",
    conditions: [
      { value: "verify_false", label: "verify=False passed to requests", examplePath: "app/client.py" },
    ],
  },
  "CFG-ENV-FILE": {
    label: "CFG-ENV-FILE · Operational environment file",
    conditions: [
      { value: "env_file_included", label: "Operational .env artifact included", examplePath: ".env" },
    ],
  },
  "CFG-KEY-MATERIAL": {
    label: "CFG-KEY-MATERIAL · PEM private key header",
    conditions: [
      { value: "private_key_header_present", label: "PEM private key header detected", examplePath: "certs/key.pem" },
    ],
  },
};

type RepoOption = {
  id: number;
  full_name: string;
  default_branch: string;
};

export function ClaimReviewIntake({
  isLocal = false,
  githubAvailable = false,
}: {
  isLocal?: boolean;
  githubAvailable?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialAudit = searchParams.get("fromAudit") || "";
  const initialFinding = searchParams.get("finding") || "";

  const [mode, setMode] = useState<EvidenceMode>(
    initialAudit ? "saved_finding" : "source_check",
  );
  const [claim, setClaim] = useState("");
  const [reportText, setReportText] = useState("");
  const [reportFileName, setReportFileName] = useState("");
  const [reportFile, setReportFile] = useState<File | null>(null);

  // source_check fields
  const [ruleId, setRuleId] = useState<string>("SRC-FLASK-COOKIE");
  const [condition, setCondition] = useState<string>("secure_false");
  const [targetPath, setTargetPath] = useState<string>("app/config.py");
  const [archiveFile, setArchiveFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  // saved_finding fields
  const [audits, setAudits] = useState<HistoryRow[]>([]);
  const [selectedAuditId, setSelectedAuditId] = useState(initialAudit);
  const [auditState, setAuditState] = useState<{
    id: string;
    audit: ApplicationAudit | null;
  }>({ id: "", audit: null });
  const [selectedFindingId, setSelectedFindingId] = useState(initialFinding);

  // github_checks fields (no fictional defaults in production forms)
  const [repos, setRepos] = useState<RepoOption[]>([]);
  const [repoConnected, setRepoConnected] = useState(false);
  const [selectedRepoId, setSelectedRepoId] = useState<number>(0);
  const [manualRepo, setManualRepo] = useState("");
  const [manualCommit, setManualCommit] = useState("");
  const [manualCheckName, setManualCheckName] = useState("");
  const [manualCheckOutcome, setManualCheckOutcome] = useState("success");
  const [gitRef, setGitRef] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submissionKey = useRef("");
  const reportFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/workspace/activity?workflow=audit&status=completed", {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok || !active) return;
        const body = await res.json().catch(() => ({}));
        if (active && Array.isArray(body.items)) {
          setAudits(body.items);
          if (!selectedAuditId && body.items.length > 0) {
            setSelectedAuditId(body.items[0].investigation_id);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [selectedAuditId]);

  const validSelectedAuditId = /^inv-[a-zA-Z0-9-]{1,100}$/.test(selectedAuditId)
    ? selectedAuditId
    : "";

  useEffect(() => {
    if (!validSelectedAuditId) return;
    let active = true;
    fetch(`/api/workspace/investigations/${encodeURIComponent(validSelectedAuditId)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active) return;
        if (res.ok && isApplicationAudit(body.result)) {
          const auditRes = body.result as ApplicationAudit;
          setAuditState({ id: validSelectedAuditId, audit: auditRes });
          const findings = auditRes.findings || [];
          const picked: AuditFinding | undefined =
            findings.find((f) => f.id === selectedFindingId) || findings[0];
          if (picked) {
            setSelectedFindingId(picked.id);
            setClaim((prev) =>
              prev.trim()
                ? prev
                : stripInlineTicks(
                    `Verify ${picked.rule_id} finding ${picked.id} in ${picked.path}: ${picked.observation}`,
                  ),
            );
          }
        } else {
          setAuditState({ id: validSelectedAuditId, audit: null });
        }
      })
      .catch(() => {
        if (active) {
          setAuditState({ id: validSelectedAuditId, audit: null });
        }
      });
    return () => {
      active = false;
    };
  }, [validSelectedAuditId, selectedFindingId]);

  const loadedAudit = auditState.id === validSelectedAuditId ? auditState.audit : null;
  const loadingAudit = Boolean(validSelectedAuditId && auditState.id !== validSelectedAuditId);

  useEffect(() => {
    if (!githubAvailable || mode !== "github_checks") return;
    let active = true;
    fetch("/api/repositories", { cache: "no-store" })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!active || !res.ok) return;
        setRepoConnected(!!body.connected);
        if (Array.isArray(body.repositories)) {
          setRepos(body.repositories);
          if (body.repositories.length > 0 && !selectedRepoId) {
            setSelectedRepoId(body.repositories[0].id);
            setGitRef(body.repositories[0].default_branch || "");
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [githubAvailable, mode, selectedRepoId]);

  function resetKey() {
    submissionKey.current = "";
  }

  async function handleReportFile(file: File | null) {
    setError("");
    if (!file) {
      setReportFile(null);
      setReportFileName("");
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".txt") && !lower.endsWith(".md")) {
      setError("Uploaded report files must be UTF-8 .txt or .md documents.");
      if (reportFileRef.current) reportFileRef.current.value = "";
      return;
    }
    if (file.size > 80_000) {
      setError("Uploaded report file exceeds the 20,000-character limit.");
      if (reportFileRef.current) reportFileRef.current.value = "";
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/\r\n/g, "\n");
      if (decoded.length > 20_000) {
        setError("Report text must be at most 20,000 characters.");
        if (reportFileRef.current) reportFileRef.current.value = "";
        return;
      }
      setReportFile(file);
      setReportFileName(file.name);
      setReportText(decoded);
      resetKey();
    } catch {
      setError("Uploaded report file must be valid UTF-8 text.");
      if (reportFileRef.current) reportFileRef.current.value = "";
    }
  }

  function onRuleChange(nextRule: string) {
    const spec = RULE_SPECS[nextRule];
    setRuleId(nextRule);
    if (spec && spec.conditions.length > 0) {
      setCondition(spec.conditions[0].value);
      setTargetPath(spec.conditions[0].examplePath);
    }
    resetKey();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");

    const trimmedClaim = claim.trim();
    if (!trimmedClaim) {
      setError("Enter the single claim assertion to verify.");
      return;
    }
    if (trimmedClaim.length > 1000) {
      setError("Claim assertion must be 1,000 characters or fewer.");
      return;
    }
    if (reportText.length > 20_000) {
      setError("Attached report text exceeds 20,000 characters.");
      return;
    }

    const key = submissionKey.current || safeRandomUUID();
    submissionKey.current = key;

    if (mode === "source_check") {
      if (!targetPath.trim()) {
        setError("Enter a repository-relative target file path (for example app/config.py).");
        return;
      }
      if (!archiveFile) {
        setError("Select a .tar.gz source snapshot for predicate verification.");
        return;
      }
      if (archiveFile.size === 0 || archiveFile.size > 10 * 1024 * 1024) {
        setError("Source archive must be nonempty and at most 10 MiB.");
        return;
      }
      if (!confirmed) {
        setError("Confirm permission to inspect the supplied source snapshot.");
        return;
      }
      setBusy(true);
      try {
        const form = new FormData();
        form.set("evidence_mode", "source_check");
        form.set("claim", trimmedClaim);
        if (reportFile) {
          form.set("report_file", reportFile, reportFile.name);
        } else if (reportText.trim()) {
          form.set("report_text", reportText.trim());
        }
        form.set("rule_id", ruleId);
        form.set("condition", condition);
        form.set("path", targetPath.trim());
        form.set("source", archiveFile, archiveFile.name);

        const res = await fetch("/api/workspace/claim-reviews", {
          method: "POST",
          headers: { "Idempotency-Key": key },
          body: form,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(body.message || body.error || "Unable to verify claim.");
          return;
        }
        resetKey();
        router.push(`/workspace/verifications/${encodeURIComponent(body.investigation_id)}`);
      } catch {
        setError("Unable to reach verification service. Your draft text is preserved.");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === "saved_finding") {
      if (!selectedAuditId || !selectedFindingId) {
        setError("Select a completed audit and finding first.");
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/workspace/claim-reviews", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: JSON.stringify({
            evidence_mode: "saved_finding",
            claim: trimmedClaim,
            report_text: reportText.trim(),
            originating_audit_id: selectedAuditId,
            finding_id: selectedFindingId,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(body.message || body.error || "Unable to link audit finding.");
          return;
        }
        resetKey();
        router.push(`/workspace/verifications/${encodeURIComponent(body.investigation_id)}`);
      } catch {
        setError("Unable to reach verification service.");
      } finally {
        setBusy(false);
      }
      return;
    }

    // github_checks mode
    const usingConnectedGitHub = githubAvailable && repoConnected && selectedRepoId > 0;
    if (!usingConnectedGitHub) {
      const repoTrimmed = manualRepo.trim();
      const commitTrimmed = manualCommit.trim();
      const checkNameTrimmed = manualCheckName.trim();
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoTrimmed)) {
        setError("Enter a repository in owner/name format (for example org/service-api).");
        return;
      }
      if (!/^[0-9a-f]{40}$/i.test(commitTrimmed)) {
        setError("Enter a full 40-character hexadecimal Git commit SHA.");
        return;
      }
      if (!checkNameTrimmed) {
        setError("Enter the exact CI check run name being recorded.");
        return;
      }
    }

    setBusy(true);
    try {
      let res: Response;
      if (usingConnectedGitHub) {
        res = await fetch("/api/repositories", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: JSON.stringify({
            repo: selectedRepoId,
            ref: gitRef.trim(),
            claim: trimmedClaim,
          }),
        });
      } else {
        res = await fetch("/api/workspace/claim-reviews", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": key,
          },
          body: JSON.stringify({
            evidence_mode: "github_checks",
            claim: trimmedClaim,
            report_text: reportText.trim(),
            repository: manualRepo.trim(),
            commit: manualCommit.trim().toLowerCase(),
            checks: [{ id: 1, name: manualCheckName.trim(), outcome: manualCheckOutcome }],
            total_checks: 1,
          }),
        });
      }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || body.error || "Unable to record CI check evidence.");
        return;
      }
      resetKey();
      router.push(`/workspace/verifications/${encodeURIComponent(body.investigation_id)}`);
    } catch {
      setError("Unable to submit CI check evidence.");
    } finally {
      setBusy(false);
    }
  }

  const ruleSpec = RULE_SPECS[ruleId] || RULE_SPECS["SRC-FLASK-COOKIE"];
  const findingsList = loadedAudit?.findings || [];
  const selectedFinding = findingsList.find((f) => f.id === selectedFindingId) || findingsList[0];

  return (
    <div className="submission-layout">
      <form className="content-panel workspace-entry" onSubmit={submit}>
        <div className="detail-label">One-claim verification</div>
        <h2>Verify a security report or single claim</h2>
        <p>
          Check one specific claim against static source rules, a saved audit
          finding, or recorded CI checks. Outcomes stay explicit:{" "}
          <strong>Supported</strong>, <strong>Contradicted</strong>, or{" "}
          <strong>Insufficient evidence</strong>.
        </p>

        <div className="detail-tabs" role="tablist" aria-label="Evidence source">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "source_check"}
            onClick={() => {
              setMode("source_check");
              setError("");
            }}
          >
            Source predicate check
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "saved_finding"}
            onClick={() => {
              setMode("saved_finding");
              setError("");
            }}
          >
            Saved audit finding
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "github_checks"}
            onClick={() => {
              setMode("github_checks");
              setError("");
            }}
          >
            GitHub check runs
          </button>
        </div>

        <label htmlFor="claim-assertion">
          One claim assertion to verify
          <input
            id="claim-assertion"
            type="text"
            maxLength={1000}
            value={claim}
            onChange={(e) => {
              setClaim(e.target.value);
              resetKey();
            }}
            placeholder="Example: app/config.py explicitly sets SESSION_COOKIE_SECURE = False."
          />
        </label>

        <label htmlFor="report-notes">
          Private report notes · optional (.txt/.md or pasted text up to 20,000 chars)
          <textarea
            id="report-notes"
            rows={4}
            maxLength={20_000}
            value={reportText}
            onChange={(e) => {
              setReportText(e.target.value);
              resetKey();
            }}
            placeholder="Paste advisory notes, reproduction context, or triage report text…"
          />
        </label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center", justifyContent: "space-between" }}>
          <label className="subtle-button" style={{ position: "relative", overflow: "hidden", cursor: "pointer", margin: 0 }}>
            <FileCheck2 size={15} aria-hidden="true" />
            {reportFileName ? `Loaded: ${reportFileName}` : "Load UTF-8 .txt or .md file"}
            <input
              ref={reportFileRef}
              id="report-file-upload"
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="sr-only"
              onChange={(e) => void handleReportFile(e.target.files?.[0] || null)}
            />
          </label>
          <span className="field-hint">
            {reportText.length.toLocaleString()} / 20,000 characters
          </span>
        </div>

        {mode === "source_check" && (
          <div className="claim-mode-panel">
            <label htmlFor="claim-rule">
              Supported rule predicate
              <select
                id="claim-rule"
                value={ruleId}
                onChange={(e) => onRuleChange(e.target.value)}
              >
                {Object.entries(RULE_SPECS).map(([id, spec]) => (
                  <option key={id} value={id}>
                    {spec.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="field-grid">
              <label htmlFor="claim-condition">
                Asserted condition
                <select
                  id="claim-condition"
                  value={condition}
                  onChange={(e) => {
                    setCondition(e.target.value);
                    resetKey();
                  }}
                >
                  {ruleSpec.conditions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label htmlFor="claim-path">
                Repository-relative file path
                <input
                  id="claim-path"
                  type="text"
                  maxLength={300}
                  value={targetPath}
                  onChange={(e) => {
                    setTargetPath(e.target.value);
                    resetKey();
                  }}
                  placeholder="app/config.py"
                />
              </label>
            </div>

            <label htmlFor="claim-archive">Source snapshot (.tar.gz up to 10 MiB)</label>
            <div className="file-drop">
              <Upload size={22} aria-hidden="true" />
              <strong>{archiveFile ? archiveFile.name : "Choose a .tar.gz archive"}</strong>
              <span>
                {archiveFile
                  ? `${(archiveFile.size / 1024).toFixed(1)} KiB`
                  : "Inspected read-only inside offline scanner; deleted cleanly after run."}
              </span>
              <input
                id="claim-archive"
                type="file"
                accept=".tar.gz,.tgz,application/gzip"
                onChange={(e) => {
                  setArchiveFile(e.target.files?.[0] || null);
                  setError("");
                  resetKey();
                }}
              />
            </div>

            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              <span>I own this source or have permission to inspect it.</span>
            </label>
          </div>
        )}

        {mode === "saved_finding" && (
          <div className="claim-mode-panel">
            <label htmlFor="saved-audit-select">
              Completed audit
              <select
                id="saved-audit-select"
                value={selectedAuditId}
                onChange={(e) => {
                  setSelectedAuditId(e.target.value);
                  setSelectedFindingId("");
                  resetKey();
                }}
              >
                <option value="">Select an audit run</option>
                {audits.map((a) => (
                  <option key={a.investigation_id} value={a.investigation_id}>
                    {a.title || a.investigation_id} ({a.investigation_id})
                  </option>
                ))}
                {initialAudit &&
                  !audits.some((a) => a.investigation_id === initialAudit) && (
                    <option value={initialAudit}>{initialAudit}</option>
                  )}
              </select>
            </label>

            {loadingAudit && <p role="status">Loading audit findings…</p>}

            {!loadingAudit && selectedAuditId && loadedAudit && (
              <>
                <label htmlFor="saved-finding-select">
                  Originating finding
                  <select
                    id="saved-finding-select"
                    value={selectedFinding?.id || ""}
                    onChange={(e) => {
                      setSelectedFindingId(e.target.value);
                      resetKey();
                    }}
                  >
                    {findingsList.length === 0 ? (
                      <option value="">No findings recorded in this audit</option>
                    ) : (
                      findingsList.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.id} · [{f.rule_id}] {f.title} ({f.path})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                {selectedFinding && (
                  <div className="notice">
                    <strong>
                      Linked finding: {selectedFinding.id} ({selectedFinding.rule_id})
                    </strong>
                    <p>{selectedFinding.observation}</p>
                    <Link
                      href={`/workspace/audits/${encodeURIComponent(selectedAuditId)}?finding=${encodeURIComponent(selectedFinding.id)}`}
                    >
                      <Link2 size={14} aria-hidden="true" /> Open finding in audit report
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {mode === "github_checks" && (
          <div className="claim-mode-panel">
            {githubAvailable && repoConnected && repos.length > 0 ? (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                  <span className="provenance-chip is-provider">
                    Provider-fetched evidence · GitHub API
                  </span>
                </div>
                <label htmlFor="gh-claim-repo">
                  Connected GitHub repository
                  <select
                    id="gh-claim-repo"
                    value={selectedRepoId || ""}
                    onChange={(e) => {
                      setSelectedRepoId(Number(e.target.value));
                      setGitRef("");
                      resetKey();
                    }}
                  >
                    {repos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.full_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label htmlFor="gh-claim-ref">
                  Branch or commit SHA
                  <input
                    id="gh-claim-ref"
                    type="text"
                    value={gitRef}
                    onChange={(e) => {
                      setGitRef(e.target.value);
                      resetKey();
                    }}
                    placeholder="Default branch"
                  />
                </label>
              </>
            ) : (
              <>
                <div className="inline-warning" role="status">
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <span className="provenance-chip is-user">
                      User-supplied evidence · Not provider-authenticated
                    </span>
                  </div>
                  <p>
                    Manual CI check records preserve what you supply without
                    independent GitHub API verification. Passing checks alone
                    always settle as <strong>Insufficient evidence</strong> and
                    explain which source or runtime evidence is still needed.
                  </p>
                </div>
                <div className="field-grid">
                  <label htmlFor="gh-manual-repo">
                    Repository (owner/name)
                    <input
                      id="gh-manual-repo"
                      type="text"
                      placeholder="owner/repository"
                      value={manualRepo}
                      onChange={(e) => {
                        setManualRepo(e.target.value);
                        resetKey();
                      }}
                    />
                  </label>
                  <label htmlFor="gh-manual-commit">
                    40-character commit SHA
                    <input
                      id="gh-manual-commit"
                      type="text"
                      maxLength={40}
                      placeholder="0123456789abcdef0123456789abcdef01234567"
                      value={manualCommit}
                      onChange={(e) => {
                        setManualCommit(e.target.value);
                        resetKey();
                      }}
                    />
                  </label>
                </div>
                <div className="field-grid">
                  <label htmlFor="gh-check-name">
                    Check run name
                    <input
                      id="gh-check-name"
                      type="text"
                      placeholder="e.g. ci / unit-tests"
                      value={manualCheckName}
                      onChange={(e) => {
                        setManualCheckName(e.target.value);
                        resetKey();
                      }}
                    />
                  </label>
                  <label htmlFor="gh-check-outcome">
                    Check outcome
                    <select
                      id="gh-check-outcome"
                      value={manualCheckOutcome}
                      onChange={(e) => {
                        setManualCheckOutcome(e.target.value);
                        resetKey();
                      }}
                    >
                      <option value="success">success</option>
                      <option value="failure">failure</option>
                      <option value="neutral">neutral</option>
                    </select>
                  </label>
                </div>
              </>
            )}
          </div>
        )}

        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}

        <div className="form-actions">
          <button type="submit" className="button primary-button" disabled={busy}>
            <CheckCircle2 size={17} aria-hidden="true" />
            {busy ? "Evaluating claim…" : "Verify claim"}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
      </form>

      <aside className="submission-aside">
        <h2>How verdicts work</h2>
        <ul>
          <li>
            <strong>Supported:</strong> Deterministic check directly observed the
            asserted condition in the specified file.
          </li>
          <li>
            <strong>Contradicted:</strong> Complete AST inspection observed only the
            explicit safe opposite literal across that file.
          </li>
          <li>
            <strong>Insufficient evidence:</strong> Syntax failure, spread/dynamic
            expression, conflicting branches, missing file, or green CI checks alone.
          </li>
        </ul>
        {!isLocal && (
          <p className="field-hint">
            Uses 1 run unit. Saved reports remain readable for 30 days.
          </p>
        )}
      </aside>
    </div>
  );
}
