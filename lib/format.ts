import type { GenerationResult, QuestionType } from "@/types";

const questionTypeLabels: Record<QuestionType, string> = {
  opinion: "观点类",
  phenomenon: "现象类",
  suggestion: "建议类",
  experience: "经历类",
  application: "应用文",
};

function numbered(lines: string[]) {
  return lines.map((line, index) => `${index + 1}. ${line}`).join("\n");
}

export function formatMemorization(result: GenerationResult) {
  return [
    "【考前背诵版】",
    "",
    "3 句开头",
    numbered(result.memorizationVersion.opening),
    "",
    "5 句中间句",
    numbered(result.memorizationVersion.body),
    "",
    "2 句结尾",
    numbered(result.memorizationVersion.ending),
    "",
    "10 个万能短语",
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
    result.sentenceBank
      .map((item) => `${item.chinese}: ${item.english} (${item.usage})`)
      .join("\n"),
    "",
    "【题型替换句】",
    replacements,
    "",
    "【示例作文】",
    result.sampleEssay.chineseOutline,
    result.sampleEssay.englishEssay,
    "",
    formatMemorization(result),
  ].join("\n");
}
