import { describe, expect, it } from "vitest";
import { buildCsp, resolveS3Origin } from "./csp";

describe("resolveS3Origin", () => {
  it("defaults to the local MinIO", () => {
    expect(resolveS3Origin({})).toBe("http://localhost:9000");
  });
  it("prefers S3_PUBLIC_ENDPOINT and reduces it to an origin", () => {
    expect(
      resolveS3Origin({
        S3_PUBLIC_ENDPOINT: "https://files.example.eu/bucket/",
        NEXT_PUBLIC_S3_PUBLIC_ORIGIN: "http://x:1",
      }),
    ).toBe("https://files.example.eu");
  });
  it("falls back to NEXT_PUBLIC_S3_PUBLIC_ORIGIN, then to the default for invalid values", () => {
    expect(resolveS3Origin({ NEXT_PUBLIC_S3_PUBLIC_ORIGIN: "http://minio:9000" })).toBe(
      "http://minio:9000",
    );
    expect(resolveS3Origin({ S3_PUBLIC_ENDPOINT: "not a url" })).toBe("http://localhost:9000");
  });
});

describe("buildCsp", () => {
  const prod = buildCsp({ isDev: false, s3Origin: "https://files.example.eu" });
  const dev = buildCsp({ isDev: true, s3Origin: "https://files.example.eu" });

  it("allows the presigned storage origin for images only", () => {
    expect(prod).toMatch(/img-src [^;]*https:\/\/files\.example\.eu/);
    expect(prod).not.toMatch(/(connect|script|default)-src [^;]*files\.example\.eu/);
  });
  it("forbids framing, plugins and foreign base URIs", () => {
    expect(prod).toContain("frame-ancestors 'none'");
    expect(prod).toContain("object-src 'none'");
    expect(prod).toContain("base-uri 'self'");
  });
  it("allows eval and websockets in development only", () => {
    expect(prod).not.toMatch(/unsafe-eval|ws:/);
    expect(dev).toMatch(/unsafe-eval/);
    expect(dev).toMatch(/connect-src [^;]*ws:/);
  });
});
