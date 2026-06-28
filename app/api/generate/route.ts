import { mockGenerationResult } from "@/data/mock";
import { isDeepSeekConfigured, requestEssayFromDeepSeek } from "@/lib/deepseek";
import { appPersistence } from "@/lib/persistence";
import { validateChineseIdea } from "@/lib/validate";
import type { GenerationApiResponse, GenerationRequestPayload } from "@/types";

export const runtime = "edge";

const noStoreHeaders = { "Cache-Control": "no-store" };

function jsonResponse(body: unknown, init?: ResponseInit) {
  return Response.json(body, {
    ...init,
    headers: {
      ...noStoreHeaders,
      ...init?.headers,
    },
  });
}

function isGenerationPayload(value: unknown): value is GenerationRequestPayload {
  if (!value || typeof value !== "object") {
    return false;
  }

  const payload = value as Partial<GenerationRequestPayload>;

  return (
    (payload.examType === "CET-4" || payload.examType === "CET-6") &&
    (payload.difficulty === "simple" || payload.difficulty === "complex") &&
    (payload.expressionStyle === "natural" ||
      payload.expressionStyle === "advanced") &&
    ["opinion", "phenomenon", "suggestion", "experience", "application"].includes(
      String(payload.questionType),
    ) &&
    typeof payload.chineseIdea === "string"
  );
}

export async function POST(request: Request) {
  const payload = (await request.json().catch(() => null)) as unknown;

  if (!isGenerationPayload(payload)) {
    return jsonResponse({ message: "生成参数不完整。" }, { status: 400 });
  }

  const hasLazyAnswer = payload.lazyAnswers?.some(
    (answer) => answer.trim().length > 0,
  );
  const validation = validateChineseIdea(payload.chineseIdea);

  if (!validation.ok && !hasLazyAnswer) {
    return jsonResponse({ message: validation.message }, { status: 400 });
  }

  const provider = isDeepSeekConfigured() ? "deepseek" : "mock";
  const result =
    provider === "deepseek"
      ? await requestEssayFromDeepSeek(payload).catch((error: unknown) => {
          console.error(error);
          return null;
        })
      : mockGenerationResult;

  if (!result) {
    return jsonResponse(
      { message: "生成服务暂时不可用，请稍后再试。" },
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

  return jsonResponse(response);
}
