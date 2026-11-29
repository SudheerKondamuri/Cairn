import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";

const standaloneRoot = ".next/standalone";

if (!existsSync(`${standaloneRoot}/server.js`)) {
  throw new Error("The frontend build did not produce a standalone server.");
}

// Remove only generated env copies: runtime secrets must not ship in images.
for (const name of readdirSync(standaloneRoot)) {
  if (name === ".env" || name.startsWith(".env.")) {
    rmSync(`${standaloneRoot}/${name}`);
  }
}
mkdirSync(`${standaloneRoot}/.next`, { recursive: true });
cpSync(".next/static", `${standaloneRoot}/.next/static`, { recursive: true });
rmSync(`${standaloneRoot}/public`, { recursive: true, force: true });
cpSync("public", `${standaloneRoot}/public`, { recursive: true });
