import { HttpStatus, type PipeTransform } from "@nestjs/common";
import type { ZodType, ZodTypeDef } from "zod";
import { AppError } from "./app-error.js";

/** Validates a request part against a shared zod schema; failures become 400 VALIDATION_ERROR. */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T, ZodTypeDef, unknown>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new AppError("VALIDATION_ERROR", HttpStatus.BAD_REQUEST, "Request validation failed.", {
        issues: result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      });
    }
    return result.data;
  }
}
