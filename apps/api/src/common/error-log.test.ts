import { describe, expect, it } from "vitest";
import { describeError } from "./error.filter.js";

describe("describeError (review S2)", () => {
  it("logs class and code but never the message with query arguments", () => {
    const err = Object.assign(
      new Error('Invalid value for argument: {"userId":"secret-user","ocrText":"IBAN DE89"}'),
      { code: "P2009" },
    );
    err.name = "PrismaClientValidationError";
    const line = describeError(err);
    expect(line).toBe("PrismaClientValidationError code=P2009");
    expect(line).not.toContain("secret-user");
    expect(line).not.toContain("IBAN");
  });

  it("handles non-errors", () => {
    expect(describeError("boom")).toBe("Unknown error");
  });
});
