// Extends the repo-wide baseline (../../eslint.config.mjs) and adds Next.js + jsx-a11y rules only.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";
import jsxA11y from "eslint-plugin-jsx-a11y";
import tseslint from "typescript-eslint";
import baseline from "../../eslint.config.mjs";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  ...baseline,
  { ignores: ["public/mockServiceWorker.js", "next-env.d.ts"] },
  // next/core-web-vitals already registers the jsx-a11y plugin; we only raise its rules to "recommended".
  ...compat.extends("next/core-web-vitals"),
  { files: ["**/*.{jsx,tsx}"], rules: { ...jsxA11y.flatConfigs.recommended.rules } },
  // eslint-config-next swaps in its own parser; restore the baseline typescript-eslint parser.
  { languageOptions: { parser: tseslint.parser } },
];

export default config;
