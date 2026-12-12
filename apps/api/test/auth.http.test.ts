import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, sessionCookie, type TestApp } from "./test-app.js";

const API = "/api/v1";
const creds = { email: "Anna@Example.de", password: "correct-horse-battery" };

describe("auth (HTTP)", () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await createTestApp();
  });
  afterEach(async () => {
    await t.app.close();
  });

  it("registers, sets an httpOnly Secure SameSite=Lax cookie, and never returns the hash", async () => {
    const res = await request(t.app.getHttpServer())
      .post(`${API}/auth/register`)
      .send(creds)
      .expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      email: "anna@example.de",
      uiLocale: "en",
      createdAt: expect.any(String),
    });
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0]!;
    expect(cookie).toMatch(/ab_session=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Max-Age=604800/);
    expect(t.prisma.users[0]!.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("rejects short passwords with the unified error shape", async () => {
    const res = await request(t.app.getHttpServer())
      .post(`${API}/auth/register`)
      .send({ email: "a@b.de", password: "short" })
      .expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.issues[0].path).toBe("password");
  });

  it("returns 409 EMAIL_TAKEN for a duplicate email (case-insensitive)", async () => {
    const http = request(t.app.getHttpServer());
    await http.post(`${API}/auth/register`).send(creds).expect(201);
    const res = await http
      .post(`${API}/auth/register`)
      .send({ ...creds, email: "anna@example.DE" })
      .expect(409);
    expect(res.body).toEqual({ error: { code: "EMAIL_TAKEN", message: expect.any(String) } });
  });

  it("logs in, reads /me with the cookie, and logs out", async () => {
    const http = request(t.app.getHttpServer());
    await http.post(`${API}/auth/register`).send(creds).expect(201);
    const login = await http.post(`${API}/auth/login`).send(creds).expect(200);
    const me = await http.get(`${API}/auth/me`).set("Cookie", sessionCookie(login)).expect(200);
    expect(me.body.email).toBe("anna@example.de");
    const out = await http.post(`${API}/auth/logout`).expect(204);
    expect(String(out.headers["set-cookie"])).toMatch(/ab_session=;/);
  });

  it("returns 401 INVALID_CREDENTIALS for a wrong password or unknown email", async () => {
    const http = request(t.app.getHttpServer());
    await http.post(`${API}/auth/register`).send(creds).expect(201);
    const a = await http
      .post(`${API}/auth/login`)
      .send({ ...creds, password: "wrong-password!" })
      .expect(401);
    const b = await http
      .post(`${API}/auth/login`)
      .send({ email: "nobody@example.de", password: "whatever-123" })
      .expect(401);
    expect(a.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(b.body).toEqual(a.body);
  });

  it("returns 401 for /me without or with a forged cookie", async () => {
    const http = request(t.app.getHttpServer());
    await http.get(`${API}/auth/me`).expect(401);
    const res = await http
      .get(`${API}/auth/me`)
      .set("Cookie", "ab_session=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.")
      .expect(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rate-limits login to 5 attempts per minute per IP+email", async () => {
    const http = request(t.app.getHttpServer());
    for (let i = 0; i < 5; i++) await http.post(`${API}/auth/login`).send(creds).expect(401);
    const res = await http.post(`${API}/auth/login`).send(creds).expect(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    // A different email from the same IP is tracked separately.
    await http
      .post(`${API}/auth/login`)
      .send({ ...creds, email: "other@example.de" })
      .expect(401);
  });
});
