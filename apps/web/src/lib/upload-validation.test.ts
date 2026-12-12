import { describe, expect, it } from "vitest";
import { validateUploadFile } from "./upload-validation";

const MB = 1024 * 1024;

describe("validateUploadFile (AC2.1 client pre-check)", () => {
  it.each([
    ["letter.pdf", "application/pdf"],
    ["scan.jpg", "image/jpeg"],
    ["scan.png", "image/png"],
    ["photo.heic", "image/heic"],
  ])("accepts %s (%s)", (name, type) => {
    expect(validateUploadFile({ name, type, size: 2 * MB })).toEqual({ ok: true });
  });

  it("accepts HEIC reported with an empty or image/heif MIME type", () => {
    expect(validateUploadFile({ name: "IMG_0001.HEIC", type: "", size: MB })).toEqual({ ok: true });
    expect(validateUploadFile({ name: "IMG_0001.heic", type: "image/heif", size: MB })).toEqual({
      ok: true,
    });
  });

  it("rejects files over 10 MB", () => {
    expect(
      validateUploadFile({ name: "big.pdf", type: "application/pdf", size: 10 * MB + 1 }),
    ).toEqual({
      ok: false,
      reason: "TOO_LARGE",
    });
  });

  it("rejects unsupported types and empty files", () => {
    expect(
      validateUploadFile({ name: "letter.docx", type: "application/msword", size: MB }),
    ).toMatchObject({
      reason: "UNSUPPORTED_TYPE",
    });
    expect(
      validateUploadFile({ name: "letter.pdf", type: "application/pdf", size: 0 }),
    ).toMatchObject({ reason: "EMPTY" });
  });
});
