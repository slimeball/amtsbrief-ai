/**
 * zod-to-json-schema wraps the schema as { $ref, definitions: { <name>: schema } }. Structured-output
 * APIs want the bare object schema, so unwrap it.
 */
export function jsonSchemaFor(generated: unknown, name: string): Record<string, unknown> {
  const g = generated as { definitions?: Record<string, Record<string, unknown>> };
  const schema = g.definitions?.[name];
  if (!schema) throw new Error(`JSON Schema ${name} not found`);
  return schema;
}
