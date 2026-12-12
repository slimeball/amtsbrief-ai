import { describe, expect, it } from "vitest";
import { EXE, HEIC, JPEG, PNG, heifWithBrand, pdfWithPages } from "../../test/files.js";
import { inspectUpload, sanitiseFileName } from "./file-inspection.js";

describe("inspectUpload (AC2.1, AC2.2)", () => {
  it.each([
    ["PNG", PNG, "image/png", "png"],
    ["JPEG", JPEG, "image/jpeg", "jpg"],
    ["HEIC", HEIC, "image/heic", "heic"],
  ])("detects %s by magic bytes", async (_n, buf, mimeType, ext) => {
    await expect(inspectUpload(buf)).resolves.toEqual({ mimeType, ext, pageCount: 1 });
  });

  it.each([
    ["heic", "image/heic", "heic"],
    ["heix", "image/heic", "heic"],
    ["mif1", "image/heif", "heif"],
    ["heif", "image/heif", "heif"],
  ])("accepts HEIF family brand %s as %s", async (brand, mimeType, ext) => {
    await expect(inspectUpload(heifWithBrand(brand))).resolves.toEqual({
      mimeType,
      ext,
      pageCount: 1,
    });
  });

  it("does not accept AVIF or MP4 video that share the ftyp container", async () => {
    await expect(inspectUpload(heifWithBrand("avif"))).rejects.toMatchObject({ status: 415 });
    await expect(inspectUpload(heifWithBrand("isom"))).rejects.toMatchObject({ status: 415 });
  });

  it("counts PDF pages", async () => {
    await expect(inspectUpload(await pdfWithPages(5))).resolves.toEqual({
      mimeType: "application/pdf",
      ext: "pdf",
      pageCount: 5,
    });
  });

  it("rejects more than 5 pages with 422 TOO_MANY_PAGES", async () => {
    await expect(inspectUpload(await pdfWithPages(6))).rejects.toMatchObject({
      code: "TOO_MANY_PAGES",
      status: 422,
    });
  });

  it("rejects disguised and unknown files with 415", async () => {
    await expect(inspectUpload(EXE)).rejects.toMatchObject({
      code: "UNSUPPORTED_TYPE",
      status: 415,
    });
    await expect(inspectUpload(Buffer.from("%PDF-1.7 but broken"))).rejects.toMatchObject({
      code: "UNSUPPORTED_TYPE",
    });
  });

  it("rejects files over 10 MB with 413", async () => {
    await expect(inspectUpload(Buffer.alloc(10 * 1024 * 1024 + 1))).rejects.toMatchObject({
      code: "FILE_TOO_LARGE",
      status: 413,
    });
  });
});

describe("sanitiseFileName", () => {
  it("strips paths and control characters and decodes UTF-8 names", () => {
    expect(sanitiseFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitiseFileName(Buffer.from("Bescheid_Ä.pdf", "utf8").toString("latin1"))).toBe(
      "Bescheid_Ä.pdf",
    );
    expect(sanitiseFileName("a\u0000b<c>.pdf")).toBe("abc.pdf");
    expect(sanitiseFileName("")).toBe("letter");
  });
});
