import { describe, expect, it } from "vitest";

import { mockGenerationResult } from "@/data/mock";
import {
  GENERATED_RESULT_STORAGE_KEY,
  isGenerationApiResponse,
  readStoredGeneration,
  writeStoredGeneration,
} from "@/lib/generated-result";
import type { GenerationApiResponse } from "@/types";

function createMemoryStorage(): Storage {
  const values = new Map<string, string>();

  return {
    get length() {
      return values.size;
    },
    clear: () => {
      values.clear();
    },
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const validResponse: GenerationApiResponse = {
  id: "test-result",
  provider: "mock",
  result: mockGenerationResult,
  createdAt: "2026-06-17T00:00:00.000Z",
};

describe("generated result storage", () => {
  it("recognizes valid generation responses", () => {
    expect(isGenerationApiResponse(validResponse)).toBe(true);
    expect(isGenerationApiResponse({ ...validResponse, result: {} })).toBe(false);
  });

  it("writes and reads the last generation response", () => {
    const storage = createMemoryStorage();

    writeStoredGeneration(storage, validResponse);

    expect(storage.getItem(GENERATED_RESULT_STORAGE_KEY)).toContain("test-result");
    expect(readStoredGeneration(storage)).toEqual(validResponse);
  });

  it("still reads older results without a chart replacement", () => {
    const storage = createMemoryStorage();
    const previousResult = structuredClone(validResponse);
    delete previousResult.result.replacementSentences.chart;
    writeStoredGeneration(storage, previousResult);

    expect(readStoredGeneration(storage)).toEqual(previousResult);
    expect(isGenerationApiResponse(previousResult)).toBe(true);
  });

  it("ignores malformed stored JSON", () => {
    const storage = createMemoryStorage();

    storage.setItem(GENERATED_RESULT_STORAGE_KEY, "{not-json");

    expect(readStoredGeneration(storage)).toBeNull();
  });
});
