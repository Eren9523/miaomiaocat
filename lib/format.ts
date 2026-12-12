import type { GenerationResult, QuestionType } from "@/types";
import { questionTypeLabels } from "@/types";

export function countEssayWords(essay: string) {
  // Dotted abbreviations, decimals, contractions and hyphenated compounds count as one.
  return essay.match(/(?:[a-z]\.){2,}|\d+(?:\.\d+)+|[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/giu)?.length ?? 0;
}

export function sourcedSentences(result: GenerationResult) {
  const paragraphs = result.sampleEssay.englishEssay.trim().split(/\n\s*\n/);
  return result.sentenceBank.map((item) => {
    const quote = item.english.trim();
    const exact = paragraphs.findIndex((p) => quote && p.includes(quote));
    if (exact >= 0) return { ...item, english: quote, source: `第 ${exact + 1} 段原文` };

    // A quoted clause may have gained a full stop in place of a comma.
    const clause = quote.replace(/\.$/, "");
    const excerpt = clause && clause !== quote
      ? paragraphs.findIndex((p) => [",", ";", ":"].some((mark) => p.includes(clause + mark)))
      : -1;
    if (excerpt >= 0) return { ...item, english: clause, source: `第 ${excerpt + 1} 段节选` };
    return { ...item, source: "改写练习" };
  });
}

function numbered(lines: string[]) {
  return lines.map((line, index) => `${index + 1}. ${line}`).join("\n");
}

export function formatMemorization(result: GenerationResult) {
  return [
    "【考前背诵版】",
    "",
    `${result.memorizationVersion.opening.length} 句开头`,
    numbered(result.memorizationVersion.opening),
    "",
    `${result.memorizationVersion.body.length} 句中间句`,
    numbered(result.memorizationVersion.body),
    "",
    `${result.memorizationVersion.ending.length} 句结尾`,
    numbered(result.memorizationVersion.ending),
    "",
    `${result.memorizationVersion.phrases.length} 个常用短语`,
    numbered(result.memorizationVersion.phrases),
  ].join("\n");
}

export function formatFullResult(result: GenerationResult) {
  const replacements = Object.entries(result.replacementSentences)
    .map(([key, lines]) => {
      const label = questionTypeLabels[key as QuestionType];
      return `${label}\n${lines.join("\n")}`;
    })
    .join("\n\n");

  return [
    "【我的写作风格诊断】",
    result.diagnosis.logicStyle,
    result.diagnosis.languageStyle,
    result.diagnosis.risk,
    result.diagnosis.recommendedTemplate,
    "",
    "【三段式模板】",
    "开头段",
    result.template.opening.join("\n"),
    "",
    "中间段",
    result.template.body.join("\n"),
    "",
    "结尾段",
    result.template.ending.join("\n"),
    "",
    "【个人句库】",
    sourcedSentences(result)
      .map((item) => `【${item.source}】${item.chinese} ${item.english} (${item.usage})`)
      .join("\n"),
    "",
    "【题型替换句】",
    replacements,
    "",
    "【英文作文】",
    result.sampleEssay.chineseOutline,
    result.sampleEssay.englishEssay,
    "",
    formatMemorization(result),
  ].join("\n");
}
