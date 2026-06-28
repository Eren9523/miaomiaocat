import type { GenerationApiResponse, GenerationResult } from "@/types";

export const GENERATED_RESULT_STORAGE_KEY = "cat-koi:last-generation";

let cachedRawValue: string | null | undefined;
let cachedGeneration: GenerationApiResponse | null = null;

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isGenerationResult(value: unknown): value is GenerationResult {
  if (!isObject(value)) {
    return false;
  }

  const diagnosis = value.diagnosis;
  const template = value.template;
  const sentenceBank = value.sentenceBank;
  const replacements = value.replacementSentences;
  const sampleEssay = value.sampleEssay;
  const memorization = value.memorizationVersion;

  return (
    isObject(diagnosis) &&
    typeof diagnosis.logicStyle === "string" &&
    typeof diagnosis.languageStyle === "string" &&
    typeof diagnosis.risk === "string" &&
    typeof diagnosis.recommendedTemplate === "string" &&
    isObject(template) &&
    isStringArray(template.opening) &&
    isStringArray(template.body) &&
    isStringArray(template.ending) &&
    Array.isArray(sentenceBank) &&
    sentenceBank.every(
      (item) =>
        isObject(item) &&
        typeof item.chinese === "string" &&
        typeof item.english === "string" &&
        typeof item.usage === "string",
    ) &&
    isObject(replacements) &&
    isStringArray(replacements.opinion) &&
    isStringArray(replacements.phenomenon) &&
    isStringArray(replacements.suggestion) &&
    isStringArray(replacements.experience) &&
    isStringArray(replacements.application) &&
    isObject(sampleEssay) &&
    typeof sampleEssay.chineseOutline === "string" &&
    typeof sampleEssay.englishEssay === "string" &&
    isObject(memorization) &&
    isStringArray(memorization.opening) &&
    isStringArray(memorization.body) &&
    isStringArray(memorization.ending) &&
    isStringArray(memorization.phrases)
  );
}

export function isGenerationApiResponse(
  value: unknown,
): value is GenerationApiResponse {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    (value.provider === "deepseek" || value.provider === "mock") &&
    typeof value.createdAt === "string" &&
    isGenerationResult(value.result)
  );
}

export function readStoredGeneration(storage: Storage) {
  const raw = storage.getItem(GENERATED_RESULT_STORAGE_KEY);

  if (raw === cachedRawValue) {
    return cachedGeneration;
  }

  cachedRawValue = raw;

  if (!raw) {
    cachedGeneration = null;
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    cachedGeneration = isGenerationApiResponse(parsed) ? parsed : null;
    return cachedGeneration;
  } catch {
    cachedGeneration = null;
    return null;
  }
}

export function writeStoredGeneration(
  storage: Storage,
  response: GenerationApiResponse,
) {
  storage.setItem(GENERATED_RESULT_STORAGE_KEY, JSON.stringify(response));
  cachedRawValue = storage.getItem(GENERATED_RESULT_STORAGE_KEY);
  cachedGeneration = response;
}
