import { describe, expect, it } from "vitest";
import { isHeifFamily, isInlineImage } from "./mime";
import { validateUploadFile } from "./upload-validation";

describe("HEIC/HEIF handling", () => {
  it("treats both MIME types as the HEIF family and never renders them inline", () => {
    for (const mime of ["image/heic", "image/heif"]) {
      expect(isHeifFamily(mime)).toBe(true);
      expect(isInlineImage(mime)).toBe(false);
    }
    expect(isInlineImage("image/png")).toBe(true);
    expect(isInlineImage("application/pdf")).toBe(false);
  });

  it("accepts .heic and .heif files with any of the HEIF MIME types or none", () => {
    const MB = 1024 * 1024;
    for (const [name, type] of [
      ["a.heic", "image/heic"],
      ["a.heif", "image/heif"],
      ["a.heic", ""],
      ["a.HEIF", ""],
    ] as const) {
      expect(validateUploadFile({ name, type, size: MB })).toEqual({ ok: true });
    }
  });
});
