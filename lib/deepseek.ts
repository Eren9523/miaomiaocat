import type { GenerationRequestPayload, GenerationResult } from "@/types";
import { parseGenerationResultJson } from "@/lib/generation-result-schema";

type DeepSeekMessage = {
  role: "system" | "user";
  content: string;
};

type DeepSeekChatResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

const DEEPSEEK_BASE_URL =
  process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-v4-flash";
const DEEPSEEK_TIMEOUT_MS = Number(process.env.DEEPSEEK_TIMEOUT_MS ?? 35000);

export function isDeepSeekConfigured() {
  return Boolean(process.env.DEEPSEEK_API_KEY);
}

export function buildEssayGenerationMessages(
  payload: GenerationRequestPayload,
): DeepSeekMessage[] {
  return [
    {
      role: "system",
      content:
        "你是一个四六级作文模板助手。请只输出 JSON：一个合法 JSON object，不要输出 Markdown。字段必须匹配 GenerationResult：diagnosis、template、sentenceBank、replacementSentences、sampleEssay、memorizationVersion。replacementSentences 必须包含 opinion、phenomenon、suggestion、experience、application 五类。不要承诺考试结果，不要使用任何结果保证、玄学暗示或夸大承诺类表达。",
    },
    {
      role: "user",
      content: JSON.stringify(
        {
          task: "根据中文想法生成可背诵、可替换的四六级作文模板",
          examType: payload.examType,
          difficulty: payload.difficulty,
          expressionStyle: payload.expressionStyle,
          questionType: payload.questionType,
          chineseIdea: payload.chineseIdea,
          lazyAnswers: payload.lazyAnswers ?? [],
        },
        null,
        2,
      ),
    },
  ];
}

export async function requestEssayFromDeepSeek(
  payload: GenerationRequestPayload,
): Promise<GenerationResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY;

  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }

  const response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(DEEPSEEK_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: buildEssayGenerationMessages(payload),
      response_format: { type: "json_object" },
      max_tokens: 2600,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek request failed: ${response.status}`);
  }

  const data = (await response.json()) as DeepSeekChatResponse;
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("DeepSeek response did not include content");
  }

  return parseGenerationResultJson(content);
}
