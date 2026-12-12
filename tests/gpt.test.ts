import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/generate/route";
import { GET } from "@/app/api/health/route";
import { mockGenerationResult as essay } from "@/data/mock";
import { isGenerationApiResponse } from "@/lib/generated-result";
import { parseGptEssay } from "@/lib/gpt";
import { resetRateLimitFallbackForTests } from "@/lib/rate-limit";

const submit = () => POST(new Request("https://miaomiao.eren9523.fun/api/generate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    examType: "CET-6", difficulty: "simple", expressionStyle: "natural", questionType: "opinion",
    chineseIdea: "一篇作文交给同桌先读一遍，才能发现自己漏写了哪个环节。",
    userExpressions: "in my own words",
  }),
}));

beforeEach(() => {
  resetRateLimitFallbackForTests();
  vi.stubEnv("ESSAY_PROVIDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("DEEPSEEK_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GPT essay delivery", () => {
  it("keeps production closed without a key, even if another model is configured", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "other-provider");
    expect(GET().status).toBe(503);
    const response = await submit();
    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe("provider_not_configured");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("prefers the direct Responses API when its secret is set and only extracts final text", async () => {
    vi.stubEnv("OPENAI_API_KEY", "never-in-results");
    vi.mocked(fetch).mockResolvedValue(Response.json({
      status: "completed",
      output: [{type:"reasoning"}, {type:"message", role:"assistant", content:[
        {type:"output_text", text: JSON.stringify(essay)},
      ]}],
    }));
    const body = await (await submit()).json();
    expect(body.provider).toBe("openai");
    expect(isGenerationApiResponse(body)).toBe(true);
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect(JSON.parse(String(options?.body))).toMatchObject({
      model: "gpt-5.4-mini", store: false, text: {format: {type:"json_schema",strict:true}},
    });
    expect(JSON.stringify([body, await GET().json()])).not.toContain("never-in-results");
    const input = JSON.parse(String(options?.body)).input;
    expect(input[1].content).toContain("in my own words");
    expect(input[1].content).toContain("同桌");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not replace failures with the sample or send another request", async () => {
    vi.stubEnv("OPENAI_API_KEY", "never-in-results");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(fetch).mockResolvedValue(Response.json({ error: "private draft" }, {status: 429}));
    const response = await submit();
    const body = await response.json();
    expect(response.status).toBe(502);
    expect(body.code).toBe("provider_unavailable");
    expect(body.result).toBeUndefined();
    expect(JSON.stringify([body,errors.mock.calls])).not.toContain("private draft");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("uses Workers-compatible manual redirects and stops on 307", async () => {
    vi.stubEnv("OPENAI_API_KEY", "never-in-results");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(fetch).mockResolvedValue(Response.redirect("https://example.invalid/", 307));
    const response = await submit();
    expect(fetch).toHaveBeenCalledWith("https://api.openai.com/v1/responses",
      expect.objectContaining({ redirect: "manual", cache: "no-store" }));
    expect(fetch).toHaveBeenCalledOnce();
    expect(response.status).toBe(502);
    expect((await response.json()).code).toBe("provider_unavailable");
  });

  it.each([
    [429, "insufficient_quota", "provider_quota"],
    [429, "credit_balance_exhausted", "provider_quota"],
    [429, "project_spend_limit_exceeded", "provider_quota"],
    [429, "rate_limit_exceeded", "provider_busy"],
    [403, "access_denied", "provider_access"],
    [400, "invalid_json_schema", "provider_request"],
  ] as const)("classifies HTTP %i %s without exposing the upstream body", async (status, reason, code) => {
    vi.stubEnv("OPENAI_API_KEY", "never-in-results");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(fetch).mockResolvedValue(Response.json({
      error: { code: reason, message: "private draft" },
    }, { status }));
    const response = await submit();
    const body = await response.json();
    expect(response.status).toBe(502);
    expect(body.code).toBe(code);
    expect(body.message).toContain("输入已保留");
    expect(JSON.stringify([body, errors.mock.calls])).not.toContain("private draft");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects refusals and truncated answers", () => {
    expect(() => parseGptEssay({ status: "completed", output: [{
      type: "message", role: "assistant", content: [{type:"refusal", refusal:"unavailable"}],
    }] })).toThrow();
    expect(() => parseGptEssay({ status: "incomplete", output: [] })).toThrow();
  });
});
