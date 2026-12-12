import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/health/route";

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("ESSAY_PROVIDER", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("health route", () => {
  it("reports the zero-cost mock mode as ready without exposing secrets", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "");

    const response = GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBe(body.requestId);
    expect(body).toMatchObject({
      generation: {
        configured: false,
        mode: "mock",
        ready: true,
      },
      schemaVersion: 1,
      status: "ok",
    });
  });

  it("returns 503 for an invalid paid-provider configuration", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "secret-value-must-not-leak");
    vi.stubEnv("DEEPSEEK_TIMEOUT_MS", "invalid");

    const response = GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({
      generation: {
        configured: true,
        mode: "misconfigured",
        ready: false,
      },
      status: "degraded",
    });
    expect(JSON.stringify(body)).not.toContain("secret-value-must-not-leak");
  });

  it("returns 503 for a typo in an official paid model before generation", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "secret-value-must-not-leak");
    vi.stubEnv("DEEPSEEK_BASE_URL", "https://api.deepseek.com");
    vi.stubEnv("DEEPSEEK_MODEL", "deepseek-v4-flahs");

    const response = GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toMatchObject({
      generation: {
        configured: true,
        mode: "misconfigured",
        model: "deepseek-v4-flahs",
        ready: false,
      },
      status: "degraded",
    });
    expect(JSON.stringify(body)).not.toContain("secret-value-must-not-leak");
  });
});
