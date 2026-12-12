import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pdfWithPages } from "./files.js";
import { createTestApp, sessionCookie, type TestApp } from "./test-app.js";

const API = "/api/v1";
const never = () => new Promise<never>(() => undefined);

describe("upload while the queue/Redis is unavailable", () => {
  let t: TestApp;
  let cookie: string;
  beforeEach(async () => {
    t = await createTestApp();
    const res = await request(t.app.getHttpServer())
      .post(`${API}/auth/register`)
      .send({ email: "q@example.de", password: "correct-horse-battery" });
    cookie = sessionCookie(res);
  });
  afterEach(async () => {
    await t.app.close();
  });

  const upload = () =>
    request(t.app.getHttpServer())
      .post(`${API}/letters`)
      .set("Cookie", cookie)
      .attach("file", pdf, "finanzamt-fabricated-01.pdf");
  let pdf: Buffer;
  beforeEach(async () => {
    pdf = await pdfWithPages(1);
  });

  it("fails fast with 503 SERVICE_UNAVAILABLE and stores nothing when Redis does not answer", async () => {
    t.queues.ping = never;
    const started = Date.now();
    const res = await upload().expect(503);
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(res.body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(t.prisma.letters).toHaveLength(0);
    expect(t.storage.objects.size).toBe(0);
    expect(t.queues.ocr).toHaveLength(0);
  });

  it("returns 503 and compensates (row + object removed) when the enqueue fails", async () => {
    t.queues.enqueueOcr = () => Promise.reject(new Error("ECONNREFUSED"));
    const res = await upload().expect(503);
    expect(res.body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(t.prisma.letters).toHaveLength(0);
    expect(t.storage.objects.size).toBe(0);
    expect(t.queues.removed).toHaveLength(1);
  });

  it("returns 503 when the enqueue hangs", async () => {
    t.queues.enqueueOcr = never;
    await upload().expect(503);
    expect(t.prisma.letters).toHaveLength(0);
    expect(t.storage.objects.size).toBe(0);
  });

  it("still accepts uploads when the queue is healthy", async () => {
    await upload().expect(201);
  });
});
