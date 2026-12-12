import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/generate/route";
import { resetRateLimitFallbackForTests } from "@/lib/rate-limit";

const validPayload = {
  examType: "CET-4",
  difficulty: "simple",
  expressionStyle: "natural",
  questionType: "opinion",
  chineseIdea: "大学生应该合理使用人工智能工具，同时保持独立思考和事实核查能力。",
  lazyAnswers: [],
};

function jsonRequest(body: unknown, ip = crypto.randomUUID()) {
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": ip,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  resetRateLimitFallbackForTests();
  // Unit tests must never inherit a paid provider key from the shell.
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("ESSAY_PROVIDER", "");
  vi.stubEnv("DEEPSEEK_API_KEY", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("generation route request boundaries", () => {
  it("accepts a valid bounded request", async () => {
    const response = await POST(jsonRequest(validPayload));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.provider).toBe("mock");
    expect(response.headers.get("x-request-id")).toMatch(
      /^[0-9a-f-]{36}$/,
    );
  });

  it("accepts a chart prompt with familiar expressions and returns a labeled example", async () => {
    const response = await POST(jsonRequest({
      ...validPayload,
      questionType: "chart",
      chineseIdea: "图表显示两个社团的成员数量，一月分别为十人和十五人，六月分别增至十二人和二十人。",
      userExpressions: "the number of members",
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.provider).toBe("mock");
    expect(body.result.replacementSentences.chart).toHaveLength(1);
  });

  it("rejects oversized or malformed familiar expressions", async () => {
    for (const value of ["a".repeat(301), ["in my own words"]]) {
      const response = await POST(jsonRequest({ ...validPayload, userExpressions: value }));
      expect(response.status).toBe(400);
      expect((await response.json()).code).toBe("invalid_payload");
    }
  });

  it("rejects a non-array lazyAnswers value without throwing", async () => {
    const response = await POST(
      jsonRequest({ ...validPayload, lazyAnswers: { answer: "bad shape" } }),
    );

    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.code).toBe("invalid_payload");
    expect(body.requestId).toBe(response.headers.get("x-request-id"));
  });

  it("rejects an oversized idea even when lazy answers are present", async () => {
    const response = await POST(
      jsonRequest({
        ...validPayload,
        chineseIdea: "猫".repeat(801),
        lazyAnswers: ["有回答"],
      }),
    );

    expect(response.status).toBe(400);
  });

  it("rejects request bodies over 16 KiB", async () => {
    const response = await POST(
      jsonRequest({ ...validPayload, unused: "x".repeat(17 * 1024) }),
    );

    expect(response.status).toBe(413);
  });

  it("rate limits repeated generation requests", async () => {
    const ip = "203.0.113.5";
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await POST(jsonRequest(validPayload, ip));
      expect(response.status).toBe(200);
    }

    const blocked = await POST(jsonRequest(validPayload, ip));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
  });

  it("fails closed when a configured provider has invalid settings", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "paid-key-must-not-be-called");
    vi.stubEnv("DEEPSEEK_TIMEOUT_MS", "invalid");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await POST(jsonRequest(validPayload));
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.code).toBe("provider_unavailable");
    expect(body.requestId).toBe(response.headers.get("x-request-id"));
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });
});
