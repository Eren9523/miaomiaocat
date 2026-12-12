import { isGenerationResult } from "@/lib/generation-result-schema";
import { generationLabels, type GenerationApiResponse } from "@/types";

export const GENERATED_RESULT_STORAGE_KEY = "cat-koi:last-generation";

let cachedRawValue: string | null | undefined;
let cachedGeneration: GenerationApiResponse | null = null;

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

export function isGenerationApiResponse(
  value: unknown,
): value is GenerationApiResponse {
  if (!isObject(value)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    typeof value.provider === "string" && Object.hasOwn(generationLabels, value.provider) &&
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
