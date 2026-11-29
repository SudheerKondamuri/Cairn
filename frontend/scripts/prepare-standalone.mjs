import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const standaloneRoot = ".next/standalone";
const nestedAppDir = path.join(standaloneRoot, "frontend");
const appDir = existsSync(`${standaloneRoot}/server.js`)
  ? standaloneRoot
  : existsSync(`${nestedAppDir}/server.js`)
    ? nestedAppDir
    : null;

if (!appDir) {
  throw new Error("The frontend build did not produce a standalone server.");
}

// Remove only generated env copies: runtime secrets must not ship in images.
for (const dir of new Set([standaloneRoot, appDir])) {
  for (const name of readdirSync(dir)) {
    if (name === ".env" || name.startsWith(".env.")) {
      rmSync(`${dir}/${name}`);
    }
  }
}

mkdirSync(`${appDir}/.next`, { recursive: true });
cpSync(".next/static", `${appDir}/.next/static`, { recursive: true });
rmSync(`${appDir}/public`, { recursive: true, force: true });
cpSync("public", `${appDir}/public`, { recursive: true });

if (appDir !== standaloneRoot) {
  writeFileSync(
    `${standaloneRoot}/server.js`,
    `require("./frontend/server.js");\n`,
    "utf8",
  );
}
