import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  API_URL,
  APP_READY,
  NOT_READY_REASON,
  SAMPLE_EXPECTED,
  SAMPLE_LETTER,
  SAMPLE_LETTER_EXISTS,
  freshUser,
} from "../support/env";
import { LetterDetailDto, LetterSummaryDto, type LetterAnalysis } from "@amtsbrief/shared";
import {
  ApiErrorCode,
  IN_PROGRESS_STATUSES,
  STATUS,
  TINY_PNG,
  UPLOAD_LIMITS,
  blankPdf,
} from "../support/contract";

/**
 * Registration is rate limited (10/min per IP, docs/api.md), so the specs share two accounts per run:
 * "alice" owns the letters, "bob" is the other tenant for the IDOR checks. Each test uploads its own
 * letters, so sharing the account does not couple tests.
 */
const sessions = new Map<string, Promise<APIRequestContext>>();
function signedIn(who: "alice" | "bob" = "alice"): Promise<APIRequestContext> {
  let session = sessions.get(who);
  if (!session) {
    session = (async () => {
      const ctx = await request.newContext();
      const reg = await ctx.post(`${API_URL}/auth/register`, { data: freshUser() });
      expect(reg.status()).toBe(201); // register also sets the session cookie per docs/api.md
      return ctx;
    })();
    sessions.set(who, session);
  }
  return session;
}

test.afterAll(async () => {
  await Promise.all([...sessions.values()].map(async (s) => (await s).dispose()));
  sessions.clear();
});
const png = (name = "letter.png") => ({ file: { name, mimeType: "image/png", buffer: TINY_PNG } });

test.describe("API: letters (F2, F9, AC1.4)", () => {
  test.fixme(!APP_READY, NOT_READY_REASON);

  test("AC2.4 upload returns 201 UPLOADED within 1 s", async () => {
    const ctx = await signedIn();
    const t0 = Date.now();
    const res = await ctx.post(`${API_URL}/letters`, { multipart: png() });
    expect(Date.now() - t0).toBeLessThan(1000);
    expect(res.status()).toBe(201);
    const body = LetterSummaryDto.parse(await res.json()); // response matches the shared DTO
    expect(body.status).toBe(STATUS.UPLOADED);
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  test("AC2.1 PDF with more than 5 pages -> 422 TOO_MANY_PAGES", async () => {
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: {
        file: {
          name: "six-pages.pdf",
          mimeType: "application/pdf",
          buffer: blankPdf(UPLOAD_LIMITS.maxPages + 1),
        },
      },
    });
    expect(res.status()).toBe(422);
    expect((await res.json()).error.code).toBe("TOO_MANY_PAGES");
  });

  test("AC2.2 MIME is sniffed from magic bytes, not the extension (text named .pdf -> 415)", async () => {
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: {
        file: {
          name: "evil.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("not a pdf, just text"),
        },
      },
    });
    expect(res.status()).toBe(415);
    expect((await res.json()).error.code).toBe("UNSUPPORTED_TYPE");
  });

  test("AC2.1 unsupported type -> 415 UNSUPPORTED_TYPE", async () => {
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: { file: { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("hello") } },
    });
    expect(res.status()).toBe(415);
  });

  test("AC2.1 file > 10 MB -> 413 FILE_TOO_LARGE", async () => {
    const ctx = await signedIn();
    const big = Buffer.concat([TINY_PNG, Buffer.alloc(UPLOAD_LIMITS.maxBytes + 1)]); // valid PNG signature, over the limit
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: { file: { name: "big.png", mimeType: "image/png", buffer: big } },
    });
    expect(res.status()).toBe(413);
    expect((await res.json()).error.code).toBe("FILE_TOO_LARGE");
  });

  test("AC1.4 another user's letter is 404 (not 403) for read, file, explanation and delete", async () => {
    const owner = await signedIn();
    const other = await signedIn("bob");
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
  });

  test("unknown route -> 404 NOT_FOUND; missing letter -> 404 LETTER_NOT_FOUND (docs/api.md)", async () => {
    const ctx = await signedIn();
    const route = await ctx.get(`${API_URL}/definitely-not-a-route`);
    expect(route.status()).toBe(404);
    expect((await route.json()).error.code).toBe(ApiErrorCode.enum.NOT_FOUND);
    const letter = await ctx.get(`${API_URL}/letters/00000000-0000-4000-8000-000000000000`);
    expect(letter.status()).toBe(404);
    expect((await letter.json()).error.code).toBe(ApiErrorCode.enum.LETTER_NOT_FOUND);
  });

  test("malformed cursor -> 400 VALIDATION_ERROR (never 500)", async () => {
    const ctx = await signedIn();
    const bad = Buffer.from(JSON.stringify({ d: null, c: "garbage", i: "not-a-uuid" })).toString(
      "base64url",
    );
    const res = await ctx.get(`${API_URL}/letters?cursor=${bad}`);
    expect(res.status()).toBe(400);
    expect((await res.json()).error.code).toBe(ApiErrorCode.enum.VALIDATION_ERROR);
  });

  test("explanation status table: 202 GENERATING until READY, then 200; 409 LETTER_NOT_READY only for FAILED", async () => {
    test.setTimeout(120_000);
    const ctx = await signedIn();
    const upload = async (name: string) =>
      LetterSummaryDto.parse(
        await (
          await ctx.post(`${API_URL}/letters`, {
            multipart: { file: { name, mimeType: "image/png", buffer: TINY_PNG } },
          })
        ).json(),
      ).id;

    // Not READY yet (mock pipeline is fast, so this only asserts the contract if we catch it in time).
    const okId = await upload("finanzamt-fabricated-01.png");
    const first = await ctx.get(`${API_URL}/letters/${okId}/explanations/en`);
    expect([200, 202]).toContain(first.status()); // never 409 while the letter is still processing
    if (first.status() === 202) expect(await first.json()).toEqual({ status: "GENERATING" });
    await expect
      .poll(async () => (await ctx.get(`${API_URL}/letters/${okId}/explanations/en`)).status(), {
        timeout: 60_000,
        intervals: [1000, 2000],
      })
      .toBe(200);
    const body = await (await ctx.get(`${API_URL}/letters/${okId}/explanations/en`)).json();
    expect(body.language).toBe("en");

    // A language that has not been generated yet: 202 first (READY letter, generation in flight), then 200.
    const zh = await ctx.get(`${API_URL}/letters/${okId}/explanations/zh`);
    expect([200, 202]).toContain(zh.status());
    await expect
      .poll(async () => (await ctx.get(`${API_URL}/letters/${okId}/explanations/zh`)).status(), {
        timeout: 30_000,
        intervals: [500, 1000],
      })
      .toBe(200);

    // FAILED letter (mock OCR hook: file name contains "fail"; 4 attempts with backoff ~35 s) -> 409, "stop polling".
    const failedId = await upload("fail-test.png");
    await expect
      .poll(
        async () =>
          LetterDetailDto.parse(await (await ctx.get(`${API_URL}/letters/${failedId}`)).json())
            .status,
        { timeout: 90_000, intervals: [2000] },
      )
      .toBe(STATUS.FAILED);
    const res = await ctx.get(`${API_URL}/letters/${failedId}/explanations/en`);
    expect(res.status()).toBe(409);
    expect((await res.json()).error.code).toBe(ApiErrorCode.enum.LETTER_NOT_READY);
  });

  test("AC9.1/AC9.2 DELETE -> 204, then 404 and gone from the list", async () => {
    const ctx = await signedIn();
    const { id } = await (await ctx.post(`${API_URL}/letters`, { multipart: png() })).json();
    expect((await ctx.delete(`${API_URL}/letters/${id}`)).status()).toBe(204);
    expect((await ctx.get(`${API_URL}/letters/${id}`)).status()).toBe(404);
    const list = await (await ctx.get(`${API_URL}/letters`)).json();
    expect(list.items.map((l: { id: string }) => l.id)).not.toContain(id);
    // Storage-object absence is asserted in the api integration test (needs S3 client), see docs/testing.md.
  });

  test("AC4.2/AC4.3 mock pipeline goes UPLOADED -> ... -> READY and matches the sample's expected analysis", async () => {
    test.fixme(!SAMPLE_LETTER_EXISTS, "fabricated sample letter missing");
    const expected = JSON.parse(readFileSync(SAMPLE_EXPECTED, "utf8")) as LetterAnalysis;
    const ctx = await signedIn();
    const res = await ctx.post(`${API_URL}/letters`, {
      multipart: {
        file: {
          name: "finanzamt-fabricated-01.pdf",
          mimeType: "application/pdf",
          buffer: readFileSync(SAMPLE_LETTER),
        },
      },
    });
    expect(res.status()).toBe(201);
    const { id } = LetterSummaryDto.parse(await res.json());

    // Poll GET /letters/:id like the client does (every 2 s) and record the statuses seen.
    const seen: string[] = [];
    const deadline = Date.now() + 60_000;
    let detail = LetterDetailDto.parse(await (await ctx.get(`${API_URL}/letters/${id}`)).json());
    seen.push(detail.status);
    while (IN_PROGRESS_STATUSES.includes(detail.status) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      detail = LetterDetailDto.parse(await (await ctx.get(`${API_URL}/letters/${id}`)).json());
      if (seen.at(-1) !== detail.status) seen.push(detail.status);
    }
    expect(detail.status, `statuses seen: ${seen.join(" -> ")}`).toBe(STATUS.READY);
    // Only forward transitions of the state machine are allowed.
    const order: readonly string[] = [
      STATUS.UPLOADED,
      STATUS.OCR_PROCESSING,
      STATUS.ANALYZING,
      STATUS.READY,
    ];
    const idx = seen.map((st) => order.indexOf(st));
    expect(idx.every((v) => v >= 0)).toBe(true);
    expect([...idx].sort((x, y) => x - y)).toEqual(idx);

    expect(detail.failureReason).toBeNull();
    expect(detail.analysis).not.toBeNull();
    const analysis = detail.analysis!;
    expect(analysis.sender).toEqual(expected.sender);
    expect(analysis.urgency).toBe(expected.urgency);
    expect(analysis.deadlines.map((d) => d.date)).toEqual(expected.deadlines.map((d) => d.date));
    expect(analysis.amounts.map((m) => m.amountCents)).toEqual(
      expected.amounts.map((m) => m.amountCents),
    );
    expect(analysis.deadlines.length).toBeGreaterThan(0);
    for (const item of [...analysis.deadlines, ...analysis.amounts]) {
      expect(item.sourceQuote.length).toBeGreaterThan(0);
      expect(detail.ocrText).toContain(item.sourceQuote); // verbatim, AC4.3
    }
  });
});
