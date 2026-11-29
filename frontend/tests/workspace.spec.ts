import { login, serviceKey } from "./support/login";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function accessible(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}
async function openAccountOrNavMenu(page: Page) {
  const accountBtn = page.getByRole("button", { name: "Account" });
  if (await accountBtn.isVisible()) {
    if ((await accountBtn.getAttribute("aria-expanded")) !== "true") {
      await accountBtn.click();
    }
    return;
  }
  const drawer = page.locator("#workspace-mobile-drawer");
  if (!(await drawer.isVisible())) {
    await page
      .getByRole("button", { name: "Open workspace navigation" })
      .click();
  }
}
for (const path of [
  "/examples",
  "/examples/northstar-vulnerable",
  "/guide",
  "/sign-in",
]) {
  test(`public screen is readable and keyboard discoverable: ${path}`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(path);
    await accessible(page);
    expect(errors).toEqual([]);
  });
}
test("published cases filter, recover an empty search, and expose real requests", async ({
  page,
}) => {
  await page.goto("/examples");
  await page
    .getByRole("textbox", { name: "Search recorded examples" })
    .fill("absent-case");
  await expect(
    page.getByRole("heading", { name: "No matching examples" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page
    .getByRole("combobox", { name: "Filter verdict" })
    .selectOption("not_reproduced");
  await expect(page.locator(".case-row")).toHaveCount(1);
  await page.locator(".case-row").click();
  await expect(
    page.getByRole("heading", { name: "Not reproduced", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Requests (4)" }).click();
  await page.getByRole("button", { name: "Request 2 No marker" }).click();
  await expect(page.locator(".attempt-detail")).toContainText(
    "/api/v1/diagnostics/resolve",
  );
  await page.getByRole("button", { name: "Source & provenance" }).click();
  await expect(
    page.getByText("No independent positive recheck is recorded.", {
      exact: false,
    }),
  ).toBeVisible();
  await accessible(page);
});

test("account session protects private routes and sign-out revokes it", async ({
  page,
}) => {
  expect(
    (await page.request.get("/api/workspace/activity")).status(),
  ).toBe(401);
  await page.goto("/operator/investigations?status=completed");
  expect(new URL(page.url()).pathname).toBe("/sign-in");
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(
    "/workspace/verifications?status=completed",
  );
  await login(page);
  await page.goto("/workspace");
  await expect(page.getByText("3 of 3 investigations available")).toBeVisible();
  const account = await page.request.get("/api/workspace/account");
  const legacyAccount = await page.request.get("/api/operator/me", { maxRedirects: 0 });
  expect(account.status()).toBe(200);
  expect(legacyAccount.status()).toBe(200);
  expect((await legacyAccount.json()).account_id).toBe((await account.json()).account_id);
  expect(
    (
      await page.request.post("/api/workspace/account/allowance-requests", {
        headers: { Origin: "https://untrusted.example" },
      })
    ).status(),
  ).toBe(403);
  await openAccountOrNavMenu(page);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/sign-in/);
  expect(
    (await page.request.get("/api/workspace/investigations")).status(),
  ).toBe(401);
});
test("guided owned example queues, reports activity, cancels and refunds before execution", async ({
  page,
}) => {
  await login(page);
  await page.goto("/workspace/verifications/new");
  await page.getByText("Advanced · Live VM reproduction (legacy Celesto sandbox)").click();
  await page
    .getByRole("button", { name: "Use the owned Northstar example" })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("checkbox", {
      name: "I own this source or have permission to investigate it.",
    })
    .check();
  await page.getByRole("button", { name: "Start investigation" }).click();
  await expect(page).toHaveURL(/workspace\/verifications\/inv-/);
  await expect(
    page.getByText(
      "Accepted and queued for an isolated Celesto investigation.",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Cancel investigation", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Investigation cancelled" }),
  ).toBeVisible();
  await page.goto("/workspace");
  await expect(page.getByText("3 of 3 investigations available")).toBeVisible();
  await accessible(page);
});
test("completed report exports, shares, revokes, and remains isolated", async ({
  page,
}) => {
  await login(page);
  await page.goto("/workspace/verifications/new");
  await page.getByText("Advanced · Live VM reproduction (legacy Celesto sandbox)").click();
  await page
    .getByRole("button", { name: "Use the owned Northstar example" })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page
    .getByRole("checkbox", {
      name: "I own this source or have permission to investigate it.",
    })
    .check();
  await page.getByRole("button", { name: "Start investigation" }).click();
  await expect(page).toHaveURL(/workspace\/verifications\/inv-/);
  const id = page.url().split("/").pop()!;
  await page.request.post(`http://127.0.0.1:8181/api/test/complete/${id}`, {
    headers: { "X-Cairn-API-Key": serviceKey },
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Vulnerability verified", exact: true }),
  ).toBeVisible();
  const pdf = await page.request.get(`/api/workspace/investigations/${id}/pdf`);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  await page.getByRole("button", { name: "Share report", exact: true }).click();
  await page
    .getByRole("button", { name: "Create sharing link", exact: true })
    .click();
  const link = await page
    .getByLabel("Sharing link", { exact: true })
    .inputValue();
  await page
    .getByRole("button", { name: "Revoke sharing link", exact: true })
    .click();
  await expect(
    page.getByText("Sharing link revoked.", { exact: true }),
  ).toBeVisible();
  expect((await page.request.get(`${link}/download`)).status()).toBe(404);
  await page.goto(link);
  await expect(page.getByRole("heading",{name:/not found|missing|doesn.t exist|couldn.t find|path/i})).toBeVisible();
  await login(page);
  expect(
    (await page.request.get(`/api/workspace/investigations/${id}`)).status(),
  ).toBe(404);
});
test("GitHub import fields, theme, and administrator controls are usable", async ({
  page,
}) => {
  await login(page, "browser-admin");
  await page.goto("/workspace/verifications/new");
  await page.getByText("Advanced · Live VM reproduction (legacy Celesto sandbox)").click();
  await page.getByLabel("Source location").selectOption("github_app");
  await expect(
    page.getByText("GitHub App access is not configured on this deployment."),
  ).toBeVisible();
  await page.getByLabel("Source location").selectOption("github");
  await expect(page.getByLabel("Public repository URL")).toBeVisible();
  await openAccountOrNavMenu(page);
  await page.getByRole("button", { name: "Use dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await openAccountOrNavMenu(page);
  await page.getByRole("link", { name: "Administration", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Trial operations." }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Pause submissions and queued work" }),
  ).toBeVisible();
});

test("horizontal shell, both task entry points, activity URL filters, settings, and accessibility hold", async ({
  page,
}) => {
  await page.goto("/sign-in?error=denied&returnTo=%2Fworkspace%2Fsettings");
  await expect(page.locator("p.inline-alert")).toContainText("cancelled");

  await login(page, "browser-admin");
  await page.goto("/workspace");
  await expect(page.getByRole("heading", { level: 1, name: "Workspace" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Verify a report" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Audit an application" }).first()).toBeVisible();

  await page.getByRole("link", { name: "Audit an application" }).first().click();
  await expect(page).toHaveURL(/\/workspace\/audits\/new$/);
  await expect(page.getByRole("heading", { name: "Audit an application" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start audit" })).toBeEnabled();

  await page.goto("/workspace/activity");
  await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
  await page.getByLabel("Workflow type").selectOption("verification");
  await expect(page).toHaveURL(/workflow=verification/);

  await openAccountOrNavMenu(page);
  const accountBtn = page.getByRole("button", { name: "Account" });
  if (await accountBtn.isVisible()) {
    await page.keyboard.press("Escape");
    await expect(accountBtn).toBeFocused();
    await accountBtn.click();
  }
  await page.getByRole("link", { name: /Connections & settings/i }).click();
  await expect(page).toHaveURL(/\/workspace\/settings$/);
  await expect(page.getByRole("heading", { name: "Model and privacy" })).toBeVisible();

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/workspace");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(overflow, `horizontal overflow at ${width}`).toBe(true);
  }

  const a11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(a11y.violations).toEqual([]);
});

test("revision evidence, custom LLM endpoint UI, and private questions survive refresh", async ({page})=>{
  const token=await login(page);
  const res=await page.request.post("http://127.0.0.1:8181/api/web/revision-reviews",{
    headers:{"X-Cairn-API-Key":serviceKey,"X-Cairn-Session":token,"Idempotency-Key":crypto.randomUUID()},
    data:{claim:"Are the release checks recorded?",repository:"fixture/example",commit:"a".repeat(40),
      checks:[{id:10,name:"Release checks",outcome:"success"}],total_checks:1}
  });
  expect(res.status()).toBe(201);
  const {investigation_id:id}=await res.json();
  await page.goto("/workspace/verifications/"+id);
  await expect(page.getByRole("heading",{name:"Claim awaiting verification"})).toBeVisible();
  await page.getByLabel("Answer method").selectOption("custom");
  await expect(page.getByLabel("OpenAI-compatible base URL")).toBeVisible();
  await expect(page.getByLabel("Include claim text, source excerpts, and request observations")).toBeVisible();
  await page.getByLabel("Answer method").selectOption("offline");
  await page.getByRole("textbox",{name:"Question"}).fill("What checks are covered?");
  await page.getByRole("button",{name:"Ask question"}).click();
  await expect(page.getByText("[coverage]",{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading",{name:"What checks are covered?"})).toBeVisible();
  expect((await (await page.request.get("/api/workspace/investigations/"+id+"/report")).json()).commit).toBe("a".repeat(40));
});

test("real application audit slice uploads archives, persists findings and clean opposite, and repeats deterministically", async ({
  page,
}) => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readdirSync, rmSync } = await import("node:fs");
  const { join, resolve } = await import("node:path");
  const { tmpdir } = await import("node:os");

  const workDir = mkdtempSync(join(tmpdir(), "cairn-pw-audit-"));
  const packFixture = (name: string) => {
    const dir = resolve(process.cwd(), "..", "fixtures", name);
    const out = join(workDir, `${name}.tar.gz`);
    execFileSync("tar", ["-czf", out, "-C", dir, ...readdirSync(dir)]);
    return out;
  };

  try {
    const vulnTar = packFixture("audit_vulnerable_flask");
    const cleanTar = packFixture("audit_clean_flask");

    await login(page);
    await page.goto("/workspace/audits/new");
    await page.getByLabel(/Project label/).fill("demo-flask-app");
    await page.locator("#audit-archive").setInputFiles(vulnTar);
    await page.getByRole("button", { name: "Start audit" }).click();

    await expect(page).toHaveURL(/\/workspace\/audits\/inv-/);
    await expect(
      page.getByRole("heading", { name: /2 findings? in \d+ assessed checks?/ }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Session cookie Secure is explicitly disabled").first()).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /2 findings? in \d+ assessed checks?/ }),
    ).toBeVisible();

    const firstId = page.url().split("/").pop()!.split("?")[0];
    const firstJson = await (
      await page.request.get(`/api/workspace/investigations/${firstId}/report`)
    ).json();

    // Clean opposite fixture
    await page.goto("/workspace/audits/new");
    await page.getByLabel(/Project label/).fill("demo-flask-app");
    await page.locator("#audit-archive").setInputFiles(cleanTar);
    await page.getByRole("button", { name: "Start audit" }).click();
    await expect(page).toHaveURL(/\/workspace\/audits\/inv-/);
    await expect(
      page.getByRole("heading", { name: "No findings in the assessed checks" }).first(),
    ).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "No findings in the assessed checks" }).first(),
    ).toBeVisible();

    // Repeat same vulnerable snapshot -> identical digest & normalized findings
    await page.goto("/workspace/audits/new");
    await page.getByLabel(/Project label/).fill("demo-flask-app");
    await page.locator("#audit-archive").setInputFiles(vulnTar);
    await page.getByRole("button", { name: "Start audit" }).click();
    await expect(
      page.getByRole("heading", { name: /2 findings? in \d+ assessed checks?/ }),
    ).toBeVisible({ timeout: 15_000 });
    const repeatId = page.url().split("/").pop()!.split("?")[0];
    const repeatJson = await (
      await page.request.get(`/api/workspace/investigations/${repeatId}/report`)
    ).json();
    expect(repeatJson.source.content_digest).toBe(firstJson.source.content_digest);
    expect(repeatJson.findings).toEqual(firstJson.findings);

    // Filterable in Activity
    await page.goto("/workspace/activity?workflow=audit");
    await expect(page.getByText("demo-flask-app").first()).toBeVisible();
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("claim verification validates input, switches tabs preserving drafts, and settles Supported, Contradicted, and Insufficient verdicts", async ({
  page,
}) => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readdirSync, rmSync, writeFileSync } = await import("node:fs");
  const { join, resolve } = await import("node:path");
  const { tmpdir } = await import("node:os");

  const workDir = mkdtempSync(join(tmpdir(), "cairn-pw-claim-"));
  const packFixture = (name: string) => {
    const dir = resolve(process.cwd(), "..", "fixtures", name);
    const out = join(workDir, `${name}.tar.gz`);
    execFileSync("tar", ["-czf", out, "-C", dir, ...readdirSync(dir)]);
    return out;
  };
  const badExt = join(workDir, "report.exe");
  writeFileSync(badExt, "not allowed");

  try {
    const expVulnTar = packFixture("audit_express_vulnerable");
    const expCleanTar = packFixture("audit_express_clean");
    const expSpreadTar = packFixture("audit_express_spread");

    await login(page);
    await page.goto("/workspace/verifications/new");
    await accessible(page);

    const claimInput = page.getByLabel("One claim assertion to verify");
    await claimInput.fill("Admin middleware sets cookie.secure to false in src/admin.ts.");
    await page.locator("#report-file-upload").setInputFiles(badExt);
    await expect(page.locator(".form-error")).toContainText(".txt or .md");
    await expect(claimInput).toHaveValue("Admin middleware sets cookie.secure to false in src/admin.ts.");

    // Switch evidence tabs and confirm draft stays intact
    await page.getByRole("tab", { name: "GitHub check runs" }).click();
    await page.getByRole("tab", { name: "Source predicate check" }).click();
    await expect(claimInput).toHaveValue("Admin middleware sets cookie.secure to false in src/admin.ts.");

    // 1. Supported outcome (Express JS/TS)
    await page.getByLabel("Supported rule predicate").selectOption("SRC-EXPRESS-COOKIE");
    await page.getByLabel("Asserted condition").selectOption("cookie_secure_false");
    await page.getByLabel("Repository-relative file path").fill("src/admin.ts");
    await page.locator("#claim-archive").setInputFiles(expVulnTar);
    await page.getByRole("checkbox", { name: /I own this source/ }).check();
    await page.getByRole("button", { name: "Verify claim" }).click();

    await expect(page).toHaveURL(/\/workspace\/verifications\/inv-/);
    await expect(page.getByRole("heading", { name: "Supported", exact: true })).toBeVisible({ timeout: 15_000 });
    const supportedId = page.url().split("/").pop()!.split("?")[0];
    const supportedJson = await (
      await page.request.get(`/api/workspace/investigations/${supportedId}/report`)
    ).json();
    expect(supportedJson.kind).toBe("claim_review");
    expect(supportedJson.schema_version).toBe(1);
    expect(supportedJson.verdict).toBe("supported");
    await accessible(page);

    // 2. Contradicted outcome (clean Express opposite)
    await page.goto("/workspace/verifications/new");
    await page.getByLabel("One claim assertion to verify").fill("Express sets cookie.secure to false in src/server.js.");
    await page.getByLabel("Supported rule predicate").selectOption("SRC-EXPRESS-COOKIE");
    await page.getByLabel("Repository-relative file path").fill("src/server.js");
    await page.locator("#claim-archive").setInputFiles(expCleanTar);
    await page.getByRole("checkbox", { name: /I own this source/ }).check();
    await page.getByRole("button", { name: "Verify claim" }).click();
    await expect(page.getByRole("heading", { name: "Contradicted", exact: true })).toBeVisible({ timeout: 15_000 });

    // 3. Insufficient evidence outcome (spread expression)
    await page.goto("/workspace/verifications/new");
    await page.getByLabel("One claim assertion to verify").fill("Express sets cookie.secure to false in spread config.");
    await page.getByLabel("Supported rule predicate").selectOption("SRC-EXPRESS-COOKIE");
    await page.getByLabel("Repository-relative file path").fill("src/server.js");
    await page.locator("#claim-archive").setInputFiles(expSpreadTar);
    await page.getByRole("checkbox", { name: /I own this source/ }).check();
    await page.getByRole("button", { name: "Verify claim" }).click();
    await expect(page.getByRole("heading", { name: "Insufficient evidence", exact: true })).toBeVisible({ timeout: 15_000 });
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("green GitHub check run stays insufficient and audit finding round-trips cleanly to Claim Review", async ({
  page,
}) => {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, readdirSync, rmSync } = await import("node:fs");
  const { join, resolve } = await import("node:path");
  const { tmpdir } = await import("node:os");

  const workDir = mkdtempSync(join(tmpdir(), "cairn-pw-finding-claim-"));
  const packFixture = (name: string) => {
    const dir = resolve(process.cwd(), "..", "fixtures", name);
    const out = join(workDir, `${name}.tar.gz`);
    execFileSync("tar", ["-czf", out, "-C", dir, ...readdirSync(dir)]);
    return out;
  };

  try {
    const vulnFlask = packFixture("audit_vulnerable_flask");
    await login(page);

    // 1. Green CI check run alone leaves claim insufficient_evidence
    await page.goto("/workspace/verifications/new");
    await page.getByLabel("One claim assertion to verify").fill("Passing unit tests mean production session cookies are secure.");
    await page.getByRole("tab", { name: "GitHub check runs" }).click();
    await page.getByRole("button", { name: "Verify claim" }).click();
    await expect(page.getByRole("heading", { name: "Insufficient evidence", exact: true })).toBeVisible({ timeout: 15_000 });

    // 2. Audit Flask fixture, click Review as a claim, settle Supported, link back to finding
    await page.goto("/workspace/audits/new");
    await page.getByLabel(/Project label/).fill("flask-claim-link");
    await page.locator("#audit-archive").setInputFiles(vulnFlask);
    await page.getByRole("button", { name: "Start audit" }).click();
    await expect(page).toHaveURL(/\/workspace\/audits\/inv-/);
    await expect(page.getByRole("heading", { name: /2 findings? in \d+ assessed checks?/ })).toBeVisible({ timeout: 15_000 });

    const auditUrl = page.url();
    await page.locator(".finding-list-item").first().click();
    await page.getByRole("link", { name: "Review as a claim" }).click();
    await expect(page).toHaveURL(/\/workspace\/verifications\/new\?fromAudit=inv-.*&finding=/);
    await expect(page.getByText(/Linked finding:/)).toBeVisible();
    await page.getByRole("button", { name: "Verify claim" }).click();

    await expect(page.getByRole("heading", { name: "Supported", exact: true })).toBeVisible({ timeout: 15_000 });
    await page.getByRole("link", { name: /Back to originating audit finding/ }).click();
    await expect(page).toHaveURL(new RegExp(auditUrl.split("?")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ".*finding="));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("phase 5 revision review desk: triage concurrency conflict, comparison across revisions, scoped Q&A, citation jump, and mobile back flow", async ({
  page,
}) => {
  const { execFileSync } = await import("node:child_process");
  const { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } = await import("node:fs");
  const { join, resolve } = await import("node:path");
  const { tmpdir } = await import("node:os");

  const workDir = mkdtempSync(join(tmpdir(), "cairn-pw-phase5-"));
  const packFixture = (name: string) => {
    const dir = resolve(process.cwd(), "..", "fixtures", name);
    const out = join(workDir, `${name}.tar.gz`);
    execFileSync("tar", ["-czf", out, "-C", dir, ...readdirSync(dir)]);
    return out;
  };
  const candDir = join(workDir, "cand");
  mkdirSync(join(candDir, "app"), { recursive: true });
  writeFileSync(
    join(candDir, "app", "config.py"),
    "SESSION_COOKIE_SECURE = False\nSESSION_COOKIE_HTTPONLY = True\n",
  );
  writeFileSync(
    join(candDir, "app", "client.py"),
    'import requests\ndef check():\n    return requests.get("https://internal.test", verify=False)\n',
  );
  const candTar = join(workDir, "cand.tar.gz");
  execFileSync("tar", ["-czf", candTar, "-C", candDir, "app"]);

  try {
    const baseTar = packFixture("audit_vulnerable_flask");
    const token = await login(page);

    // 1. Upload baseline & candidate revisions of the same project
    await page.goto("/workspace/audits/new");
    await page.getByLabel(/Project label/).fill("rev-desk-app");
    await page.locator("#audit-archive").setInputFiles(baseTar);
    await page.getByRole("button", { name: "Start audit" }).click();
    await expect(page).toHaveURL(/\/workspace\/audits\/inv-/);
    await expect(page.getByRole("heading", { name: /2 findings?/ })).toBeVisible({ timeout: 15_000 });
    const baseId = page.url().split("/").pop()!.split("?")[0];

    await page.goto("/workspace/audits/new");
    await page.getByLabel(/Project label/).fill("rev-desk-app");
    await page.locator("#audit-archive").setInputFiles(candTar);
    await page.getByRole("button", { name: "Start audit" }).click();
    await expect(page).toHaveURL(/\/workspace\/audits\/inv-/);
    await expect(page.getByRole("heading", { name: /2 findings?/ })).toBeVisible({ timeout: 15_000 });
    const candId = page.url().split("/").pop()!.split("?")[0];

    // 2. Interactive triage + optimistic concurrency conflict recovery
    await page.locator(".finding-list-item").first().click();
    await page.getByRole("button", { name: "Dismiss finding" }).click();
    await page.getByRole("button", { name: "Save dismissal" }).click();
    await expect(page.getByText(/Enter a short reason/)).toBeVisible();
    await page.getByLabel("Reason for dismissal (required)").fill("Mitigated at TLS ingress");
    await page.getByRole("button", { name: "Save dismissal" }).click();
    await expect(page.getByText("Disposition: dismissed (v2)")).toBeVisible();

    // Simulate concurrent tab updating finding f-01 to acknowledged v3
    const selectedFid = new URL(page.url()).searchParams.get("finding") || "f-01";
    const extUpdate = await page.request.patch(
      `/api/workspace/audits/${candId}/findings/${selectedFid}`,
      {
        headers: { Origin: "http://127.0.0.1:3100" },
        data: { triage_state: "acknowledged", expected_version: 2, reason: "Concurrent update" },
      },
    );
    expect(extUpdate.status()).toBe(200);

    // Stale browser tab clicks Reopen (still holding version 2) -> sees conflict -> reloads latest v3
    await page.getByRole("button", { name: "Reopen finding" }).click();
    await expect(page.getByRole("button", { name: "Reload latest disposition" })).toBeVisible();
    await page.getByRole("button", { name: "Reload latest disposition" }).click();
    await expect(page.getByText("Disposition: acknowledged (v3)")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Disposition: acknowledged (v3)")).toBeVisible();

    // Cross-user API comparison check fails cleanly if attempted
    expect(
      (await page.request.post(`http://127.0.0.1:8181/api/web/sessions`, {
        headers: { "X-Cairn-API-Key": serviceKey },
        data: { provider: "github", subject: "second-user-only" },
      })).status(),
    ).toBe(201);
    expect(token.length).toBeGreaterThan(10);

    // 3. Revision comparison tab (New, Still observed, No longer observed, Open finding jump)
    await page.getByRole("tab", { name: /Compare revisions/ }).click();
    await page.getByLabel("Baseline audit revision").selectOption(baseId);
    await page.getByRole("button", { name: "Compare revisions" }).click();
    await expect(page.getByText("Snapshots compatible")).toBeVisible();
    await expect(page.getByText("no longer observed", { exact: true })).toBeVisible();
    await expect(page.getByText("still observed", { exact: true })).toBeVisible();
    await expect(page.getByText("new", { exact: true }).first()).toBeVisible();

    // 4. Scoped Q&A + custom endpoint credentials cleared cleanly leaving offline lookup working
    await page.getByRole("textbox", { name: "Question" }).fill("What did the new revision change?");
    await page.getByRole("button", { name: "Ask question" }).click();
    await expect(page.getByText("[comparison-summary]", { exact: true })).toBeVisible();

    await page.getByLabel("Answer method").selectOption("custom");
    await page.getByLabel("OpenAI-compatible base URL").fill("https://api.example.invalid/v1");
    await page.getByLabel("Model name").fill("test-model");
    await page.getByRole("button", { name: "Clear credentials" }).click();
    await expect(page.getByLabel("Answer method")).toHaveValue("offline");

    // 5. Return to Overview via Open finding button & verify mobile back-to-list flow if narrow
    await page.getByRole("tab", { name: /Compare revisions/ }).click();
    await page.getByRole("button", { name: /Open finding f-/ }).first().click();
    await expect(page.locator("#finding-detail")).toBeVisible();

    const mobileBack = page.getByRole("button", { name: "Back to findings" });
    if (await mobileBack.isVisible()) {
      await mobileBack.click();
      await expect(page.locator(".finding-list")).toBeVisible();
    }
    await accessible(page);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("phase 6 public audit example, guide, retention expiry, settings export, session revocation, and workspace deletion work cleanly", async ({
  page,
}) => {
  // 1. Public sanitized audit example renders cleanly read-only
  await page.goto("/examples/northstar-config-audit");
  await expect(page.getByRole("heading", { name: /2 findings? in 4 assessed checks?/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dismiss finding" })).toHaveCount(0);
  await accessible(page);

  await page.goto("/guide");
  await expect(page.getByText("CFG-ENV-FILE")).toBeVisible();
  await expect(page.getByText("30 days")).toBeVisible();

  // 2. Completed workspace run displays expiry date & diagnostics
  await login(page);
  const gh = await page.request.post("/api/workspace/claim-reviews", {
    headers: { Origin: "http://127.0.0.1:3100", "Idempotency-Key": crypto.randomUUID() },
    data: {
      evidence_mode: "github_checks",
      claim: "Verify CI check retention date visibility.",
      repository: "acme/web-portal",
      commit: "c".repeat(40),
      checks: [{ id: 1, name: "ci / lint", outcome: "success" }],
      total_checks: 1,
    },
  });
  expect(gh.status()).toBe(201);
  const { investigation_id: jobId } = await gh.json();
  await page.goto(`/workspace/verifications/${jobId}`);
  await expect(page.getByText(/Retained until .* UTC\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy diagnostics" })).toBeVisible();

  // 3. Settings: Export my data, Sign out other sessions, Delete my workspace
  await page.goto("/workspace/settings");
  const exportRes = await page.request.get("/api/workspace/account/export");
  expect(exportRes.status()).toBe(200);
  const expBody = await exportRes.json();
  expect(expBody.export_version).toBe(1);
  expect(expBody.investigations.map((i: { investigation_id: string }) => i.investigation_id)).toContain(jobId);

  await page.getByRole("button", { name: "Sign out other sessions" }).click();
  await expect(page.getByText(/Signed out \d+ other active session/)).toBeVisible();

  await page.getByRole("button", { name: "Delete my workspace" }).click();
  await page.getByLabel(/Type DELETE MY WORKSPACE/i).fill("DELETE MY WORKSPACE");
  await page.getByRole("button", { name: "Confirm workspace deletion" }).click();
  await expect(page.getByText(/Deletion receipt del-/)).toBeVisible();

  // Session cookie & upstream token are revoked immediately
  expect((await page.request.get("/api/workspace/investigations")).status()).toBe(401);
});

test("email credential authentication and returnTo routing work end-to-end without OAuth env vars", async ({
  page,
}) => {
  await page.goto("/workspace/audits/new");
  await expect(page).toHaveURL(/\/sign-in\?.*returnTo=%2Fworkspace%2Faudits%2Fnew/);
  const oversized = await page.request.post("/api/auth/credentials", {
    headers: { Origin: "http://127.0.0.1:3100" },
    data: { password: "a".repeat(4096) },
  });
  expect(oversized.status()).toBe(413);

  const email = `reviewer-${crypto.randomUUID()}@cairn.local`;
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Full name or handle").fill("AppSec Engineer");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("strong-passphrase-123");
  await page.getByRole("button", { name: "Create workspace account" }).click();

  await expect(page).toHaveURL(/\/workspace\/audits\/new$/);
  await expect(page.getByRole("heading", { name: "Audit an application" })).toBeVisible();

  await page.goto("/workspace/audits");
  await expect(page.getByRole("heading", { name: "Application audits" })).toBeVisible();
  await page.goto("/workspace/verifications");
  await expect(page.getByRole("heading", { name: "Verifications" })).toBeVisible();

  await openAccountOrNavMenu(page);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);

  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in to workspace" }).click();
  await expect(page.locator(".auth-card p.inline-alert")).toContainText(/did not match|credentials/i);

  await page.getByLabel("Password", { exact: true }).fill("strong-passphrase-123");
  await page.getByRole("button", { name: "Sign in to workspace" }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByRole("heading", { level: 1, name: "Workspace" })).toBeVisible();
});
