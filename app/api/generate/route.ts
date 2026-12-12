import { mockGenerationResult } from "@/data/mock";
import { requestEssayFromDeepSeek } from "@/lib/deepseek";
import { EssayApiError, generationStatus, requestGptEssay } from "@/lib/gpt";
import { appPersistence } from "@/lib/persistence";
import { checkRateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/request-json";
import { validateChineseIdea } from "@/lib/validate";
import { questionTypeLabels } from "@/types";
import type { GenerationApiResponse, GenerationRequestPayload } from "@/types";

const MAX_IDEA_CHARACTERS = 800;
const MAX_EXPRESSION_CHARACTERS = 300;
const MAX_LAZY_ANSWERS = 8;
const MAX_LAZY_ANSWER_CHARACTERS = 500;

function jsonResponse(
  body: unknown,
  requestId: string,
  init?: ResponseInit,
) {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Request-Id", requestId);

  return Response.json(body, {
    ...init,
    headers,
  });
}

function isGenerationPayload(
  value: unknown,
): value is GenerationRequestPayload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const payload = value as Partial<GenerationRequestPayload>;
  const lazyAnswersAreValid =
    payload.lazyAnswers === undefined ||
    (Array.isArray(payload.lazyAnswers) &&
      payload.lazyAnswers.length <= MAX_LAZY_ANSWERS &&
      payload.lazyAnswers.every(
        (answer) =>
          typeof answer === "string" &&
          Array.from(answer).length <= MAX_LAZY_ANSWER_CHARACTERS,
      ));

  return (
    (payload.examType === "CET-4" || payload.examType === "CET-6") &&
    (payload.difficulty === "simple" || payload.difficulty === "complex") &&
    (payload.expressionStyle === "natural" ||
      payload.expressionStyle === "advanced") &&
    typeof payload.questionType === "string" &&
    Object.hasOwn(questionTypeLabels, payload.questionType) &&
    typeof payload.chineseIdea === "string" &&
    Array.from(payload.chineseIdea).length <= MAX_IDEA_CHARACTERS &&
    (payload.userExpressions === undefined ||
      (typeof payload.userExpressions === "string" &&
        Array.from(payload.userExpressions).length <= MAX_EXPRESSION_CHARACTERS)) &&
    lazyAnswersAreValid
  );
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  const allowed = await checkRateLimit(request, {
    bindingName: "GENERATE_RATE_LIMITER",
    fallbackLimit: 6,
    periodSeconds: 60,
    routeKey: "generate",
  });
  if (!allowed) {
    return jsonResponse(
      {
        code: "rate_limited",
        message: "生成请求过于频繁，请稍后再试。",
        requestId,
      },
      requestId,
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const body = await readJsonBody(request, 16 * 1024);
  if (!body.ok) {
    return jsonResponse(
      {
        code: body.status === 413 ? "body_too_large" : "invalid_json",
        message: body.message,
        requestId,
      },
      requestId,
      { status: body.status },
    );
  }

  const payload = body.value;
  if (!isGenerationPayload(payload)) {
    return jsonResponse(
      {
        code: "invalid_payload",
        message: "生成参数无效或内容过长。",
        requestId,
      },
      requestId,
      { status: 400 },
    );
  }

  const hasLazyAnswer = payload.lazyAnswers?.some(
    (answer) => answer.trim().length > 0,
  );
  const validation = validateChineseIdea(payload.chineseIdea);

  if (!validation.ok && !hasLazyAnswer) {
    return jsonResponse(
      { code: "invalid_idea", message: validation.message, requestId },
      requestId,
      { status: 400 },
    );
  }

  const runtime = generationStatus();
  const provider = runtime.mode;
  if (provider === "misconfigured" && !runtime.configured) {
    return jsonResponse({
      code: "provider_not_configured",
      message: "本站尚未配置 OpenAI 密钥。你的输入仍在此页，服务开通后可直接重试。",
      requestId,
    }, requestId, { status: 503 });
  }
  let result;
  try {
    if (provider === "misconfigured") throw new Error("Missing provider configuration");
    if (provider === "mock") result = mockGenerationResult;
    else if (provider === "deepseek") result = await requestEssayFromDeepSeek(payload);
    else result = await requestGptEssay(payload);
  } catch (error) {
    // Provider errors may include submitted text. Log only the category.
    if (error instanceof EssayApiError) {
      const { code, status, message } = error;
      console.error("Essay generation failed", { provider, code, status, requestId });
      return jsonResponse({ code, message, requestId }, requestId, { status: 502 });
    }
    const code = error instanceof Error && /^(Invalid essay structure|Incomplete generation|No final text|Missing provider configuration)$/.test(error.message)
      ? error.message : error instanceof SyntaxError ? "invalid_json" : "provider_failure";
    console.error("Essay generation failed", { provider, code, requestId });
    return jsonResponse(
      {
        code: "provider_unavailable",
        message: "生成服务暂时不可用，请稍后再试。",
        requestId,
      },
      requestId,
      { status: 502 },
    );
  }

  const response: GenerationApiResponse = {
    id: crypto.randomUUID(),
    provider,
    result,
    createdAt: new Date().toISOString(),
  };

  await appPersistence.recordGeneration({
    id: response.id,
    provider,
    createdAt: response.createdAt,
    payload,
  });

  return jsonResponse(response, requestId);
}
