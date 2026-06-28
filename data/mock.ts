import type {
  AdminGenerationRecord,
  FeedOption,
  FeedRecord,
  GenerationResult,
  Repayment,
  Wish,
} from "@/types";

export const navItems = [
  { href: "/", label: "首页" },
  { href: "/generate", label: "作文定制" },
  { href: "/koi-pond", label: "锦鲤池" },
  { href: "/wish-wall", label: "愿望墙" },
  { href: "/repay", label: "还愿" },
  { href: "/admin", label: "后台" },
] as const;

export const heroAssets = {
  home: "/assets/cat-koi/writing-room.png",
  generate: "/assets/cat-koi/writing-room.png",
  result: "/assets/cat-koi/result-scroll.png",
  pond: "/assets/cat-koi/pond-courtyard.png",
  feed: "/assets/cat-koi/koi-feeding-courtyard.png",
  admin: "/assets/cat-koi/admin-garden.png",
} as const;

export const processSteps = [
  {
    title: "选择四级/六级",
    description: "先告诉猫猫你这次要准备哪一场。",
  },
  {
    title: "用中文写想法",
    description: "不用正式，大白话也可以被猫猫读懂。",
  },
  {
    title: "生成专属模板",
    description: "根据你的表达习惯，整理成考场可写的英文。",
  },
  {
    title: "顺手许愿还愿",
    description: "考前写愿望，考后回来记录一条好消息。",
  },
];

export const mockGenerationResult: GenerationResult = {
  diagnosis: {
    logicStyle: "你更习惯先表达观点，再举生活例子，最后做一个折中总结。",
    languageStyle: "你的表达比较自然，不适合背太长的复杂句。",
    risk: "如果句子太长，考场上容易漏掉连接词或时态。",
    recommendedTemplate:
      "建议你使用“简单自然版”模板：短句更多，语法风险更低，考场更容易写出来。",
  },
  template: {
    opening: [
      "Nowadays, more and more people begin to pay attention to ______.",
      "In my opinion, it is important for us to look at this topic in a practical way.",
    ],
    body: [
      "First, ______ can help us ______.",
      "For example, when we ______, we may ______.",
      "However, we should not depend on it too much, because ______.",
    ],
    ending: [
      "Therefore, I believe that ______ should be used in a proper way.",
      "Only in this way can we make our study and life better.",
    ],
  },
  sentenceBank: [
    {
      chinese: "提高学习效率",
      english: "improve our learning efficiency",
      usage: "学习、工具、时间管理类题目",
    },
    {
      chinese: "解决生活中的问题",
      english: "solve problems in daily life",
      usage: "科技、校园服务、社会现象",
    },
    {
      chinese: "学会独立思考",
      english: "learn to think by ourselves",
      usage: "AI、学习方法、成长类题目",
    },
    {
      chinese: "不要完全依赖它",
      english: "should not depend on it too much",
      usage: "讨论工具利弊时使用",
    },
    {
      chinese: "花时间和别人相处",
      english: "spend time with other people",
      usage: "人际关系、健康生活类题目",
    },
  ],
  replacementSentences: {
    opinion: [
      "I believe that ______ is useful, but we should use it in a proper way.",
    ],
    phenomenon: [
      "There are several reasons why this phenomenon has become common.",
    ],
    suggestion: ["To solve this problem, we can take the following steps."],
    experience: ["This experience taught me the importance of ______."],
    application: [
      "I am writing to give you some suggestions about ______.",
    ],
  },
  sampleEssay: {
    chineseOutline: "先承认 AI 有帮助，再指出不能依赖，最后总结它应该作为工具。",
    englishEssay:
      "Nowadays, more and more students begin to use AI in their study. In my opinion, AI is useful, but we should not depend on it too much. First, AI can help us save time and understand difficult knowledge. For example, it can help us make an outline or explain a hard sentence. However, if we let AI do everything for us, we may lose the chance to think by ourselves. Therefore, I believe AI should be seen as a useful tool. Only in this way can we make our study better.",
  },
  memorizationVersion: {
    opening: [
      "Nowadays, more and more people begin to pay attention to ______.",
      "In my opinion, it is important for us to ______.",
      "I believe that ______ can bring us both chances and problems.",
    ],
    body: [
      "First, ______ can help us ______.",
      "For example, when we ______, we may ______.",
      "However, we should not depend on it too much.",
      "If we use it in the wrong way, we may ______.",
      "Therefore, we need to use it in a proper way.",
    ],
    ending: [
      "Only in this way can we make our study and life better.",
      "In a word, ______ is useful, but we should use it wisely.",
    ],
    phrases: [
      "make good use of",
      "depend on",
      "in a proper way",
      "improve our learning efficiency",
      "solve problems in daily life",
      "learn to think by ourselves",
      "be useful for our future",
      "spend time with other people",
      "bring us more chances",
      "make our life more convenient",
    ],
  },
};

export const mockWishes: Wish[] = [
  {
    id: "CET-0428",
    nickname: "匿名喵喵",
    examType: "CET-4",
    content: "希望这次作文不要跑题，能写完就行。",
    status: "wishing",
    auditStatus: "approved",
    date: "2026.06.12",
    likes: 128,
  },
  {
    id: "CET-0608",
    nickname: "小鱼干",
    examType: "CET-6",
    content: "希望考场上不要紧张，能把背过的句子写出来。",
    status: "wishing",
    auditStatus: "approved",
    date: "2026.06.13",
    likes: 96,
  },
  {
    id: "CET-0512",
    nickname: "平安喵",
    examType: "CET-4",
    content: "希望听力别慌，作文稳稳写完。",
    status: "wishing",
    auditStatus: "approved",
    date: "2026.06.14",
    likes: 77,
  },
];

export const mockRepayments: Repayment[] = [
  {
    id: "CET-0316",
    wishId: "CET-0316",
    nickname: "努力喵",
    examType: "CET-4",
    originalWish: "希望这次能顺利通过四级，不想再拖延了。",
    content: "查分后回来还愿。作文虽然一般，但这次终于写完了。",
    auditStatus: "approved",
    fed: true,
    date: "2026.05.20",
    likes: 215,
  },
  {
    id: "CET-0215",
    wishId: "CET-0215",
    nickname: "幸运喵",
    examType: "CET-6",
    originalWish: "希望别忘记开头句，能稳定发挥。",
    content: "感谢猫猫陪我背句子，考试的时候真的没那么慌了。",
    auditStatus: "approved",
    fed: false,
    date: "2026.05.18",
    likes: 168,
  },
];

export const adminStats = [
  { label: "今日生成次数", value: "128" },
  { label: "今日许愿数", value: "43" },
  { label: "今日还愿数", value: "8" },
  { label: "今日复制次数", value: "91" },
  { label: "今日投喂金额", value: "26.4" },
];

export const adminGenerationRecords: AdminGenerationRecord[] = [
  {
    id: "G-10245",
    time: "14:32",
    examType: "CET-4",
    difficulty: "简单自然版",
    questionType: "观点类",
    inputSummary: "大学生可以用 AI 帮助学习，但不能完全依赖。",
    copied: true,
  },
  {
    id: "G-10244",
    time: "13:21",
    examType: "CET-6",
    difficulty: "复杂高级版",
    questionType: "现象类",
    inputSummary: "越来越多人重视健康和规律生活。",
    copied: false,
  },
  {
    id: "G-10243",
    time: "12:11",
    examType: "CET-4",
    difficulty: "简单自然版",
    questionType: "建议类",
    inputSummary: "如何提高大学生的沟通能力。",
    copied: true,
  },
];

export const feedOptions: FeedOption[] = [
  { amount: 1.99, title: "添一小勺粮", description: "轻轻投喂一下" },
  { amount: 6.6, title: "给锦鲤加餐", description: "让池子热闹一点" },
  { amount: 9.9, title: "请猫猫休息一下", description: "谢谢猫猫写模板" },
];

export const feedRecords: FeedRecord[] = [
  {
    id: "F-7781",
    amount: 1.99,
    method: "manual_qr",
    messageId: "CET-0316",
    status: "pending",
    note: "等人工确认",
  },
  {
    id: "F-7780",
    amount: 6.6,
    method: "manual_qr",
    messageId: "CET-0215",
    status: "confirmed",
    note: "已点亮锦鲤",
  },
];
