import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/generate/route";
import { GET } from "@/app/api/health/route";
import { mockGenerationResult as essay } from "@/data/mock";
import { isGenerationApiResponse } from "@/lib/generated-result";
import { parseGptEssay } from "@/lib/gpt";

const env = vi.hoisted(() => ({ ESSAY_AI: { run: vi.fn() } }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env }) }));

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
  vi.stubEnv("ESSAY_PROVIDER", "workers-ai");
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("DEEPSEEK_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  env.ESSAY_AI.run.mockReset();
});

describe("GPT essay delivery", () => {
  it("runs Workers AI once and keeps the personalized result readable in session storage", async () => {
    env.ESSAY_AI.run.mockResolvedValue({ response: essay });
    const response = await submit();
    const body = await response.json();
    expect(body.provider).toBe("workers-ai");
    expect(isGenerationApiResponse(body)).toBe(true);
    expect(body.result).toEqual(essay);
    expect(env.ESSAY_AI.run).toHaveBeenCalledTimes(1);
    const [model, input] = env.ESSAY_AI.run.mock.calls[0];
    expect(model).toBe("@cf/openai/gpt-oss-120b");
    expect(input.messages[1].content).toContain("in my own words");
    expect(input.messages[1].content).toContain("同桌");
    expect(input.response_format.type).toBe("json_schema");
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
    expect((await GET().json()).generation.mode).toBe("workers-ai");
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
    expect(env.ESSAY_AI.run).not.toHaveBeenCalled();
  });

  it("does not replace a failed request with the sample or bill a second model", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    env.ESSAY_AI.run.mockRejectedValue(new Error("private draft"));
    const response = await submit();
    const body = await response.json();
    expect(response.status).toBe(502);
    expect(body.code).toBe("provider_unavailable");
    expect(body.result).toBeUndefined();
    expect(JSON.stringify([body,errors.mock.calls])).not.toContain("private draft");
    expect(env.ESSAY_AI.run).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("parses JSON text and rejects empty or truncated answers", () => {
    expect(parseGptEssay({ response: JSON.stringify(essay) })).toEqual(essay);
    expect(() => parseGptEssay({ ...essay, sentenceBank: [] })).toThrow();
    expect(() => parseGptEssay({ status: "incomplete", output: [] })).toThrow();
  });
});
