import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";

const standaloneRoot = existsSync(".next/standalone/frontend")
  ? ".next/standalone/frontend"
  : ".next/standalone";

// Remove only generated env copies: runtime secrets must not ship in images.
if (existsSync(standaloneRoot)) {
  for (const name of readdirSync(standaloneRoot)) {
    if (name === ".env" || name.startsWith(".env.")) {
      rmSync(`${standaloneRoot}/${name}`);
    }
  }
  mkdirSync(`${standaloneRoot}/.next`, { recursive: true });
  cpSync(".next/static", `${standaloneRoot}/.next/static`, { recursive: true });
  rmSync(`${standaloneRoot}/public`, { recursive: true, force: true });
  cpSync("public", `${standaloneRoot}/public`, { recursive: true });
}
