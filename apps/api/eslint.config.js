// @ts-check
// Extends the repo-wide baseline (eslint.config.mjs, owned by brief-qa) and adds only API-specific rules.
import tseslint from "typescript-eslint";
import baseline from "../../eslint.config.mjs";

export default tseslint.config(
  ...baseline,
  { ignores: ["prisma/migrations/**"] },
  {
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // Floating promises in Nest lifecycles/processors silently swallow failures.
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      // Letter content must never reach logs; use Nest's Logger with letterId only.
      "no-console": "error",
    },
  },
);
