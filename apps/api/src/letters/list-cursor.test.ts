import { describe, expect, it } from "vitest";
import { afterCursor, decodeCursor, encodeCursor } from "./list-cursor.js";

describe("list cursor", () => {
  it("round-trips and rejects garbage with VALIDATION_ERROR", () => {
    const c = { d: "2027-01-31", c: "2026-12-13T10:00:00.000Z", i: "a" };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(() => decodeCursor("not-a-cursor")).toThrow(/Invalid cursor/);
  });

  it("continues into the NULL-deadline tail after the last dated row", () => {
    const where = afterCursor({ d: "2027-01-31", c: "2026-12-13T10:00:00.000Z", i: "a" });
    expect(where.OR).toContainEqual({ nextDeadline: null });
  });

  it("stays within the NULL tail once there", () => {
    const where = afterCursor({ d: null, c: "2026-12-13T10:00:00.000Z", i: "a" });
    expect(where.AND).toContainEqual({ nextDeadline: null });
  });
});
