import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EXE, heifWithBrand, pdfWithPages } from "./files.js";
import { createTestApp, sessionCookie, type TestApp } from "./test-app.js";

const API = "/api/v1";

async function signUp(t: TestApp, email: string): Promise<string> {
  const res = await request(t.app.getHttpServer())
    .post(`${API}/auth/register`)
    .send({ email, password: "correct-horse-battery", uiLocale: "zh" });
  return sessionCookie(res);
}

describe("letters (HTTP)", () => {
  let t: TestApp;
  let cookie: string;
  beforeEach(async () => {
    t = await createTestApp();
    cookie = await signUp(t, "anna@example.de");
  });
  afterEach(async () => {
    await t.app.close();
  });

  const upload = (buf: Buffer, name = "finanzamt-fabricated-01.pdf", c = cookie) =>
    request(t.app.getHttpServer())
      .post(`${API}/letters`)
      .set("Cookie", c)
      .attach("file", buf, name);

  it("requires a session on every /letters endpoint (AC1.3)", async () => {
    const http = request(t.app.getHttpServer());
    const id = "00000000-0000-4000-8000-000000000000";
    for (const r of [
      http.get(`${API}/letters`),
      http.get(`${API}/letters/${id}`),
      http.delete(`${API}/letters/${id}`),
      http.post(`${API}/letters`),
    ]) {
      const res = await r.expect(401);
      expect(res.body.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("uploads a PDF: 201 UPLOADED, private storage key, OCR job with the UI-language default (AC2.3, AC2.4, AC5.1)", async () => {
    const res = await upload(await pdfWithPages(2)).expect(201);
    expect(res.body).toMatchObject({
      status: "UPLOADED",
      originalName: "finanzamt-fabricated-01.pdf",
      urgency: null,
      nextDeadline: null,
    });
    const letter = t.prisma.letters[0]!;
    expect(letter.storageKey).toBe(
      `users/${letter.userId as string}/letters/${res.body.id}/original.pdf`,
    );
    expect(letter.pageCount).toBe(2);
    expect(t.storage.objects.has(letter.storageKey as string)).toBe(true);
    expect(t.queues.ocr).toEqual([{ letterId: res.body.id, explainLang: "zh" }]);
  });

  it("returns 415 / 422 / 400 with the unified error shape", async () => {
    expect((await upload(EXE, "letter.pdf").expect(415)).body.error.code).toBe("UNSUPPORTED_TYPE");
    expect((await upload(await pdfWithPages(6)).expect(422)).body.error).toMatchObject({
      code: "TOO_MANY_PAGES",
      details: { maxPages: 5, pageCount: 6 },
    });
    const noFile = await request(t.app.getHttpServer())
      .post(`${API}/letters`)
      .set("Cookie", cookie)
      .field("explainLang", "en")
      .expect(400);
    expect(noFile.body.error.code).toBe("FILE_REQUIRED");
    expect(t.storage.objects.size).toBe(0);
  });

  it("returns 413 FILE_TOO_LARGE above 10 MB", async () => {
    const res = await upload(Buffer.alloc(10 * 1024 * 1024 + 10)).expect(413);
    expect(res.body.error.code).toBe("FILE_TOO_LARGE");
  });

  it("hides other users' letters with 404, never 403 (AC1.4)", async () => {
    const { body } = await upload(await pdfWithPages(1)).expect(201);
    const other = await signUp(t, "eve@example.de");
    const http = request(t.app.getHttpServer());
    for (const path of [
      `/letters/${body.id}`,
      `/letters/${body.id}/file`,
      `/letters/${body.id}/explanations/en`,
    ]) {
      expect(
        (
          await http
            .get(API + path)
            .set("Cookie", other)
            .expect(404)
        ).body.error.code,
      ).toBe("LETTER_NOT_FOUND");
    }
    await http.delete(`${API}/letters/${body.id}`).set("Cookie", other).expect(404);
    await http.get(`${API}/letters/not-a-uuid`).set("Cookie", cookie).expect(404);
    const list = await http.get(`${API}/letters`).set("Cookie", other).expect(200);
    expect(list.body).toEqual({ items: [], nextCursor: null });
  });

  it("lists, shows detail, redirects to a presigned URL", async () => {
    const { body } = await upload(await pdfWithPages(1)).expect(201);
    const http = request(t.app.getHttpServer());
    const list = await http.get(`${API}/letters?limit=10`).set("Cookie", cookie).expect(200);
    expect(list.body.items.map((i: { id: string }) => i.id)).toEqual([body.id]);
    const detail = await http.get(`${API}/letters/${body.id}`).set("Cookie", cookie).expect(200);
    expect(detail.body).toMatchObject({
      id: body.id,
      mimeType: "application/pdf",
      pageCount: 1,
      ocrText: null,
      analysis: null,
      failureReason: null,
    });
    const file = await http.get(`${API}/letters/${body.id}/file`).set("Cookie", cookie).expect(302);
    expect(file.headers.location).toMatch(/X-Amz-Expires=300/);
    await http.get(`${API}/letters?limit=0`).set("Cookie", cookie).expect(400);
  });

  it("deletes the letter, its storage objects and derived data (AC9.1, AC9.2)", async () => {
    const { body } = await upload(await pdfWithPages(1)).expect(201);
    t.prisma.analyses.push({ id: "a", letterId: body.id });
    t.prisma.explanations.push({ id: "e", letterId: body.id, language: "en" });
    const http = request(t.app.getHttpServer());
    await http.delete(`${API}/letters/${body.id}`).set("Cookie", cookie).expect(204);
    expect(t.storage.objects.size).toBe(0);
    expect(t.prisma.analyses).toHaveLength(0);
    expect(t.prisma.explanations).toHaveLength(0);
    expect(t.queues.removed).toEqual([body.id]);
    expect(t.queues.ocr).toEqual([]);
    await http.get(`${API}/letters/${body.id}`).set("Cookie", cookie).expect(404);
    expect((await http.get(`${API}/letters`).set("Cookie", cookie)).body.items).toEqual([]);
  });

  it("explanations: 202 GENERATING (and enqueues) when READY but uncached, 200 when cached", async () => {
    const { body } = await upload(await pdfWithPages(1)).expect(201);
    const http = request(t.app.getHttpServer());
    t.prisma.letters[0]!.status = "READY";
    expect(
      (
        await http
          .get(`${API}/letters/${body.id}/explanations/de_simple`)
          .set("Cookie", cookie)
          .expect(202)
      ).body,
    ).toEqual({ status: "GENERATING" });
    expect(t.queues.explain).toEqual([{ letterId: body.id, language: "de_simple" }]);
    t.prisma.explanations.push({
      id: "e",
      letterId: body.id,
      language: "de_simple",
      data: { language: "de_simple", summary: "x" },
    });
    expect(
      (
        await http
          .get(`${API}/letters/${body.id}/explanations/de_simple`)
          .set("Cookie", cookie)
          .expect(200)
      ).body.summary,
    ).toBe("x");
    await http.get(`${API}/letters/${body.id}/explanations/fr`).set("Cookie", cookie).expect(400);
  });

  it("explanations: 202 GENERATING while the letter is being processed, 409 LETTER_NOT_READY only for FAILED", async () => {
    const { body } = await upload(await pdfWithPages(1)).expect(201);
    const http = request(t.app.getHttpServer());
    for (const status of ["UPLOADED", "OCR_PROCESSING", "ANALYZING"]) {
      t.prisma.letters[0]!.status = status;
      const res = await http
        .get(`${API}/letters/${body.id}/explanations/en`)
        .set("Cookie", cookie)
        .expect(202);
      expect(res.body).toEqual({ status: "GENERATING" });
    }
    expect(t.queues.explain).toEqual([]);
    t.prisma.letters[0]!.status = "FAILED";
    const res = await http
      .get(`${API}/letters/${body.id}/explanations/en`)
      .set("Cookie", cookie)
      .expect(409);
    expect(res.body.error.code).toBe("LETTER_NOT_READY");
  });

  it("unknown routes use the unified error shape with a contract error code", async () => {
    const res = await request(t.app.getHttpServer()).get(`${API}/nope`).expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
    await request(t.app.getHttpServer())
      .get(`${API}/letters/00000000-0000-4000-8000-000000000000`)
      .set("Cookie", cookie)
      .expect(404)
      .expect((r) => expect(r.body.error.code).toBe("LETTER_NOT_FOUND"));
  });

  it("accepts HEIF uploads (brand mif1) and stores them as .heif", async () => {
    const res = await upload(heifWithBrand("mif1"), "IMG_0001.HEIF").expect(201);
    expect(res.body.status).toBe("UPLOADED");
    expect(t.prisma.letters[0]).toMatchObject({ mimeType: "image/heif" });
    expect(String(t.prisma.letters[0]!.storageKey)).toMatch(/original\.heif$/);
    expect(t.queues.ocr).toHaveLength(1);
  });

  it('GET /health is 503 degraded with per-dependency "down" when redis is unreachable', async () => {
    t.queues.ping = () => Promise.reject(new Error("ECONNREFUSED"));
    const res = await request(t.app.getHttpServer()).get("/health").expect(503);
    expect(res.body).toEqual({ status: "degraded", db: "ok", redis: "down", storage: "ok" });
  });

  it("serves GET /health at the root, outside /api/v1", async () => {
    const res = await request(t.app.getHttpServer()).get("/health").expect(200);
    expect(res.body).toEqual({ status: "ok", db: "ok", redis: "ok", storage: "ok" });
    await request(t.app.getHttpServer()).get(`${API}/health`).expect(404);
  });
});
