import { zodToJsonSchema } from "zod-to-json-schema";
import { LetterAnalysisSchema } from "./schemas/letter-analysis.js";
import { LetterExplanationSchema } from "./schemas/letter-explanation.js";

/** JSON Schemas passed to the LLM as structured-output constraints. */
export const letterAnalysisJsonSchema = zodToJsonSchema(LetterAnalysisSchema, {
  name: "LetterAnalysis",
  $refStrategy: "none",
});
export const letterExplanationJsonSchema = zodToJsonSchema(LetterExplanationSchema, {
  name: "LetterExplanation",
  $refStrategy: "none",
});
