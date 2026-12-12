import type { GenerationResult, QuestionType } from "@/types";

const requiredQuestionTypes: Exclude<QuestionType, "chart">[] = [
  "opinion",
  "phenomenon",
  "suggestion",
  "experience",
  "application",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function hasStringFields(value: unknown, fields: string[]) {
  return isRecord(value) && fields.every((field) => typeof value[field] === "string");
}

function hasStringArrayFields(value: unknown, fields: string[]) {
  return isRecord(value) && fields.every((field) => isStringArray(value[field]));
}

export function isGenerationResult(value: unknown): value is GenerationResult {
  if (!isRecord(value)) {
    return false;
  }

  const replacementSentences = value.replacementSentences;

  return (
    hasStringFields(value.diagnosis, [
      "logicStyle",
      "languageStyle",
      "risk",
      "recommendedTemplate",
    ]) &&
    hasStringArrayFields(value.template, ["opening", "body", "ending"]) &&
    Array.isArray(value.sentenceBank) &&
    value.sentenceBank.every((item) =>
      hasStringFields(item, ["chinese", "english", "usage"]),
    ) &&
    isRecord(replacementSentences) &&
    requiredQuestionTypes.every((type) => isStringArray(replacementSentences[type])) &&
    (replacementSentences.chart === undefined ||
      isStringArray(replacementSentences.chart)) &&
    hasStringFields(value.sampleEssay, ["chineseOutline", "englishEssay"]) &&
    hasStringArrayFields(value.memorizationVersion, [
      "opening",
      "body",
      "ending",
      "phrases",
    ])
  );
}

export function parseGenerationResultJson(content: string): GenerationResult {
  const normalized = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  const parsed = JSON.parse(normalized) as unknown;

  if (!isGenerationResult(parsed)) {
    throw new Error("Provider response did not match GenerationResult");
  }

  return parsed;
}
