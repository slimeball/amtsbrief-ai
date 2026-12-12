import { describe, expect, it, vi } from "vitest";

const heicConvert = vi.hoisted(() => vi.fn(async () => new Uint8Array([0xff, 0xd8, 0xff]).buffer));
vi.mock("heic-convert", () => ({ default: heicConvert }));

import { Rasterizer } from "./rasterizer.js";

describe("Rasterizer", () => {
  it.each(["image/heic", "image/heif"])("converts %s to a single JPEG page", async (mime) => {
    const pages = await new Rasterizer().toPages(Buffer.from("x"), mime);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(heicConvert).toHaveBeenCalledWith(expect.objectContaining({ format: "JPEG" }));
  });

  it("passes JPEG and PNG through unchanged", async () => {
    const jpg = Buffer.from("jpg");
    await expect(new Rasterizer().toPages(jpg, "image/jpeg")).resolves.toEqual([jpg]);
  });
});
