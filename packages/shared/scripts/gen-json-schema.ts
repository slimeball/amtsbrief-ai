import { writeFileSync, mkdirSync } from "node:fs";
import { letterAnalysisJsonSchema, letterExplanationJsonSchema } from "../src/json-schema.js";

mkdirSync("generated", { recursive: true });
writeFileSync(
  "generated/letter-analysis.schema.json",
  JSON.stringify(letterAnalysisJsonSchema, null, 2),
);
writeFileSync(
  "generated/letter-explanation.schema.json",
  JSON.stringify(letterExplanationJsonSchema, null, 2),
);
console.log("JSON Schemas written to packages/shared/generated/");
