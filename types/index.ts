export type ExamType = "CET-4" | "CET-6";

export type Difficulty = "simple" | "complex";

export type ExpressionStyle = "natural" | "advanced";

export const questionTypeLabels = {
  opinion: "观点类",
  phenomenon: "现象类",
  chart: "图表类",
  suggestion: "建议类",
  experience: "经历类",
  application: "应用文",
} as const;

export type QuestionType = keyof typeof questionTypeLabels;

export type AuditStatus = "pending" | "approved" | "hidden" | "deleted";

export type WishStatus = "wishing" | "repaid";

export type FeedStatus = "pending" | "confirmed" | "invalid";

export type GenerationResult = {
  diagnosis: {
    logicStyle: string;
    languageStyle: string;
    risk: string;
    recommendedTemplate: string;
  };
  template: {
    opening: string[];
    body: string[];
    ending: string[];
  };
  sentenceBank: Array<{
    chinese: string;
    english: string;
    usage: string;
  }>;
  replacementSentences: Record<Exclude<QuestionType, "chart">, string[]> & { chart?: string[] };
  sampleEssay: {
    chineseOutline: string;
    englishEssay: string;
  };
  memorizationVersion: {
    opening: string[];
    body: string[];
    ending: string[];
    phrases: string[];
  };
};

export type GenerationRequestPayload = {
  examType: ExamType;
  difficulty: Difficulty;
  expressionStyle: ExpressionStyle;
  questionType: QuestionType;
  chineseIdea: string;
  userExpressions?: string;
  lazyAnswers?: string[];
};

export const generationLabels = {
  openai: "GPT-5.4 mini · OpenAI API",
  "workers-ai": "GPT-OSS-120B · Cloudflare Workers AI",
  deepseek: "DeepSeek 生成",
  mock: "示例模式",
} as const;

export type GenerationProvider = keyof typeof generationLabels;

export type GenerationApiResponse = {
  id: string;
  provider: GenerationProvider;
  result: GenerationResult;
  createdAt: string;
};

export type Wish = {
  id: string;
  nickname: string;
  examType: ExamType;
  content: string;
  status: WishStatus;
  auditStatus: AuditStatus;
  date: string;
  likes: number;
};

export type Repayment = {
  id: string;
  wishId?: string;
  nickname: string;
  examType: ExamType;
  originalWish: string;
  content: string;
  auditStatus: AuditStatus;
  fed: boolean;
  date: string;
  likes: number;
};

export type AdminGenerationRecord = {
  id: string;
  time: string;
  examType: ExamType;
  difficulty: string;
  questionType: string;
  inputSummary: string;
  copied: boolean;
};

export type FeedRecord = {
  id: string;
  amount: number;
  method: string;
  messageId: string;
  status: FeedStatus;
  note: string;
};

export type FeedOption = {
  amount: number;
  title: string;
  description: string;
};

export type ValidationResult = {
  ok: boolean;
  message: string;
};
