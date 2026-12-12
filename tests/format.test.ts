import { describe, expect, it } from "vitest";

import { formatFullResult, formatMemorization } from "@/lib/format";
import { mockGenerationResult } from "@/data/mock";

describe("result text formatting", () => {
  it("formats the full result with all major learning sections", () => {
    const text = formatFullResult(mockGenerationResult);

    expect(text).toContain("【我的写作风格诊断】");
    expect(text).toContain("【三段式模板】");
    expect(text).toContain("【个人句库】");
    expect(text).toContain("【考前背诵版】");
    expect(text).toContain("make a first attempt");
    expect(text).toContain("图表类");
  });

  it("formats a compact memorization version without the sample essay", () => {
    const text = formatMemorization(mockGenerationResult);

    expect(text).toContain("3 句开头");
    expect(text).toContain("10 个常用短语");
    expect(text).not.toContain("示例作文");
  });

  it("keeps the shared practice essay within both exam ranges", () => {
    const { englishEssay } = mockGenerationResult.sampleEssay;
    const words = englishEssay.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) ?? [];

    expect(englishEssay.split("\n\n")).toHaveLength(3);
    expect(words.length).toBeGreaterThanOrEqual(150);
    expect(words.length).toBeLessThanOrEqual(180);
  });
});
