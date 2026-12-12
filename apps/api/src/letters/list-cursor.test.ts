import { describe, expect, it } from "vitest";
import { afterCursor, decodeCursor, encodeCursor } from "./list-cursor.js";

describe("list cursor", () => {
  it("round-trips and rejects garbage with VALIDATION_ERROR", () => {
    const c = {
      d: "2027-01-31",
      c: "2026-12-13T10:00:00.000Z",
      i: "6f1c2a9e-3b4d-4e5f-8a9b-0c1d2e3f4a5b",
    };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(() => decodeCursor("not-a-cursor")).toThrow(/Invalid cursor/);
  });

  it("continues into the NULL-deadline tail after the last dated row", () => {
    const where = afterCursor({
      d: "2027-01-31",
      c: "2026-12-13T10:00:00.000Z",
      i: "6f1c2a9e-3b4d-4e5f-8a9b-0c1d2e3f4a5b",
    });
    expect(where.OR).toContainEqual({ nextDeadline: null });
  });

  it("stays within the NULL tail once there", () => {
    const where = afterCursor({
      d: null,
      c: "2026-12-13T10:00:00.000Z",
      i: "6f1c2a9e-3b4d-4e5f-8a9b-0c1d2e3f4a5b",
    });
    expect(where.AND).toContainEqual({ nextDeadline: null });
  });
});

describe("decodeCursor validation (review S1)", () => {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const id = "6f1c2a9e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
  it.each([
    ["non-date createdAt", { d: null, c: "Invalid Date", i: id }],
    ["non-uuid id", { d: null, c: "2026-12-13T10:00:00.000Z", i: "a" }],
    ["bad deadline", { d: "yesterday", c: "2026-12-13T10:00:00.000Z", i: id }],
    ["impossible deadline", { d: "2026-13-45", c: "2026-12-13T10:00:00.000Z", i: id }],
    ["missing fields", { c: "2026-12-13T10:00:00.000Z" }],
    ["not an object", "x"],
  ])("rejects %s with 400 VALIDATION_ERROR", (_n, o) => {
    expect(() => decodeCursor(enc(o))).toThrow(/Invalid cursor/);
    try {
      decodeCursor(enc(o));
    } catch (e) {
      expect(e).toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
    }
  });
});
