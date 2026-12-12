import { describe, expect, it, vi } from "vitest";

import { mockGenerationResult } from "@/data/mock";
import {
  DeepSeekConfigurationError,
  getDeepSeekRuntimeStatus,
  requestEssayFromDeepSeek,
  resolveDeepSeekConfig,
} from "@/lib/deepseek";
import type { GenerationRequestPayload } from "@/types";

const payload: GenerationRequestPayload = {
  chineseIdea: "大学生应该合理使用人工智能工具。",
  difficulty: "simple",
  examType: "CET-4",
  expressionStyle: "natural",
  lazyAnswers: [],
  questionType: "opinion",
};

const validEnvironment = {
  DEEPSEEK_API_KEY: "test-key",
  DEEPSEEK_BASE_URL: "https://api.deepseek.com/",
  DEEPSEEK_MAX_TOKENS: "3000",
  DEEPSEEK_MODEL: "deepseek-v4-flash",
  DEEPSEEK_TIMEOUT_MS: "40000",
};

describe("DeepSeek runtime configuration", () => {
  it("normalizes valid bounded settings", () => {
    expect(resolveDeepSeekConfig(validEnvironment)).toEqual({
      apiKey: "test-key",
      baseUrl: "https://api.deepseek.com",
      maxTokens: 3000,
      model: "deepseek-v4-flash",
      timeoutMs: 40000,
    });
  });

  it("reports a configured but invalid provider as degraded", () => {
    const status = getDeepSeekRuntimeStatus({
      ...validEnvironment,
      DEEPSEEK_TIMEOUT_MS: "forever",
    });

    expect(status).toMatchObject({
      configured: true,
      mode: "misconfigured",
      ready: false,
    });
    expect(() =>
      resolveDeepSeekConfig({
        ...validEnvironment,
        DEEPSEEK_MAX_TOKENS: "999999",
      }),
    ).toThrow(DeepSeekConfigurationError);
  });

  it("rejects unknown models before calling the official paid endpoint", () => {
    const environment = {
      ...validEnvironment,
      DEEPSEEK_MODEL: "deepseek-v4-flahs",
    };

    expect(() => resolveDeepSeekConfig(environment)).toThrow(
      "DEEPSEEK_MODEL must be one of deepseek-v4-flash, deepseek-v4-pro",
    );
    expect(getDeepSeekRuntimeStatus(environment)).toMatchObject({
      configured: true,
      mode: "misconfigured",
      model: "deepseek-v4-flahs",
      ready: false,
    });
  });

  it("keeps unlisted model names available for explicit compatible endpoints", () => {
    expect(
      resolveDeepSeekConfig({
        ...validEnvironment,
        DEEPSEEK_BASE_URL: "http://127.0.0.1:8787/v1/",
        DEEPSEEK_MODEL: "future-compatible-model",
      }),
    ).toMatchObject({
      baseUrl: "http://127.0.0.1:8787/v1",
      model: "future-compatible-model",
    });
  });

  it("requires HTTPS when using the official DeepSeek host", () => {
    expect(() =>
      resolveDeepSeekConfig({
        ...validEnvironment,
        DEEPSEEK_BASE_URL: "http://api.deepseek.com",
      }),
    ).toThrow("DEEPSEEK_BASE_URL must use HTTPS");
  });
});

describe("DeepSeek request contract", () => {
  it("sends the exact writing prompt and familiar expressions in bounded JSON mode", async () => {
    const chineseIdea =
      '题干要求以 "AI can help students get unstuck." 开头。我想举例说明如何用 AI 梳理提纲。';
    const fetchMock = vi.fn(async () =>
      Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify(mockGenerationResult) },
          },
        ],
      }),
    );

    const result = await requestEssayFromDeepSeek(
      {
        ...payload,
        chineseIdea,
        examType: "CET-6",
        questionType: "suggestion",
        userExpressions: "  in my own words  ",
      },
      {
        config: resolveDeepSeekConfig(validEnvironment),
        fetchImpl: fetchMock as typeof fetch,
      },
    );
    const [[url, init]] = fetchMock.mock.calls as unknown as Array<
      [RequestInfo | URL, RequestInit | undefined]
    >;
    const requestBody = JSON.parse(String(init?.body));

    expect(url).toBe("https://api.deepseek.com/chat/completions");
    expect(requestBody).toMatchObject({
      max_tokens: 3000,
      model: "deepseek-v4-flash",
      response_format: { type: "json_object" },
      stream: false,
      thinking: { type: "disabled" },
    });
    const [systemMessage, userMessage] = requestBody.messages;
    expect(systemMessage).toMatchObject({
      role: "system",
      content: expect.stringContaining("题干指定首句时，范文正文按要求原样起笔"),
    });
    expect(userMessage.role).toBe("user");
    expect(JSON.parse(userMessage.content)).toMatchObject({
      chineseIdea,
      examType: "CET-6",
      questionType: "suggestion",
      userExpressions: "in my own words",
    });
    expect(result).toEqual(mockGenerationResult);
  });

  it("rejects truncated provider output before schema parsing", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        choices: [
          {
            finish_reason: "length",
            message: { content: "{}" },
          },
        ],
      }),
    );

    await expect(
      requestEssayFromDeepSeek(payload, {
        config: resolveDeepSeekConfig(validEnvironment),
        fetchImpl: fetchMock as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "incomplete_response" });
  });
});
