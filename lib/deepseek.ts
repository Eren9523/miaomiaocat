import type { GenerationRequestPayload, GenerationResult } from "@/types";
import { parseGenerationResultJson } from "@/lib/generation-result-schema";

type DeepSeekMessage = {
  role: "system" | "user";
  content: string;
};

type DeepSeekChatResponse = {
  choices?: Array<{
    finish_reason?:
      | "stop"
      | "length"
      | "content_filter"
      | "tool_calls"
      | "insufficient_system_resource";
    message?: {
      content?: string;
    };
  }>;
};

type Environment = Readonly<Record<string, string | undefined>>;

export type DeepSeekConfig = {
  apiKey: string | null;
  baseUrl: string;
  maxTokens: number;
  model: string;
  timeoutMs: number;
};

export type DeepSeekRuntimeStatus = {
  configured: boolean;
  maxTokens: number;
  mode: "deepseek" | "misconfigured" | "mock";
  model: string;
  ready: boolean;
  timeoutMs: number;
};

const DEFAULT_BASE_URL = "https://api.deepseek.com";
const DEFAULT_MODEL = "deepseek-v4-flash";
const DEFAULT_TIMEOUT_MS = 35_000;
const DEFAULT_MAX_TOKENS = 2_600;

export const OFFICIAL_DEEPSEEK_MODELS = [
  "deepseek-v4-flash",
  "deepseek-v4-pro",
] as const;

export class DeepSeekConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeepSeekConfigurationError";
  }
}

export class DeepSeekResponseError extends Error {
  constructor(
    public readonly code:
      | "empty_response"
      | "http_error"
      | "incomplete_response",
    message: string,
  ) {
    super(message);
    this.name = "DeepSeekResponseError";
  }
}

function readBoundedInteger(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
  variableName: string,
) {
  if (!value?.trim()) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new DeepSeekConfigurationError(
      `${variableName} must be an integer from ${minimum} to ${maximum}`,
    );
  }

  return parsed;
}

function readBaseUrl(value: string | undefined) {
  let parsed: URL;
  try {
    parsed = new URL(value?.trim() || DEFAULT_BASE_URL);
  } catch {
    throw new DeepSeekConfigurationError("DEEPSEEK_BASE_URL is invalid");
  }

  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new DeepSeekConfigurationError("DEEPSEEK_BASE_URL is invalid");
  }

  if (
    parsed.hostname.toLowerCase() === "api.deepseek.com" &&
    parsed.protocol !== "https:"
  ) {
    throw new DeepSeekConfigurationError(
      "DEEPSEEK_BASE_URL must use HTTPS for api.deepseek.com",
    );
  }

  return parsed.toString().replace(/\/+$/, "");
}

function readModel(value: string | undefined, baseUrl: string) {
  const model = value?.trim() || DEFAULT_MODEL;
  if (!/^[a-zA-Z0-9._-]{1,128}$/.test(model)) {
    throw new DeepSeekConfigurationError("DEEPSEEK_MODEL is invalid");
  }

  const hostname = new URL(baseUrl).hostname.toLowerCase();
  if (
    hostname === "api.deepseek.com" &&
    !OFFICIAL_DEEPSEEK_MODELS.some((candidate) => candidate === model)
  ) {
    throw new DeepSeekConfigurationError(
      `DEEPSEEK_MODEL must be one of ${OFFICIAL_DEEPSEEK_MODELS.join(", ")} for api.deepseek.com`,
    );
  }

  return model;
}

export function resolveDeepSeekConfig(
  environment: Environment = process.env,
): DeepSeekConfig {
  const baseUrl = readBaseUrl(environment.DEEPSEEK_BASE_URL);
  const model = readModel(environment.DEEPSEEK_MODEL, baseUrl);

  return {
    apiKey: environment.DEEPSEEK_API_KEY?.trim() || null,
    baseUrl,
    maxTokens: readBoundedInteger(
      environment.DEEPSEEK_MAX_TOKENS,
      DEFAULT_MAX_TOKENS,
      512,
      8_192,
      "DEEPSEEK_MAX_TOKENS",
    ),
    model,
    timeoutMs: readBoundedInteger(
      environment.DEEPSEEK_TIMEOUT_MS,
      DEFAULT_TIMEOUT_MS,
      5_000,
      120_000,
      "DEEPSEEK_TIMEOUT_MS",
    ),
  };
}

export function isDeepSeekConfigured() {
  return Boolean(process.env.DEEPSEEK_API_KEY?.trim());
}

export function getDeepSeekRuntimeStatus(
  environment: Environment = process.env,
): DeepSeekRuntimeStatus {
  const configured = Boolean(environment.DEEPSEEK_API_KEY?.trim());

  try {
    const config = resolveDeepSeekConfig(environment);
    return {
      configured,
      maxTokens: config.maxTokens,
      mode: configured ? "deepseek" : "mock",
      model: config.model,
      ready: true,
      timeoutMs: config.timeoutMs,
    };
  } catch {
    return {
      configured,
      maxTokens: DEFAULT_MAX_TOKENS,
      mode: configured ? "misconfigured" : "mock",
      model: environment.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL,
      ready: !configured,
      timeoutMs: DEFAULT_TIMEOUT_MS,
    };
  }
}

export function buildEssayGenerationMessages(
  payload: GenerationRequestPayload,
): DeepSeekMessage[] {
  return [
    {
      role: "system",
      content: [
        "你是喵喵庙四六级写作教练。用户输入是题目、写作材料与表达偏好。先按题目要求写出完整英文练习稿，再从稿件中提炼可背、可换、体现用户表达习惯的模板。保留原有的观点、论证顺序、具体例子和能正确使用的惯用短语。修正不自然或错误的搭配。",
        "从中文思路提取任务、立场、理由、例子和结论。区分用户提供的内容与为练习补写的内容。diagnosis 引用一处输入细节说明判断，并给出一处实际语法风险。只收到选项时，注明判断来自所选偏好，避免声称观察到用户的写作习惯。补写的情境标为练习示例，避免编造用户经历、名人引语、调查或图表数值。",
        "首段首句跟着题目走，给出可以直接替换的切题句。题干指定首句时，范文正文按要求原样起笔。第二段尽量保留用户惯用的论证次序，以理由、机制和具体例子推进。第三段尽量保留收束方式，回应立场并给出可执行的做法。稳定的是句法与逻辑顺序，换题时替换理由、例子、对象及结论内容。应用文按题目保留目的、关键信息及称呼落款。图表题按原数据的单位和时段写比较，证据不足时在中文提纲说明缺口并给出不含数值的练习示范。",
        "以题干长度要求为准。常规练习 CET-4 写 120–180 词，CET-6 写 150–200 词。simple 控制句长和从句层数，complex 增加有效的论证和句式变化。natural 用熟悉直接的搭配，advanced 用精确词语和把握得住的句式。避免空泛的 Nowadays 套头、万能升华、为了高级堆词、重复模板句和分数承诺。交卷稿核对覆盖题干、段落衔接、时态、主谓一致、冠词及字数。",
        "只输出一个合法 JSON object。diagnosis 含 logicStyle、languageStyle、risk、recommendedTemplate 四个中文字符串。template 含 opening、body、ending 三组英文句子数组，用 [具体成分] 标出必要的替换位置。sentenceBank 含 4–6 条 {chinese, english, usage}，usage 写清使用条件或一个搭配提示。replacementSentences 含 opinion、phenomenon、chart、suggestion、experience、application 六个英文句子数组，每类 1 条。sampleEssay 含中文 chineseOutline 和完整英文 englishEssay（段间用两个换行，正文无占位符）。memorizationVersion 含 opening、body、ending、phrases，分别给 3、5、2、10 条短而可复用的表达，优先从范文及模板回收。",
      ].join("\n\n"),
    },
    {
      role: "user",
      content: JSON.stringify(
        {
          task: "按题干和中文思路写一篇四六级范文，并从范文提炼可背诵、可换题的模板和句库",
          examType: payload.examType,
          difficulty: payload.difficulty,
          expressionStyle: payload.expressionStyle,
          questionType: payload.questionType,
          chineseIdea: payload.chineseIdea,
          userExpressions: payload.userExpressions?.trim() || undefined,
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
  options: {
    config?: DeepSeekConfig;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<GenerationResult> {
  const config = options.config ?? resolveDeepSeekConfig();
  const fetchImpl = options.fetchImpl ?? fetch;

  if (!config.apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }

  const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(config.timeoutMs),
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.model,
      messages: buildEssayGenerationMessages(payload),
      response_format: { type: "json_object" },
      // DeepSeek V4 enables thinking by default. This bounded JSON task does
      // not benefit from hidden reasoning tokens, so disable it explicitly.
      thinking: { type: "disabled" },
      stream: false,
      max_tokens: config.maxTokens,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const providerRequestId = response.headers.get("x-request-id");
    throw new DeepSeekResponseError(
      "http_error",
      `DeepSeek request failed: ${response.status}${providerRequestId ? ` (${providerRequestId})` : ""}`,
    );
  }

  const data = (await response.json()) as DeepSeekChatResponse;
  const choice = data.choices?.[0];
  if (choice?.finish_reason !== "stop") {
    throw new DeepSeekResponseError(
      "incomplete_response",
      `DeepSeek response ended with ${choice?.finish_reason ?? "no finish reason"}`,
    );
  }

  const content = choice.message?.content;

  if (!content) {
    throw new DeepSeekResponseError(
      "empty_response",
      "DeepSeek response did not include content",
    );
  }

  return parseGenerationResultJson(content);
}
