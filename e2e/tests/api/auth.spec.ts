import { expect, request, test } from "@playwright/test";
import { API_ORIGIN, API_URL, APP_READY, NOT_READY_REASON, freshUser } from "../support/env";
import { HEALTH_PATH } from "../support/contract";

test.describe("API: health and auth (F1)", () => {
  test.fixme(!APP_READY, NOT_READY_REASON);

  test("GET /health reports db, redis and storage ok", async ({ request }) => {
    const res = await request.get(`${API_ORIGIN}${HEALTH_PATH}`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "ok", redis: "ok", storage: "ok" });
  });

  test("AC1.1 register: password < 10 chars is rejected (400)", async ({ request }) => {
    const { email } = freshUser();
    const res = await request.post(`${API_URL}/auth/register`, {
      data: { email, password: "short" },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error.code).toBeTruthy(); // unified error shape
  });

  test("AC1.1 register: duplicate email -> 409 EMAIL_TAKEN", async ({ request }) => {
    const u = freshUser();
    expect((await request.post(`${API_URL}/auth/register`, { data: u })).status()).toBe(201);
    const dup = await request.post(`${API_URL}/auth/register`, { data: u });
    expect(dup.status()).toBe(409);
    expect((await dup.json()).error.code).toBe("EMAIL_TAKEN");
  });

  test("AC1.2 login sets httpOnly SameSite=Lax ab_session cookie", async ({ request }) => {
    const u = freshUser();
    await request.post(`${API_URL}/auth/register`, { data: u });
    const res = await request.post(`${API_URL}/auth/login`, { data: u });
    expect(res.status()).toBe(200);
    const setCookie = res.headers()["set-cookie"] ?? "";
    expect(setCookie).toMatch(/ab_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    if (API_URL.startsWith("https://")) expect(setCookie).toMatch(/Secure/i); // Secure can't be asserted over plain-http CI
    expect(setCookie).toMatch(/Max-Age=604800|Expires=/i); // 7 days
  });

  test("login with wrong password -> 401 INVALID_CREDENTIALS", async ({ request }) => {
    const u = freshUser();
    await request.post(`${API_URL}/auth/register`, { data: u });
    const res = await request.post(`${API_URL}/auth/login`, {
      data: { ...u, password: "wrong-password-123" },
    });
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe("INVALID_CREDENTIALS");
  });

  test("AC1.3 /letters* require a session (401)", async () => {
    const anon = await request.newContext(); // fresh context: no cookies
    for (const [method, path] of [
      ["GET", "/letters"],
      ["GET", "/letters/00000000-0000-4000-8000-000000000000"],
      ["GET", "/letters/00000000-0000-4000-8000-000000000000/file"],
      ["GET", "/letters/00000000-0000-4000-8000-000000000000/explanations/en"],
      ["DELETE", "/letters/00000000-0000-4000-8000-000000000000"],
    ] as const) {
      const res = await anon.fetch(`${API_URL}${path}`, { method, maxRedirects: 0 });
      expect(res.status(), `${method} ${path}`).toBe(401);
    }
    const upload = await anon.post(`${API_URL}/letters`, {
      multipart: { file: { name: "x.png", mimeType: "image/png", buffer: Buffer.from("x") } },
    });
    expect(upload.status()).toBe(401);
    await anon.dispose();
  });
});
