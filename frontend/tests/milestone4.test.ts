import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const FRONTEND_ROOT = path.resolve(__dirname, "..");

test("all 9 SQL migrations exist in strict numeric order", () => {
  const migDir = path.join(REPO_ROOT, "migrations");
  const files = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  assert.ok(files.length >= 9, `Expected >= 9 migrations, found ${files.length}`);
  for (let i = 0; i < files.length; i += 1) {
    const prefix = String(i + 1).padStart(3, "0") + "_";
    assert.ok(
      files[i].startsWith(prefix),
      `Migration ${files[i]} does not start with ${prefix}`,
    );
  }
});

test("root package.json preserves non-workspace self-healing install scripts", () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf-8"),
  );
  assert.equal(pkg.workspaces, undefined);
  assert.match(pkg.scripts.dev, /frontend/);
  assert.match(pkg.scripts.build, /frontend/);
  assert.match(pkg.scripts.lint, /frontend/);
});

test("all Milestone 1-3 public, auth, and workspace routes exist in Next.js App Router", () => {
  const expectedPages = [
    "src/app/page.tsx",
    "src/app/examples/page.tsx",
    "src/app/examples/[id]/page.tsx",
    "src/app/guide/page.tsx",
    "src/app/privacy/page.tsx",
    "src/app/sign-in/page.tsx",
    "src/app/forgot-password/page.tsx",
    "src/app/reset-password/page.tsx",
    "src/app/verify-email/page.tsx",
    "src/app/workspace/page.tsx",
    "src/app/workspace/projects/page.tsx",
    "src/app/workspace/projects/[id]/page.tsx",
    "src/app/workspace/audits/new/page.tsx",
    "src/app/workspace/audits/[id]/page.tsx",
    "src/app/workspace/verifications/new/page.tsx",
    "src/app/workspace/settings/page.tsx",
  ];
  for (const rel of expectedPages) {
    assert.ok(
      fs.existsSync(path.join(FRONTEND_ROOT, rel)),
      `Missing expected route page: ${rel}`,
    );
  }
});

test("security headers and standalone output are configured in next.config.ts", () => {
  const cfg = fs.readFileSync(path.join(FRONTEND_ROOT, "next.config.ts"), "utf-8");
  assert.match(cfg, /output:\s*"standalone"/);
  assert.match(cfg, /poweredByHeader:\s*false/);
  assert.match(cfg, /Content-Security-Policy/);
  assert.match(cfg, /X-Content-Type-Options/);
  assert.match(cfg, /Referrer-Policy/);
});

test("reduced-motion preference rules are defined in global and workspace styles", () => {
  const globalsCss = fs.readFileSync(
    path.join(FRONTEND_ROOT, "src/app/globals.css"),
    "utf-8",
  );
  const workspaceCss = fs.readFileSync(
    path.join(FRONTEND_ROOT, "src/app/workspace.css"),
    "utf-8",
  );
  assert.match(
    globalsCss + "\n" + workspaceCss,
    /prefers-reduced-motion:\s*reduce/,
    "Expected prefers-reduced-motion CSS support",
  );
});
