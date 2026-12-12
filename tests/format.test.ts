import { describe, expect, it } from "vitest";

import { countEssayWords, formatFullResult, formatMemorization, sourcedSentences } from "@/lib/format";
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

  it("counts English abbreviations and compounds without splitting them", () => {
    expect(countEssayWords("At 9 p.m., I couldn’t find a well-lit desk.")).toBe(9);
    expect(countEssayWords("U.S. exports rose 3.5%.")).toBe(4);
    expect(countEssayWords(" — ")).toBe(0);
  });

  it("distinguishes excerpts from rewritten sentences in the page and the copied text", () => {
    const essay = "We asked first.\n\nWe found empty seats, but all the rooms were full.";
    const result = {
      ...mockGenerationResult,
      sampleEssay: { englishEssay: essay, chineseOutline: "" },
      sentenceBank: ["We asked first.", "We found empty seats.", "Several seats were free."].map(
        english => ({ english, usage: "", chinese: "" })),
    };
    const bank = sourcedSentences(result);
    expect(bank.map(item => item.source)).toEqual(["第 1 段原文", "第 2 段节选", "改写练习"]);
    expect(essay.includes(bank[1].english)).toBe(true);
    expect(formatFullResult(result)).toContain("【第 2 段节选】 We found empty seats ");
    expect(result.sentenceBank[1].english).toBe("We found empty seats.");
  });

  it("keeps the shared practice essay within both exam ranges", () => {
    const { englishEssay } = mockGenerationResult.sampleEssay;
    const words = countEssayWords(englishEssay);

    expect(englishEssay.split("\n\n")).toHaveLength(3);
    expect(words).toBeGreaterThanOrEqual(150);
    expect(words).toBeLessThanOrEqual(180);
  });
});
