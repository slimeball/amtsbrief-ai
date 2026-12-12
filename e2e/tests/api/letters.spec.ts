import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import { API_URL, APP_READY, NOT_READY_REASON, SAMPLE_LETTER, SAMPLE_LETTER_EXISTS, freshUser } from "../support/env";
import { TINY_PNG } from "../support/contract";

async function signedIn(): Promise<APIRequestContext> {
  const ctx = await request.newContext();
  const u = freshUser();
  const reg = await ctx.post(`${API_URL}/auth/register`, { data: u });
  expect(reg.status()).toBe(201); // register also sets the session cookie per docs/api.md
  return ctx;
}
const png = (name = "letter.png") => ({ file: { name, mimeType: "image/png", buffer: TINY_PNG } });

test.describe("API: letters (F2, F9, AC1.4)", () => {
  test.fixme(!APP_READY, NOT_READY_REASON);

  test("AC2.4 upload returns 201 UPLOADED within 1 s", async () => {
    const ctx = await signedIn();
    const t0 = Date.now();
    const res = await ctx.post(`${API_URL}/letters`, { multipart: png() });
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("UPLOADED");
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    await ctx.dispose();
  });

  test("AC2.2 MIME is sniffed from magic bytes, not the extension (text named .pdf -> 415)", async () => {
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: { file: { name: "evil.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf, just text") } },
    });
    expect(res.status()).toBe(415);
    expect((await res.json()).error.code).toBe("UNSUPPORTED_TYPE");
    await ctx.dispose();
  });

  test("AC2.1 unsupported type -> 415 UNSUPPORTED_TYPE", async () => {
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: { file: { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("hello") } },
    });
    expect(res.status()).toBe(415);
    await ctx.dispose();
  });

  test("AC2.1 file > 10 MB -> 413 FILE_TOO_LARGE", async () => {
    const ctx = await signedIn();
    const big = Buffer.concat([TINY_PNG, Buffer.alloc(10 * 1024 * 1024 + 1)]); // valid PNG signature, over the limit
    const res = await ctx.post(`${API_URL}/letters`, { multipart: { file: { name: "big.png", mimeType: "image/png", buffer: big } } });
    expect(res.status()).toBe(413);
    expect((await res.json()).error.code).toBe("FILE_TOO_LARGE");
    await ctx.dispose();
  });

  test("AC1.4 another user's letter is 404 (not 403) for read, file, explanation and delete", async () => {
    const owner = await signedIn();
    const other = await signedIn();
    const { id } = await (await owner.post(`${API_URL}/letters`, { multipart: png() })).json();
    for (const [method, path] of [
      ["GET", `/letters/${id}`],
      ["GET", `/letters/${id}/file`],
      ["GET", `/letters/${id}/explanations/en`],
      ["DELETE", `/letters/${id}`],
    ] as const) {
      const res = await other.fetch(`${API_URL}${path}`, { method, maxRedirects: 0 });
      expect(res.status(), `${method} ${path}`).toBe(404);
    }
    expect((await owner.get(`${API_URL}/letters/${id}`)).status()).toBe(200); // still intact for the owner
    await owner.dispose();
    await other.dispose();
  });

  test("AC2.3 /file is a 302 to a short-lived presigned URL, never a public object", async () => {
    const ctx = await signedIn();
    const { id } = await (await ctx.post(`${API_URL}/letters`, { multipart: png() })).json();
    const res = await ctx.get(`${API_URL}/letters/${id}/file`, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    const location = res.headers()["location"];
    expect(location).toMatch(/X-Amz-(Signature|Expires)/i);
    const anonymousBucketRead = await (await request.newContext()).get(location.split("?")[0]);
    expect(anonymousBucketRead.status()).toBeGreaterThanOrEqual(400); // unsigned URL must be refused
    await ctx.dispose();
  });

  test("AC9.1/AC9.2 DELETE -> 204, then 404 and gone from the list", async () => {
    const ctx = await signedIn();
    const { id } = await (await ctx.post(`${API_URL}/letters`, { multipart: png() })).json();
    expect((await ctx.delete(`${API_URL}/letters/${id}`)).status()).toBe(204);
    expect((await ctx.get(`${API_URL}/letters/${id}`)).status()).toBe(404);
    const list = await (await ctx.get(`${API_URL}/letters`)).json();
    expect(list.items.map((l: { id: string }) => l.id)).not.toContain(id);
    // Storage-object absence is asserted in the api integration test (needs S3 client), see docs/testing.md.
    await ctx.dispose();
  });

  test("AC4.2/AC4.3 mock pipeline reaches READY with sourceQuote on every deadline and amount", async () => {
    test.fixme(!SAMPLE_LETTER_EXISTS, "fabricated sample letter missing (brief-pm)");
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: { file: { name: "sample.pdf", mimeType: "application/pdf", buffer: readFileSync(SAMPLE_LETTER) } },
    });
    const { id } = await res.json();
    await expect
      .poll(async () => (await (await ctx.get(`${API_URL}/letters/${id}`)).json()).status, { timeout: 60_000, intervals: [1000, 2000] })
      .toBe("READY");
    const detail = await (await ctx.get(`${API_URL}/letters/${id}`)).json();
    expect(detail.analysis.deadlines.length).toBeGreaterThan(0);
    for (const item of [...detail.analysis.deadlines, ...detail.analysis.amounts]) {
      expect(item.sourceQuote.length).toBeGreaterThan(0);
      expect(detail.ocrText).toContain(item.sourceQuote); // verbatim, AC4.3
    }
    await ctx.dispose();
  });
});
