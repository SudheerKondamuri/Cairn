import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import original from "../public/evidence/flask-sample-audit.json";
import retest from "../public/evidence/flask-sample-retest.json";

test("the same recorded check opens the right evidence before and after the fix", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const map = page.getByRole("figure", {
    name: "Interactive Northstar audit map",
  });
  await expect(map.getByRole("button")).toHaveCount(original.checks.length);
  const observation = map.locator("#check-observation");
  const cookieFinding = original.findings.find(
    (f) => f.rule_id === "SRC-FLASK-COOKIE",
  )!;
  await expect(map).toContainText(original.source.content_digest.slice(0, 8));
  await expect(observation).toContainText("disables the Secure flag");
  await map.getByRole("link", { name: "Inspect report" }).click();
  await expect(page).toHaveURL(
    new RegExp("northstar-config-audit[?]finding=" + cookieFinding.id),
  );
  await expect(
    page.getByText(cookieFinding.title, { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download JSON" }),
  ).toHaveAttribute("href", "/evidence/flask-sample-audit.json");

  await page.goto("/");
  const first = map.getByRole("radio", { name: "Original" });
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(map.getByRole("radio", { name: "Retest" })).toBeChecked();
  await expect(observation).toContainText("enables the Secure flag");
  await expect(map).toContainText("0 findings · 2 skipped");
  await expect(map).toContainText(retest.source.content_digest.slice(0, 8));
  await expect(
    map.getByRole("button", { name: "Session cookies, No finding" }),
  ).toHaveAttribute("aria-pressed", "true");
  await map.getByRole("link", { name: "Inspect report" }).click();
  await expect(page.getByRole("tab", { name: /Evidence/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download JSON" }).click();
  expect((await download).suggestedFilename()).toBe("flask-sample-retest.json");
  const response = await page.request.get("/evidence/flask-sample-retest.json");
  expect((await response.json()).source.content_digest).toBe(
    retest.source.content_digest,
  );
  expect(errors).toEqual([]);
});

test("a skipped check retains its explanation across both snapshots", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const skipped = page.getByRole("button", { name: "Dependencies, Skipped" });
  await skipped.focus();
  await page.keyboard.press("Enter");
  await expect(skipped).toHaveAttribute("aria-pressed", "true");
  const detail = page.locator("#check-observation");
  await expect(detail).toContainText("no advisory lookup result");
  await page.locator("label").filter({ hasText: "Retest" }).click();
  await expect(skipped).toHaveAttribute("aria-pressed", "true");
  await detail.getByRole("link").click();
  await expect(page).toHaveURL(/northstar-config-retest\?tab=coverage$/);
  await expect(
    page.getByRole("tab", { name: /Coverage & gaps/ }),
  ).toHaveAttribute("aria-selected", "true");
});

test("the two private workflows retain the destination through sign-in; examples are public", async ({
  page,
}) => {
  for (const [action, path] of [
    ["Audit code", "/operator/audits/new"],
    ["Verify a finding", "/operator/investigations/new"],
  ]) {
    await page.goto("/");
    await page.getByRole("link", { name: action, exact: true }).click();
    await expect(page).toHaveURL(/\/operator\/sign-in\?/);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(path);
  }
  await page.goto("/");
  await page.getByRole("link", { name: "Examples", exact: true }).click();
  await expect(page).toHaveURL(/\/investigations$/);
  for (const slug of [
    "northstar-config-audit",
    "northstar-config-retest",
    "northstar-patched",
    "northstar-vulnerable",
  ]) {
    await expect(
      page.locator(`a[href="/investigations/${slug}"]`),
    ).toBeVisible();
  }
});

test("both snapshots pass automated accessibility checks", async ({ page }) => {
  await page.goto("/");
  for (const phase of ["Original", "Retest"]) {
    await page.locator("label").filter({ hasText: phase }).click();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
});

test("heading, visualization and controls fit from narrow phones to large monitors", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  for (const width of [
    320, 390, 600, 700, 701, 768, 820, 950, 1024, 1280, 1440, 1920,
  ]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(overflow, `horizontal overflow at ${width}`).toBeLessThanOrEqual(0);
    const diagram = await page.getByRole("figure").boundingBox();
    const heading = await page.getByRole("heading", { level: 1 }).boundingBox();
    expect(
      heading!.x + heading!.width <= diagram!.x + 1 ||
        heading!.y + heading!.height <= diagram!.y,
    ).toBeTruthy();
    for (const button of await page
      .getByRole("group", { name: "Inspect a recorded check" })
      .getByRole("button")
      .all()) {
      const box = await button.boundingBox();
      expect(
        box!.x + box!.width,
        `check label exceeds viewport at ${width}`,
      ).toBeLessThanOrEqual(width);
    }
  }
});
