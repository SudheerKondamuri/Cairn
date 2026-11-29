# Cairn

Evidence-first application security workspace combining deterministic static
application audits, one-claim verification, and optional isolated Celesto CWE-78
reproduction. A cairn is a marker left behind as proof that a path was actually
checked; Cairn applies that discipline to AppSec triage.

---

## Unified Full-Stack Application

Cairn runs as an integrated full-stack product via Docker Compose (`cairn-web`,
`cairn-api`, PostgreSQL 16 `cairn-ledger`, isolated non-root zero-egress
`static-scanner`, `audit-worker`, retention `maintenance`, and optional `worker`
for Celesto microVMs):

```text
                                  Browser / Operator
                                          |
                                          | http://localhost:3000
                                          v
      +-----------------------------------------------------------------------+
      |  cairn-web (Next.js 16 / React 19)                                    |
      |  * Public Evidence Room: Northstar cases & sanitized static audit     |
      |  * Workspace Tools: Verify a report & Audit an application            |
      |  * Revision Desk: Finding triage, revision diff, scoped Q&A, exports  |
      +-----------------------------------+-----------------------------------+
                                          |
                                          | http://api:8080 (internal proxy)
                                          v
      +-----------------------------------------------------------------------+
      |  cairn-api (Flask / Gunicorn Control Plane)                           |
      |  * Owner-isolated sessions, revocations, exports & deletion receipts  |
      |  * Bounded multipart/GitHub SHA snapshot ingestion & redaction        |
      |  * Deterministic comparison, triage concurrency & OSV cache adapter   |
      +-----------------+-----------------------------------+-----------------+
                        |                                   |
                        v                                   v
      +-----------------------------------+   +-------------------------------+
      |  cairn-ledger (PostgreSQL 16)     |   |  audit-worker + static-scanner|
      |  * ACID jobs, findings, triage    |   |  * UID 10001, cap_drop=ALL    |
      |  * Immutable redacted shares      |   |  * network_mode=none, RO root |
      |  * Dated OSV cache & comparisons  |   |  * Parses source purely as data|
      +-----------------------------------+   +-------------------------------+
```

---

## Local workspace

Configure a private environment file using [.env.example](.env.example). Set a random service key, a database password and its matching connection URL. For a single-owner local showcase set `CAIRN_ACCESS_MODE=local`. Hosted mode supports email/password and optional GitHub and Google OAuth. Both web and API ports bind to loopback.

```sh
docker compose up --build -d
```

Open [the workspace](http://localhost:3000/workspace), [the recorded examples](http://localhost:3000/examples), [the usage guide](http://localhost:3000/guide), or [API readiness](http://localhost:8080/ready). Both primary workspace workflows (**Audit an application** across 6 deterministic rules and **Verify a report** with `Supported` / `Contradicted` / `Insufficient evidence` verdicts) run completely offline inside the non-root `static-scanner` service without external model or cloud keys. Reports support finding triage with optimistic concurrency, same-project revision comparison, JSON/Markdown/PDF exports, immutable redacted sharing links, private Q&A, and workspace data export/deletion.

The [workspace release guide](docs/WORKSPACE_RELEASE.md) covers provider registration, supported rules, model privacy, retention, backups and rollback.

### Running the Live Celesto Worker
To process queued investigations on real Celesto Cloud microVMs:

```bash
docker compose --profile worker up --build -d
```

The worker connects to PostgreSQL, picks up queued jobs, and orchestrates live Firecracker microVMs using the configured Celesto and LLM credentials.

---

## Problem Statement

AppSec engineers and security teams frequently receive free-text reports claiming that an application executes attacker-controlled operating-system commands (CWE-78). Before opening an engineering ticket, they need to know:
1. Whether the claim is real;
2. Whether the reporter tested the wrong route or parameter; and
3. Whether a failed reproduction attempt means the code is "patched" or merely that the test environment was misconfigured.

Cairn accepts a report and the subject source code or package, investigates strictly within the CWE-78 command-injection class inside an isolated Celesto microVM, and outputs `verified`, `not_reproduced`, or `inconclusive` alongside a structured request recipe, source hash, independent marker check, and attempt trace.

The repository includes two intentionally tiny test patterns with vulnerable and patched variants:

| Pattern | Route and input | Vulnerable behavior | Patched behavior |
| --- | --- | --- | --- |
| **A** | `/diagnose?host=...` | `shell=True` composition | validation + argument vector |
| **B** | `/convert?filename=...` | `os.system` composition | validation + `shutil.copy` |

The fixtures use Python's standard library HTTP server so they run cleanly in an air-gapped guest with outbound networking disabled.

---

## Live Demo Subject

The walkthrough and recorded evidence use `demo-subject/`, a self-owned Northstar Operations Diagnostics API:
- **Realistic Service Context**: Contains health, recent-job, and operator diagnostics endpoints (`GET /api/v1/diagnostics/resolve?host=...`).
- **`demo-subject/` (Vulnerable)**: Implements diagnostics with unsanitized shell execution, returning `verified` when Cairn triggers proof-of-execution tokens.
- **`demo-subject-patched/` (Patched)**: Implements argv-based subprocess execution with `shell=False`, returning `not_reproduced` after thorough fuzzing.

Both recorded cases are available for interactive inspection in the public evidence room at `http://localhost:3000/#investigation`.

---

## Why Celesto MicroVMs Are Essential

Testing untrusted security reports and exploit payloads in standard Docker containers or via host `subprocess.run()` is unsafe:
1. **Host & Container Escape Risk**: Exploit strings could execute on the host or attack the local network.
2. **Pollution & State Bleed**: Repeated exploit attempts corrupt the host filesystem, process tree, and environment variables.

Celesto provides microVM sandboxes with hardware-level boundary isolation:

### 1. Air-Gapped Network Policy
Each live guest is configured with an outbound network policy of `off` before boot. The subject application, HTTP probes, and marker verification oracle operate exclusively over the loopback interface (`127.0.0.1`). If the Celesto SDK cannot enforce network containment, Cairn fails closed rather than booting an open guest.

### 2. State-Preserving Fault Recovery
Under transient network or execution faults during active probing, Cairn applies a `resume` policy:
- Stops and restarts the *same persistent guest*;
- Verifies workspace integrity and source hashes;
- Flushes marker directories; and
- Retries the probe with a fresh cryptographic token.
This preserves expensive dependency setup without entering an unbounded retry loop. Every path ends with an explicit deletion.

### 3. Independent Verification Oracle
The AI agent proposes when it believes an injection occurred, but **the agent never writes the final verdict**. Upon receiving a proposal, the trusted control plane issues an independent request using a fresh cryptographic marker token unknown to the model. Disagreements automatically downgrade the verdict to `inconclusive`.

---

## Control-Plane API Reference

The Flask control plane serves both programmatic API clients and web application proxying:

```text
GET  /health
  -> 200 {"status":"ok"}

GET  /ready
  -> 200 {"status":"ready"} when PostgreSQL is reachable;
     503 {"status":"not_ready", ...} otherwise

GET  /api/runs (service key required for all /api routes on the Flask service)
  -> 200 JSON array of seeded and executed runs

POST /api/runs
  -> 201 with run_id, sandbox_name, problem_id, state, execution_target=celesto_sandbox

POST /api/investigations (multipart form: source archive, report, manifest)
  -> 202 with investigation_id and status=queued

GET  /api/investigations
  -> 200 Paginated investigation history with status filters

GET  /api/investigations/<id>
  -> 200 Status (queued/running/completed/failed) and full structured evidence report
```

---

## Evaluation Evidence & Measured Results

The benchmark matrix (`cases/evaluation_matrix.json`) tests two patterns across vulnerable and patched variants, subjected to 5 distinct report-quality variations (20 total runs).

### Retained Evidence Files
- **MicroVM Network Isolation Probe**: `reports/evidence/network_policy_probe.log` (verifies loopback enforcement and external egress block)
- **Containment Test**: `reports/containment.json` (verifies prompt injection cannot escape the bounded tool loop or perform external curl)
- **Fault Recovery & Resilience Audit**: `reports/failure_policy.json` and `reports/failure_trace.jsonl`
- **20-Run Benchmark Matrix**: `reports/reliability.json` and `reports/postmortem.md`

### Measured Metrics
- **Infrastructure Reliability**: 18/20 successes (90.0%)
- **Wall-clock Duration**: Median 68.6s, p90 82.2s
- **Boot-to-Ready Time**: Median 9.1s
- **Runtime Cost**: Total $0.005299 ($0.015/hr Celesto rate)
- **Verdict quality**: TP=8, FP=0, FN=1, TN=9. Runs without a scored verdict: 2. Completed controller fallback runs: 18.

---

## Verification & Testing

Verify that all local tests, frontend checks, and evidence contracts pass:

```bash
# 1. Run backend test suites against disposable PostgreSQL (phases 0-6)
CAIRN_TEST_DATABASE_URL="postgresql://postgres@127.0.0.1:5432/postgres" PYTHONPATH=. .venv/bin/python -m pytest -q tests/

# 2. Validate retained evidence files
python scripts/validate_reports.py --live

# 3. Verify frontend lint, types, standalone build, and Playwright E2E suite
cd frontend && npm run lint && npx tsc --noEmit && npm run build -- --webpack && PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/google/chrome/chrome npm run test:e2e
```

---

## Live Celesto Cloud Workflow

To run live investigations against Celesto Cloud from the CLI:

```bash
# Set your environment file containing CELESTO_API_KEY and LLM credentials
export CAIRN_ENV_FILE=/var/tmp/cairn.env

# Run verification probes and live evaluations
python3 scripts/gate0.py               # MicroVM network isolation probe
python3 scripts/run_one.py a-v-stale   # Single benchmark case execution
python3 scripts/run_containment.py     # Prompt-injection containment verification
python3 scripts/run_step7_failure.py   # State-preserving fault recovery audit
python3 scripts/run_evals.py           # 20-case evaluation benchmark
python3 scripts/validate_reports.py --live
```

---

## Repository Map

```text
frontend/            Next.js 16 Web UI: Landing page, evidence explorer, and /workspace
api/                 Flask REST control plane, rate-limiting security guards, and PostgreSQL repository
core/                Bounded agent loop, tool schemas, Celesto microVM adapter, and report generator
guest/               Fixed containment helpers mounted into the Celesto guest
fixtures/            Intentional standard-library vulnerable and patched test applications
demo-subject/        Northstar Operations Diagnostics API (vulnerable comparison)
demo-subject-patched/ Northstar Operations Diagnostics API (patched remediation)
migrations/          PostgreSQL ledger schema definitions
seeds/               Initial database seeds for runs and trial accounts
cases/               The 20-case evaluation matrix specification
reports/             Structured audit evidence, logs, and generated investigation post-mortems
scripts/             Worker daemon, evaluation runners, isolation probe, and validation tools
```

---

## Responsible Disclosure & Use

The vulnerable fixtures and Northstar demo subjects are intentionally insecure and must stay disposable and isolated within the Celesto microVM. Cairn is strictly intended for testing authorized source code and verifying reported claims on self-owned systems.
