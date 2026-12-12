// Copies the files that Next's standalone output does not include by itself
// (.next/static and public) next to the standalone server. Runs as `postbuild`.
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(webDir, ".next", "standalone", "apps", "web");

if (!existsSync(path.join(standalone, "server.js"))) {
  globalThis.console.warn("[prepare-standalone] no standalone build found; skipping");
  globalThis.process.exit(0);
}

for (const [from, to] of [
  [path.join(webDir, ".next", "static"), path.join(standalone, ".next", "static")],
  [path.join(webDir, "public"), path.join(standalone, "public")],
]) {
  if (!existsSync(from)) continue;
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}
