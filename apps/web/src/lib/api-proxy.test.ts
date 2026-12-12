// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { MAX_PROXY_BODY_BYTES, proxyToApi } from "./api-proxy";

function upstream(response: Response) {
  return vi.fn<typeof fetch>().mockResolvedValue(response);
}

describe("proxyToApi", () => {
  it("rejects a declared Content-Length above the upload limit with 413 FILE_TOO_LARGE, without forwarding", async () => {
    const fetchMock = upstream(new Response(null, { status: 201 }));
    const request = new Request("http://web/api/v1/letters", {
      method: "POST",
      body: "x",
      headers: { "content-length": String(MAX_PROXY_BODY_BYTES + 1) },
    });
    const res = await proxyToApi(request, "http://api:4000", fetchMock);
    expect(res.status).toBe(413);
    expect((await res.json()).error.code).toBe("FILE_TOO_LARGE");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards a body at the limit", async () => {
    const fetchMock = upstream(new Response(null, { status: 201 }));
    const request = new Request("http://web/api/v1/letters", {
      method: "POST",
      body: "x",
      headers: { "content-length": String(MAX_PROXY_BODY_BYTES) },
    });
    expect((await proxyToApi(request, "http://api:4000", fetchMock)).status).toBe(201);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("answers 502 in the API error shape when API_PROXY_TARGET is missing", async () => {
    const res = await proxyToApi(
      new Request("http://web/api/v1/letters"),
      undefined,
      upstream(new Response()),
    );
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("INTERNAL_ERROR");
  });

  it("forwards path, query and cookies, and drops hop-by-hop/expect headers", async () => {
    const fetchMock = upstream(Response.json({ items: [] }));
    const request = new Request("http://web/api/v1/letters?limit=2", {
      headers: { cookie: "ab_session=abc", expect: "100-continue", connection: "keep-alive" },
    });
    const res = await proxyToApi(request, "http://api:4000", fetchMock);
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe("http://api:4000/api/v1/letters?limit=2");
    const sent = new Headers(init.headers);
    expect(sent.get("cookie")).toBe("ab_session=abc");
    expect(sent.has("expect")).toBe(false);
    expect(init.redirect).toBe("manual");
    expect(await res.json()).toEqual({ items: [] });
  });

  it("streams request bodies instead of buffering them", async () => {
    const fetchMock = upstream(new Response(null, { status: 204 }));
    const request = new Request("http://web/api/v1/letters", {
      method: "POST",
      body: "payload",
      duplex: "half",
    } as RequestInit);
    await proxyToApi(request, "http://api:4000", fetchMock);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit & { duplex?: string };
    expect(init.duplex).toBe("half");
    expect(init.body).toBeInstanceOf(ReadableStream);
  });

  it("passes 302 redirects and every Set-Cookie header through", async () => {
    const headers = new Headers({ location: "http://minio:9000/b/o?sig=1" });
    headers.append("set-cookie", "a=1; HttpOnly");
    headers.append("set-cookie", "b=2");
    const res = await proxyToApi(
      new Request("http://web/api/v1/letters/1/file"),
      "http://api:4000",
      upstream(new Response(null, { status: 302, headers })),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("http://minio:9000/b/o?sig=1");
    expect(res.headers.getSetCookie()).toEqual(["a=1; HttpOnly", "b=2"]);
  });

  it("turns network failures into 502 INTERNAL_ERROR", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    const res = await proxyToApi(
      new Request("http://web/api/v1/auth/me"),
      "http://api:4000",
      failing,
    );
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe("INTERNAL_ERROR");
  });
});
