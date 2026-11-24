/* Run from the repository root with the local preview server available. */
(async function verifyEditorialPreview() {
  const { createRequire } = require("node:module");
  const path = require("node:path"),
    fs = require("node:fs");
  const frontend = createRequire(
    path.join(process.cwd(), "frontend/package.json"),
  );
  const { chromium, expect } = frontend("@playwright/test");
  const Axe = frontend("@axe-core/playwright").default;
  const out = path.join(process.cwd(), "docs/design/editorial-review");
  fs.mkdirSync(out, { recursive: true });
  const url = process.env.CAIRN_PREVIEW_URL || "http://127.0.0.1:4197";
  const browser = await chromium.launch({
    executablePath: process.env.CAIRN_CHROME || "/usr/bin/google-chrome-stable",
  });
  const failures = [],
    observations = [];
  async function checkLayout(p, width, height, tag) {
    await p.setViewportSize({ width, height });
    for (const [name, route] of [
      ["landing", "home"],
      ["finding", "finding/github/before"],
    ]) {
      await p.goto(`${url}/#${route}`);
      await p.locator("main h1").waitFor();
      await p.evaluate(() => document.fonts.ready);
      if (name === "landing") {
        await expect(p.locator("main")).not.toContainText("app/config.py");
        await expect(
          p.getByText("Source change confirmed", { exact: true }),
        ).toBeVisible();
      }
      const dims = await p.evaluate(() => ({
        width: innerWidth,
        docWidth: document.documentElement.scrollWidth,
        blocks: Object.fromEntries(
          [
            "main h1",
            ".revision",
            ".conclusion",
            ".step-aside .button",
            ".excerpt",
            ".qna h2",
          ]
            .map((s) => [
              s,
              document.querySelector(s)?.getBoundingClientRect().toJSON(),
            ])
            .filter(([, r]) => r)
            .map(([s, r]) => [s, [Math.round(r.top), Math.round(r.bottom)]]),
        ),
      }));
      expect(dims.docWidth).toBe(width);
      if (name === "finding") {
        const blocks = Object.values(dims.blocks);
        expect(blocks[0][1]).toBeLessThan(blocks[1][0] + 2);
        expect(blocks[1][1]).toBeLessThan(blocks[2][0] + 2);
        expect(dims.blocks[".step-aside .button"][1]).toBeLessThan(height);
        expect(dims.blocks[".conclusion"][1]).toBeLessThan(height);
      }
      if (["laptop", "phone"].includes(tag)) {
        await p.screenshot({ path: path.join(out, `${name}-${tag}.png`) });
        const violations = (
          await new Axe({ page: p })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze()
        ).violations;
        for (const v of violations)
          failures.push([tag, name, v.id, v.nodes.map((n) => n.target)]);
      }
      observations.push([tag, name, dims]);
    }
  }
  async function audit(p, id, kind, provider) {
    await p.goto(url);
    await p
      .locator(".hero-copy")
      .getByRole("link", { name: "Audit code", exact: true })
      .click();
    if (provider) {
      await p
        .getByRole("button", { name: `Continue with ${provider}` })
        .click();
      await expect(
        p.getByText("You haven’t run an audit yet.", { exact: false }),
      ).toBeVisible();
      await p.screenshot({ path: path.join(out, "empty-workspace.png") });
    }
    await p
      .locator("main")
      .getByRole("link", { name: "Audit code", exact: true })
      .click();
    await expect(
      p.getByRole("heading", { name: "Supported checks" }),
    ).toBeVisible();
    if (provider)
      await p.screenshot({ path: path.join(out, "audit-intake.png") });
    await p.locator(`input[value="${kind}"]`).check();
    await p.getByRole("button", { name: "Choose revision" }).click();
    if (kind === "github" && provider === "Google")
      await p
        .getByRole("button", { name: "Connect example GitHub repository" })
        .click();
    await p.locator("#revision").selectOption(id);
    await p.getByRole("button", { name: "Run audit" }).click();
    await expect(
      p.getByRole("heading", { name: "Preparing your result" }),
    ).toBeVisible();
    await p.waitForURL(`**/#result/${kind}/${id}`);
    await p.getByText("Coverage and skipped inputs").click();
  }
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const p = await ctx.newPage();
    p.setDefaultTimeout(5000);
    const issues = [];
    p.on("pageerror", (e) => issues.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) issues.push(`${r.status()} ${r.url()}`);
    });
    for (const spec of [
      [1366, 768, "laptop"],
      [390, 844, "phone"],
      [768, 1024, "tablet"],
      [320, 670, "small"],
      [1440, 900, "wide"],
    ])
      await checkLayout(p, ...spec);
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.goto(url);
    const candidate = p.getByLabel("Compare the original with");
    await candidate.selectOption("dynamic");
    await expect(p.locator("#public-evidence")).toContainText(
      "Retest inconclusive",
    );
    await expect(p.locator(".compare-side.changed")).toContainText("Unknown");
    await p.getByRole("link", { name: "Read the retest" }).click();
    await expect(
      p.getByRole("heading", { name: "Retest inconclusive" }),
    ).toBeVisible();
    await p.goBack();
    await candidate.selectOption("after");
    await expect(p.locator(".compare-side.changed")).toContainText(
      "The revised code requires HTTPS for this cookie.",
    );
    await p.getByRole("link", { name: "Read the retest" }).click();
    await expect(
      p.getByRole("heading", { name: "Source change confirmed" }),
    ).toBeVisible();
    await p.goBack();
    await p.getByRole("link", { name: "Read the finding" }).click();
    await expect(
      p.getByRole("heading", { name: "Session cookie Secure is disabled" }),
    ).toBeVisible();
    await p.goto(url);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: path.join(out, "landing-full-laptop.png"),
      fullPage: true,
    });
    await audit(p, "before", "github", "Google");
    await p.getByRole("link", { name: /Open finding/ }).click();
    await p.getByRole("button", { name: "Why was this flagged?" }).click();
    await expect(p.locator("#thread")).toContainText("Line 3 assigns False");
    await p.getByText("Ask a follow-up", { exact: true }).click();
    await p.getByLabel("Your question").fill("Who approved this change?");
    await p.getByRole("button", { name: "Ask question", exact: true }).click();
    await p.reload();
    await expect(p.locator("#thread")).toContainText("needs evidence");
    await p.locator("#thread a").first().click();
    await expect(p.locator("#recorded-line")).toBeFocused();
    await p.getByRole("link", { name: "Retest this finding" }).click();
    for (const [v, heading] of [
      ["after", "Source change confirmed"],
      ["dynamic", "Retest inconclusive"],
      ["moved", "Original file missing"],
      ["failed", "Check failed"],
      ["unstarted", "Retest never started"],
    ]) {
      await p.locator("#candidate").selectOption(v);
      await p.getByRole("button", { name: "Run retest" }).click();
      await expect(p.getByRole("heading", { name: heading })).toBeVisible();
      await p.getByRole("button", { name: "Copy PR summary" }).click();
      expect(await p.evaluate(() => navigator.clipboard.readText())).toContain(
        heading,
      );
      if (v === "after")
        await p.screenshot({ path: path.join(out, "retest-laptop.png") });
      if (v !== "unstarted")
        await p
          .getByRole("link", { name: /Choose another revision|Retry retest/ })
          .click();
    }
    await audit(p, "after", "upload");
    await expect(
      p.getByRole("heading", { name: "No findings in completed checks" }),
    ).toBeVisible();
    await audit(p, "dynamic", "upload");
    await expect(
      p.getByRole("heading", { name: "Cookie setting unresolved" }),
    ).toBeVisible();
    await p.goto(url + "/#workspace");
    await expect(p.locator(".audit-row")).toHaveCount(3);
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const m = await phone.newPage();
    await m.goto(url);
    const mobileCandidate = m.getByLabel("Compare the original with");
    await mobileCandidate.focus();
    await m.keyboard.press("ArrowDown");
    await expect(m.locator(".case-verdict")).toContainText(
      "Retest inconclusive",
    );
    await m.setViewportSize({ width: 320, height: 670 });
    expect(await m.evaluate(() => document.documentElement.scrollWidth)).toBe(
      320,
    );
    await m.setViewportSize({ width: 390, height: 844 });
    await m
      .locator(".hero-copy")
      .getByRole("link", { name: "Verify a finding" })
      .click();
    await m.getByRole("button", { name: "Continue with GitHub" }).click();
    await expect(
      m.getByRole("heading", { name: "Verify a finding" }),
    ).toBeVisible();
    await m.locator("#statement").selectOption("other");
    await m.getByRole("button", { name: "Check statement" }).click();
    await expect(
      m.getByRole("heading", { name: "Outside the supported check" }),
    ).toBeVisible();
    await m.locator("#statement").selectOption("cookie");
    await m.getByRole("button", { name: "Check statement" }).click();
    await expect(
      m.getByRole("heading", { name: "Source supports this statement" }),
    ).toBeVisible();
    await m.getByRole("link", { name: "Open example finding" }).click();
    await m.getByRole("link", { name: "Retest this finding" }).click();
    await m.getByRole("button", { name: "Run retest" }).click();
    await expect(
      m.getByRole("heading", { name: "Source change confirmed" }),
    ).toBeVisible();
    await m.getByRole("link", { name: "Finding", exact: true }).click();
    await m.getByRole("link", { name: "Open saved retest" }).click();
    await expect(
      m.getByRole("heading", { name: "Source change confirmed" }),
    ).toBeVisible();
    await m.goto("about:blank");
    await m.goto(url + "/#finding/github/before");
    await m.keyboard.press("Tab");
    await expect(m.locator(".skip")).toBeFocused();
    await m.keyboard.press("Enter");
    await expect(m.locator("main")).toBeFocused();
    expect(issues).toEqual([]);
    console.log(
      JSON.stringify(
        { observations, axeViolations: failures, errors: issues },
        null,
        1,
      ),
    );
    expect(failures).toEqual([]);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
