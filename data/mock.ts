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
    logicStyle: "示例从“能帮忙梳理结构和解释难点”切入，再说明过度依赖会削弱独立思考。",
    languageStyle: "用常见动词具体说明学生做什么，例如 plan an essay 和 explain it in their own words。",
    risk: "举例时保持视角一致。a student 后面可接 they，也可以统一用复数 students。",
    recommendedTemplate: "首句按题目替换。中段保留“工具提供帮助、学生自己完成关键步骤”的顺序，末段落到具体做法。",
  },
  template: {
    opening: [
      "[Tool or method] can help [group] [achieve a concrete goal], especially when they need to [task].",
      "It works best when [group] still [action they should take themselves].",
    ],
    body: [
      "Suppose a student [takes a specific action].",
      "[Tool or method] can [offer help], but the student still needs to [do the essential work].",
      "The same principle applies when [second relevant situation].",
    ],
    ending: [
      "One practical habit is to [take a first step] before [asking for help].",
      "This way, [group] can benefit from [advantage] while [keeping an important skill].",
    ],
  },
  sentenceBank: [
    {
      chinese: "帮助学生摆脱卡壳",
      english: "help students get unstuck",
      usage: "写学习工具时，用具体情境说明卡在哪一步。",
    },
    {
      chinese: "为论点找例子",
      english: "find examples to support a claim",
      usage: "写论证和信息判断时使用。support 后接论点或观点。",
    },
    {
      chinese: "用自己的话解释",
      english: "explain it in their own words",
      usage: "用于检验理解。按主语改成 my、your 或 our own words。",
    },
    {
      chinese: "先自己试一遍",
      english: "make a first attempt",
      usage: "写做法时可接 before asking for help。",
    },
    {
      chinese: "从及时反馈中受益",
      english: "benefit from quick feedback",
      usage: "benefit from 后接名词或动名词，可替换反馈的来源。",
    },
  ],
  replacementSentences: {
    opinion: [
      "[Tool] can help [group] with [task], provided that they still [essential action].",
    ],
    phenomenon: [
      "More [group] are choosing to [observed behavior] because [cause].",
    ],
    chart: ["The chart compares [measure and unit] across [groups or time period]."],
    suggestion: ["A practical first step is to [action] when [problem] occurs."],
    experience: ["During [event], I had to [specific challenge] for the first time."],
    application: [
      "I am writing to suggest [specific action] for [recipient or occasion].",
    ],
  },
  sampleEssay: {
    chineseOutline: "练习题 · How should college students use AI for learning? 先说明 AI 能帮学生起步，再用提纲和理解难点举例，最后提出先自己试、再向 AI 求助的做法。",
    englishEssay: [
      "AI can help students get unstuck, especially when they need to plan an essay or make sense of a difficult concept. It works best when students use it as a starting point for their own thinking.",
      "Suppose a student asks an AI tool for an essay outline. The outline can suggest an order for the main points, but the student still needs to decide which claims are worth making and find examples to support them. The same principle applies when the tool explains a difficult idea. Students can check whether they understand the idea by trying to explain it in their own words. In a science class, that might mean using the idea to explain an everyday observation.",
      "One practical habit is to make a first attempt before asking AI for help. After reading its suggestions, students can put them aside and write their own answer. This way, they can benefit from quick feedback while getting the practice they need to think independently.",
    ].join("\n\n"),
  },
  memorizationVersion: {
    opening: [
      "[Tool] can help [group] get unstuck when they need to [task].",
      "[Group] often turn to [tool] when they have trouble with [task].",
      "[Method] works best when [group] still [action].",
    ],
    body: [
      "Suppose a student [takes an action].",
      "[Tool] can [offer help], but the student still needs to [key action].",
      "The same principle applies when [second situation].",
      "[Group] can check whether they [understand it] by [doing a test].",
      "After [receiving feedback], [group] can [act on it independently].",
    ],
    ending: [
      "One practical habit is to [action] before [asking for help].",
      "This way, [group] can benefit from [advantage] while [keeping a skill].",
    ],
    phrases: [
      "get unstuck",
      "make sense of",
      "use it as a starting point",
      "suggest an order for the main points",
      "support a claim",
      "in their own words",
      "make a first attempt",
      "ask for help",
      "benefit from quick feedback",
      "think independently",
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
