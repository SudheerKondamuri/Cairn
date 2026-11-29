import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import original from "../public/evidence/flask-sample-audit.json";
import retest from "../public/evidence/flask-sample-retest.json";

test("the original audit and retest each open their own revision and evidence", async ({ page }) => {
  await page.goto("/examples");
  for (const [slug, audit, download] of [
    ["northstar-config-audit", original, "flask-sample-audit.json"],
    ["northstar-config-retest", retest, "flask-sample-retest.json"],
  ] as const) {
    await page.locator(`a[href="/examples/${slug}"]`).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(audit.coverage.headline);
    await page.getByRole("tab", { name: /Coverage & gaps/ }).click();
    const dependencyRow = page.getByRole("row", { name: /DEP-ADVISORY/ });
    await expect(dependencyRow).toContainText("skipped");
    await expect(dependencyRow).toContainText("advisory lookup runs on coordinator");
    const file = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download JSON" }).click();
    expect((await file).suggestedFilename()).toBe(download);
    const response = await page.request.get(`/evidence/${download}`);
    expect((await response.json()).source.content_digest).toBe(audit.source.content_digest);
    await page.goto("/examples");
  }
});

test("homepage links retain the sign-in destination and lead to public examples", async ({ page }) => {
  for (const [action, path] of [
    ["Audit a repository", "/workspace/audits/new"],
    ["Verify a finding", "/workspace/verifications/new"],
  ]) {
    await page.goto("/");
    await page.getByRole("main").getByRole("link", { name: action, exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in\?/);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(path);
  }
  await page.goto("/");
  await page.getByRole("link", { name: "All recorded runs", exact: true }).click();
  await expect(page).toHaveURL(/\/examples$/);
  for (const slug of [
    "northstar-config-audit",
    "northstar-config-retest",
    "northstar-patched",
    "northstar-vulnerable",
  ]) {
    await expect(page.locator(`a[href="/examples/${slug}"]`)).toBeVisible();
  }
  await page.goto("/investigations/northstar-config-retest?tab=coverage");
  await expect(page).toHaveURL(/\/examples\/northstar-config-retest\?tab=coverage$/);
});

test("the homepage passes automated accessibility checks", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }))).toEqual([]);
});

test("the homepage fits from narrow phones to large monitors", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 600, 700, 701, 768, 820, 950, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `horizontal overflow at ${width}`).toBeLessThanOrEqual(0);
    const diagram = await page.getByRole("main").getByRole("img").boundingBox();
    const heading = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(
      heading!.x + heading!.width <= diagram!.x + 1 ||
        heading!.y + heading!.height <= diagram!.y ||
        diagram!.y + diagram!.height <= heading!.y,
    ).toBeTruthy();
  }
});
