"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileArchive,
  GitBranch,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useRemote } from "@/lib/use-remote";
import { safeRandomUUID } from "@/lib/reports";
const exampleReport =
  "Investigate command injection in the Northstar Diagnostics API. The GET /api/v1/diagnostics/resolve endpoint accepts a host parameter which may be interpolated into a shell command. Inspect the supplied source, identify the actual route, and test whether harmless marker evidence can reproduce the claim. Distinguish a negative result from a setup failure.";

type AuthorizedRepo = {
  id: number;
  full_name: string;
  default_branch: string;
};

const stopRepoPolling = () => true;

function ConnectedRepoPicker({
  githubAvailable,
  selectedId,
  refValue,
  onSelectRepo,
  onChangeRef,
}: {
  githubAvailable: boolean;
  selectedId: number;
  refValue: string;
  onSelectRepo: (repo: AuthorizedRepo | null) => void;
  onChangeRef: (value: string) => void;
}) {
  const { data, error, loading, reload } = useRemote<{
    connected: boolean;
    install: string | null;
    repositories: AuthorizedRepo[];
  }>("/api/repositories", 15000, stopRepoPolling);

  const selectedRepo = data?.repositories.find((r) => r.id === selectedId) || null;

  return (
    <div className="github-fields">
      {loading && !data && <p role="status">Loading connected repositories…</p>}
      {error && (
        <p role="alert" className="form-error">
          {error}{" "}
          <button type="button" className="text-button" onClick={reload}>
            Retry
          </button>
        </p>
      )}
      {githubAvailable && ((data && !data.connected) || error) && (
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", marginBlock: "8px" }}>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="subtle-button" href="/api/auth/github?link=1">
            Connect GitHub
          </a>
          <span className="field-hint">
            Authorize Cairn’s GitHub App to select private or organization repositories.
          </span>
        </div>
      )}
      {!githubAvailable && !data?.connected && (
        <p className="field-hint">
          GitHub App access is not configured on this deployment.
        </p>
      )}
      {data?.connected && (
        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap", marginBottom: "10px" }}>
          <button
            type="button"
            className="subtle-button"
            disabled={loading}
            onClick={reload}
          >
            <RefreshCw size={14} />
            Refresh repositories
          </button>
          {data.install && (
            <a href={data.install} className="text-button">
              Manage repository access on GitHub
            </a>
          )}
        </div>
      )}
      {data?.connected && !data.repositories.length && (
        <p className="field-hint">
          No repositories are available in this GitHub App installation yet.
          Grant access to one or more repositories on GitHub, then refresh.
        </p>
      )}
      {data?.connected && !!data.repositories.length && (
        <>
          <label htmlFor="connected-repo">Authorized repository</label>
          <select
            id="connected-repo"
            value={selectedId || ""}
            onChange={(e) => {
              const id = Number(e.target.value);
              const repo = data.repositories.find((r) => r.id === id) || null;
              onSelectRepo(repo);
              onChangeRef("");
            }}
          >
            <option value="">Select a repository</option>
            {data.repositories.map((repo) => (
              <option key={repo.id} value={repo.id}>
                {repo.full_name}
              </option>
            ))}
          </select>
          <label htmlFor="connected-ref">Branch, tag, or commit · optional</label>
          <input
            id="connected-ref"
            placeholder={selectedRepo?.default_branch || "Default branch"}
            value={refValue}
            onChange={(e) => onChangeRef(e.target.value)}
            maxLength={200}
          />
        </>
      )}
      <p className="field-hint">
        Cairn resolves the selected branch or tag to its exact 40-character
        commit SHA, downloads up to 10 MiB into the control plane, and launches
        the investigation inside an isolated Celesto guest.
      </p>
    </div>
  );
}

export function NewInvestigation({
  isLocal = false,
  githubAvailable = false,
}: {
  isLocal?: boolean;
  githubAvailable?: boolean;
} = {}) {
  const router = useRouter();
  const [sourceType, setSourceType] = useState("upload");
  const [githubUrl, setGithubUrl] = useState("");
  const [githubRef, setGithubRef] = useState("");
  const [connectedRepo, setConnectedRepo] = useState<AuthorizedRepo | null>(null);
  const [connectedRef, setConnectedRef] = useState("");
  const submissionKey = useRef("");
  const [step, setStep] = useState(0);
  const [report, setReport] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [runtime, setRuntime] = useState("python");
  const [subject, setSubject] = useState("http_app");
  const [argv, setArgv] = useState('["python3", "app.py"]');
  const [port, setPort] = useState("");
  const [directory, setDirectory] = useState(".");
  const [mode, setMode] = useState("controlled_network");
  const [scripts, setScripts] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  function manifest() {
    const parsedPort = port.trim() ? Number(port) : null;
    if (
      subject === "http_app" &&
      parsedPort !== null &&
      (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535)
    )
      throw new Error("HTTP port must be an integer from 1 to 65535.");
    const args: unknown = JSON.parse(argv);
    if (
      !Array.isArray(args) ||
      !args.length ||
      args.length > 32 ||
      args.some(
        (x) =>
          typeof x !== "string" || !x || x.length > 1024 || x.includes("\0"),
      )
    )
      throw new Error(
        "Arguments must be a JSON array of 1–32 nonempty strings.",
      );
    if (
      directory.startsWith("/") ||
      directory.includes("\\") ||
      directory.split("/").includes("..")
    )
      throw new Error("Use a relative working directory inside the archive.");
    return {
      subject_type: subject,
      runtime,
      [subject === "http_app" ? "start_argv" : "test_argv"]: args,
      ...(subject === "http_app" && parsedPort !== null ? { port: parsedPort } : {}),
      working_directory: directory || ".",
      dependency_mode: mode,
      allow_network_during_install: mode === "controlled_network",
      allow_install_scripts: scripts,
    };
  }
  function next() {
    setError("");
    try {
      if (
        step === 0 &&
        ((sourceType === "upload" &&
          (!file ||
            !/\.(tar\.gz|tgz)$/i.test(file.name) ||
            file.size === 0 ||
            file.size > 10 * 1024 * 1024)) ||
          (sourceType === "github" &&
            !/^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/.test(githubUrl)) ||
          (sourceType === "github_app" && !connectedRepo) ||
          !report.trim() ||
          report.length > 20_000)
      )
        throw new Error(
          sourceType === "github_app"
            ? "Select an authorized repository and enter a vulnerability report."
            : "Choose a nonempty source archive up to 10 MiB and enter a report.",
        );
      if (step === 1) manifest();
      setStep(step + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the required fields.");
    }
  }
  async function example() {
    setError("");
    setBusy(true);
    try {
      const r = await fetch("/examples/northstar.tar.gz");
      if (!r.ok) throw new Error();
      setSourceType("upload");
      setFile(new File([await r.blob()], "northstar.tar.gz"));
      setReport(exampleReport);
      setRuntime("python");
      setSubject("http_app");
      setDirectory(".");
      setMode("offline");

      setArgv('["python3", "app.py"]');
      setPort("");
    } catch {
      setError(
        "The example archive could not be loaded. Choose your own source archive.",
      );
    } finally { setBusy(false); }
  }
  async function submit() {
    if (
      busy ||
      !confirmed ||
      (sourceType === "upload" && !file) ||
      (sourceType === "github_app" && !connectedRepo) ||
      uncertain
    )
      return;
    setError("");
    setBusy(true);
    try {
      if (!submissionKey.current) submissionKey.current = safeRandomUUID();
      let response: Response;
      if (sourceType === "github_app" && connectedRepo) {
        response = await fetch("/api/repositories/investigate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": submissionKey.current,
          },
          body: JSON.stringify({
            repo: connectedRepo.id,
            ref: connectedRef,
            report,
            manifest: manifest(),
          }),
        });
      } else {
        const form = new FormData();
        if (sourceType === "upload" && file) form.set("source", file);
        else {
          form.set("github_url", githubUrl);
          form.set("github_ref", githubRef);
        }
        form.set("report", report);
        form.set("manifest", JSON.stringify(manifest()));
        response = await fetch("/api/workspace/investigations", {
          method: "POST",
          headers: { "Idempotency-Key": submissionKey.current },
          body: form,
        });
      }
      const data = await response.json().catch(() => {
        setUncertain(true);
        throw new Error(
          "The submission outcome is unknown. Check investigations before submitting again.",
        );
      });
      if (!response.ok) {
        if (
          response.status >= 500 ||
          data.error?.includes("outcome is unknown")
        )
          setUncertain(true);
        throw new Error(
          data.error || "The investigation could not be submitted.",
        );
      }
      if (!/^inv-[a-zA-Z0-9-]{1,100}$/.test(data.investigation_id)) {
        setUncertain(true);
        throw new Error(
          "The service returned an unexpected acknowledgment. Check the investigation list before submitting again.",
        );
      }
      router.push(`/workspace/verifications/${data.investigation_id}`);
    } catch (e) {
      if (e instanceof TypeError) setUncertain(true);
      setError(
        e instanceof Error
          ? e.message
          : "Submission interrupted. Check the investigation list.",
      );
      setBusy(false);
    }
  }
  const steps = ["Report & source", "Runtime", "Review & launch"];
  const sourceLabel =
    sourceType === "github_app"
      ? connectedRepo?.full_name || "Connected repository"
      : sourceType === "github"
        ? githubUrl || "Public repository"
        : file?.name || "Source archive";
  return (
    <div className="lv-layout">
      <div className="lv-main">
        <ol className="lv-steps" aria-label="Verification steps">
          {steps.map((label, index) => (
            <li
              key={label}
              className={index === step ? "is-current" : index < step ? "is-done" : ""}
              aria-current={index === step ? "step" : undefined}
            >
              <span className="lv-step-num" aria-hidden="true">
                {index < step ? <Check size={13} /> : `0${index + 1}`}
              </span>
              <span className="lv-step-label">{label}</span>
            </li>
          ))}
        </ol>

        <section className="lv-card" aria-labelledby="lv-step-title">
          {step === 0 && (
            <>
              <div className="lv-card-head">
                <div>
                  <p className="lv-eyebrow">Step 01</p>
                  <h2 id="lv-step-title">What should Cairn reproduce?</h2>
                </div>
                <button type="button" className="lv-example" disabled={busy} onClick={example}>
                  <FileArchive size={16} aria-hidden="true" />
                  <span>
                    <strong>Load the Northstar example</strong>
                    <small>Command injection · Python · owned sample</small>
                  </span>
                </button>
              </div>

              <div className="lv-field">
                <label htmlFor="claim">Vulnerability report</label>
                <textarea
                  id="claim"
                  rows={8}
                  maxLength={20_000}
                  value={report}
                  onChange={(e) => setReport(e.target.value)}
                  placeholder="Describe the suspected behavior, the affected route or package, and the conditions needed to reproduce it."
                />
                <span className="lv-hint lv-count">{report.length.toLocaleString()} / 20,000</span>
              </div>

              <div className="lv-field">
                <span className="lv-label" id="source-type-label">Source</span>
                <div className="lv-segment" role="radiogroup" aria-labelledby="source-type-label">
                  {[
                    { id: "upload", label: "Upload archive", icon: Upload },
                    ...(!isLocal ? [{ id: "github_app", label: "Connected GitHub", icon: GitBranch }] : []),
                    { id: "github", label: "Public GitHub URL", icon: GitBranch },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={sourceType === opt.id}
                        onClick={() => setSourceType(opt.id)}
                      >
                        <Icon size={15} aria-hidden="true" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {sourceType === "github_app" ? (
                <ConnectedRepoPicker
                  githubAvailable={githubAvailable}
                  selectedId={connectedRepo?.id || 0}
                  refValue={connectedRef}
                  onSelectRepo={setConnectedRepo}
                  onChangeRef={setConnectedRef}
                />
              ) : sourceType === "github" ? (
                <div className="lv-grid-2">
                  <div className="lv-field">
                    <label htmlFor="github-url">Public repository URL</label>
                    <input
                      id="github-url"
                      type="url"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/owner/repository"
                    />
                  </div>
                  <div className="lv-field">
                    <label htmlFor="github-ref">Branch, tag, or commit · optional</label>
                    <input
                      id="github-ref"
                      placeholder="Default branch"
                      value={githubRef}
                      onChange={(e) => setGithubRef(e.target.value)}
                      maxLength={200}
                    />
                  </div>
                  <p className="lv-hint lv-span">
                    Import limit 10 MiB compressed. Pin a commit for a reproducible run.
                  </p>
                </div>
              ) : (
                <label className={`lv-drop ${file ? "has-file" : ""}`} htmlFor="source">
                  <span className="lv-drop-icon" aria-hidden="true">
                    {file ? <Check size={18} /> : <Upload size={18} />}
                  </span>
                  <span className="lv-drop-copy">
                    <strong>{file ? file.name : "Choose a .tar.gz source archive"}</strong>
                    <small>
                      {file
                        ? `${(file.size / 1024).toFixed(1)} KiB · ready to stage`
                        : "Up to 10 MiB. Leave out credentials and private keys."}
                    </small>
                  </span>
                  <span className="lv-drop-action">{file ? "Replace" : "Browse"}</span>
                  <input
                    id="source"
                    type="file"
                    className="sr-only"
                    accept=".tar.gz,.tgz,application/gzip"
                    onChange={(e) => {
                      setFile(e.target.files?.[0] || null);
                      setError("");
                    }}
                  />
                </label>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <div className="lv-card-head">
                <div>
                  <p className="lv-eyebrow">Step 02</p>
                  <h2 id="lv-step-title">How does the application run?</h2>
                </div>
              </div>
              <div className="lv-grid-2">
                <div className="lv-field">
                  <label htmlFor="lv-runtime">Runtime</label>
                  <select id="lv-runtime" value={runtime} onChange={(e) => setRuntime(e.target.value)}>
                    <option value="python">Python</option>
                    <option value="node">Node.js</option>
                    <option value="go">Go</option>
                  </select>
                </div>
                <div className="lv-field">
                  <label htmlFor="lv-subject">Subject type</label>
                  <select id="lv-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
                    <option value="http_app">HTTP application</option>
                    <option value="package_harness">Package test harness</option>
                  </select>
                </div>
              </div>
              <div className="lv-field">
                <label htmlFor="argv">
                  {subject === "http_app" ? "Start command" : "Test command"} · JSON array
                </label>
                <textarea
                  id="argv"
                  className="lv-code"
                  rows={2}
                  value={argv}
                  onChange={(e) => setArgv(e.target.value)}
                  spellCheck={false}
                />
                <span className="lv-hint">
                  Arguments are passed separately, never through a shell. The HTTP port is
                  discovered from the guest&apos;s listening sockets.
                </span>
              </div>
              <div className="lv-grid-2">
                <div className="lv-field">
                  <label htmlFor="lv-dir">Working directory</label>
                  <input id="lv-dir" value={directory} onChange={(e) => setDirectory(e.target.value)} maxLength={200} />
                </div>
                <div className="lv-field">
                  <label htmlFor="lv-deps">Dependencies</label>
                  <select id="lv-deps" value={mode} onChange={(e) => setMode(e.target.value)}>
                    <option value="controlled_network">Open network for the whole run · no registry limit</option>
                    <option value="offline">Network off for the whole run · no downloads</option>
                    <option value="prebuilt">Prebuilt image · no installs · network off for the whole run</option>
                  </select>
                </div>
              </div>
              {subject === "http_app" && (
                <details className="lv-disclosure">
                  <summary>Port override · auto-detected by default</summary>
                  <div className="lv-field">
                    <label htmlFor="lv-port">HTTP port</label>
                    <input
                      id="lv-port"
                      type="number"
                      min={1}
                      max={65535}
                      placeholder="Leave blank for automatic discovery"
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                    />
                    <span className="lv-hint">
                      Cairn reads /proc/net/tcp inside the guest. Set this only when the app
                      listens on several ports.
                    </span>
                  </div>
                </details>
              )}
              <label className="checkbox-label">
                <input type="checkbox" checked={scripts} onChange={(e) => setScripts(e.target.checked)} />
                Allow package installation scripts inside the sandbox
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <div className="lv-card-head">
                <div>
                  <p className="lv-eyebrow">Step 03</p>
                  <h2 id="lv-step-title">Ready to launch</h2>
                </div>
              </div>
              <dl className="lv-summary">
                <div>
                  <dt>Source</dt>
                  <dd>
                    <span className="lv-summary-main">{sourceLabel}</span>
                    <span className="lv-summary-sub">
                      {sourceType === "github_app"
                        ? connectedRef || connectedRepo?.default_branch || "Default branch"
                        : sourceType === "github"
                          ? githubRef || "Default branch"
                          : `${((file?.size || 0) / 1024).toFixed(1)} KiB archive`}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Runtime</dt>
                  <dd>
                    <span className="lv-summary-main">
                      {runtime} · {subject === "http_app" ? "HTTP application" : "Package harness"}
                    </span>
                    <span className="lv-summary-sub lv-mono">{argv}</span>
                  </dd>
                </div>
                <div>
                  <dt>Isolation</dt>
                  <dd>
                    <span className="lv-summary-main">Celesto Firecracker microVM</span>
                    <span className="lv-summary-sub">{mode === "controlled_network" ? "Network open for the whole run" : "Network off for the whole run"} · guest deleted after the run</span>
                  </dd>
                </div>
              </dl>
              <div className="lv-field">
                <span className="lv-label">Report</span>
                <p className="lv-report">{report}</p>
              </div>
              <details className="lv-disclosure">
                <summary>Runtime manifest</summary>
                <pre className="lv-pre">{JSON.stringify(manifest(), null, 2)}</pre>
              </details>
              <label className="checkbox-label">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                I own this source or have permission to investigate it.
              </label>
              <p className="lv-hint">
                {isLocal
                  ? "Source archives are removed after sandbox execution. Reports stay available for 30 days."
                  : "This run uses one investigation from your allowance. Source archives are removed after execution."}
              </p>
            </>
          )}

          {error && (
            <div className="inline-alert" role="alert">
              <p>{error}</p>
              {uncertain && (
                <p>
                  Don&apos;t submit again until you&apos;ve checked whether the job was accepted.{" "}
                  <Link href="/workspace">Check investigations</Link>
                </p>
              )}
            </div>
          )}

          <div className="lv-actions">
            {step > 0 ? (
              <button
                type="button"
                className="subtle-button"
                disabled={busy || uncertain}
                onClick={() => {
                  setStep(step - 1);
                  setError("");
                }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Back
              </button>
            ) : <span />}
            {step < 2 ? (
              <button type="button" className="button primary-button" disabled={busy} onClick={next}>
                Continue
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="button primary-button"
                disabled={!confirmed || busy || uncertain}
                onClick={submit}
              >
                {busy ? "Launching once…" : "Launch verification"}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </section>
      </div>

      <aside className="lv-aside" aria-label="How a live verification works">
        <p className="lv-eyebrow">Inside the chamber</p>
        <h2>What happens after launch</h2>
        <ol className="lv-flow">
          <li><strong>Sandbox boot</strong><span>A fresh Celesto Firecracker guest starts. Its network setting is fixed for the whole run.</span></li>
          <li><strong>Dependencies</strong><span>The archive is staged and packages are installed under your policy.</span></li>
          <li><strong>Application</strong><span>The app starts on guest loopback; its port is discovered automatically.</span></li>
          <li><strong>Claim review</strong><span>The agent inspects source and replays the claim with a harmless marker.</span></li>
          <li><strong>Independent check</strong><span>The control plane sends a fresh token to confirm the marker, then deletes the guest.</span></li>
        </ol>
        <Link className="lv-aside-link" href="/examples/northstar-vulnerable">
          See a completed verification <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </aside>
    </div>
  );
}
