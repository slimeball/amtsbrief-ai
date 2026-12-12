import { fileURLToPath } from "node:url";
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // SWC instead of esbuild so that Nest's decorator metadata (DI by type) works in tests.
  plugins: [swc.vite({ module: { type: "es6" } })],
  resolve: {
    alias: {
      // Test against the shared package's source so tests don't need a prior build.
      "@amtsbrief/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    environment: "node",
    setupFiles: ["test/setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/main.ts", "src/**/*.module.ts", "src/**/*.test.ts"],
    },
  },
});
