// Runs the standalone production server (what `next start` refuses to do with
// `output: "standalone"`). Honours PORT (default 3000) and HOSTNAME (default 0.0.0.0).
// Leave HOSTNAME unset, or set it to the host clients use: binding 127.0.0.1 while
// opening http://localhost:3000 makes the locale redirect loop (see README).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const server = path.join(webDir, ".next", "standalone", "apps", "web", "server.js");

if (!existsSync(server)) {
  globalThis.console.error(
    "No standalone build found. Run `pnpm --filter @amtsbrief/web build` first.",
  );
  globalThis.process.exit(1);
}
if (!existsSync(path.join(path.dirname(server), ".next", "static"))) {
  globalThis.console.warn(
    "Standalone .next/static is missing; run the build again (postbuild copies it).",
  );
}

const child = spawn(globalThis.process.execPath, [server], {
  stdio: "inherit",
  env: { NODE_ENV: "production", PORT: "3000", ...globalThis.process.env },
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  globalThis.process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => globalThis.process.exit(code ?? (signal ? 1 : 0)));
