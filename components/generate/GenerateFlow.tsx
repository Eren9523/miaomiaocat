"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { BrandIcon } from "@/components/brand/BrandIcon";
import { GardenIllustration } from "@/components/brand/GardenIllustration";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, TextArea } from "@/components/ui/FormField";
import { Toast } from "@/components/ui/Toast";
import { isGenerationApiResponse, writeStoredGeneration } from "@/lib/generated-result";
import {practiceExample} from "@/lib/practice-example";
import { validateChineseIdea } from "@/lib/validate";
import type {
  Difficulty,
  ExamType,
  ExpressionStyle,
  QuestionType,
} from "@/types";

type Choice<T> = {
  value: T;
  title: string;
  description: string;
};

type LazyPromptKey = "stance" | "example" | "focus" | "memory";

type LazyPromptSelections = Record<LazyPromptKey, string>;

type LazyPromptOption = {
  value: string;
  title: string;
  description: string;
  prompt: string;
};

type LazyPromptGroup = {
  key: LazyPromptKey;
  title: string;
  options: LazyPromptOption[];
};

const examChoices: Array<Choice<ExamType>> = [
  { value: "CET-4", title: "四级 CET-4", description: "按四级题型和写作要求整理" },
  { value: "CET-6", title: "六级 CET-6", description: "按六级题型和写作要求整理" },
];

const difficultyChoices: Array<Choice<Difficulty>> = [
  { value: "simple", title: "简单", description: "短句为主，语法风险低，考场更稳" },
  { value: "complex", title: "复杂", description: "展开更完整，句式更丰富，背诵压力稍高" },
];

const styleChoices: Array<Choice<ExpressionStyle>> = [
  { value: "natural", title: "自然", description: "更像自己能写出来，模板味低" },
  { value: "advanced", title: "高级", description: "更正式一些，适合提升表达质感" },
];

const questionChoices: Array<Choice<QuestionType>> = [
  { value: "opinion", title: "观点类", description: "是否应该使用 AI 学习、是否应该培养某种能力" },
  { value: "phenomenon", title: "现象类", description: "为什么越来越多人重视健康、为什么某种现象流行" },
  { value: "chart", title: "图表类", description: "根据图表中的时间、单位与数值描述变化或比较" },
  { value: "suggestion", title: "建议类", description: "如何提高沟通能力、如何管理时间" },
  { value: "experience", title: "经历类", description: "一次有意义的活动、一次帮助他人的经历" },
  { value: "application", title: "应用文", description: "建议信、邀请信、感谢信、通知" },
];

const lazyPromptGroups: LazyPromptGroup[] = [
  {
    key: "stance",
    title: "观点倾向",
    options: [
      {
        value: "balanced",
        title: "稳妥折中",
        description: "先认可，再补条件",
        prompt: "观点倾向：采用稳妥折中写法，先承认题目观点的合理之处，再补充条件、风险或建议。",
      },
      {
        value: "support",
        title: "支持为主",
        description: "理由清楚，态度明确",
        prompt: "观点倾向：以支持为主，态度明确，理由直接，避免过度拔高。",
      },
      {
        value: "cautious",
        title: "谨慎保留",
        description: "不绝对，留余地",
        prompt: "观点倾向：保持谨慎，不把话说满，用更安全的表达呈现保留意见。",
      },
    ],
  },
  {
    key: "example",
    title: "例子方向",
    options: [
      {
        value: "campus",
        title: "校园学习",
        description: "课程、社团、备考",
        prompt: "例子方向：优先使用校园学习、课程任务、社团活动或备考场景。",
      },
      {
        value: "life",
        title: "日常生活",
        description: "手机、时间、习惯",
        prompt: "例子方向：优先使用日常生活中的时间管理、手机使用、健康习惯或人际沟通。",
      },
      {
        value: "technology",
        title: "科技变化",
        description: "AI、网络、效率",
        prompt: "例子方向：优先使用科技变化、AI 工具、网络学习和效率提升相关例子。",
      },
    ],
  },
  {
    key: "focus",
    title: "展开重点",
    options: [
      {
        value: "reason",
        title: "讲原因",
        description: "为什么重要",
        prompt: "展开重点：多写原因，解释这个话题为什么重要、为什么值得关注。",
      },
      {
        value: "solution",
        title: "给建议",
        description: "怎么做更好",
        prompt: "展开重点：多写建议，给出个人、学校或社会可以采取的具体做法。",
      },
      {
        value: "impact",
        title: "写影响",
        description: "好处和问题",
        prompt: "展开重点：多写影响，同时呈现积极影响和可能问题。",
      },
    ],
  },
  {
    key: "memory",
    title: "背诵取向",
    options: [
      {
        value: "safe",
        title: "保守稳分",
        description: "少犯错，易替换",
        prompt: "背诵取向：优先保守稳分，句子不要太长，保证可背、可替换、语法风险低。",
      },
      {
        value: "polished",
        title: "稍微漂亮",
        description: "有亮点但不冒险",
        prompt: "背诵取向：在稳妥基础上加入少量亮点句式，不使用生僻词和过长从句。",
      },
      {
        value: "fast",
        title: "临场速写",
        description: "结构固定，省时间",
        prompt: "背诵取向：适合临场快速写作，结构固定，连接词清楚，减少临时组织成本。",
      },
    ],
  },
];

const defaultLazySelections: LazyPromptSelections = {
  stance: "balanced",
  example: "campus",
  focus: "reason",
  memory: "safe",
};

const loadingMessages = [
  "正在读你的中文想法",
  "正在整理作文结构",
  "正在生成可替换句库",
  "正在打磨背诵版本",
];

export function GenerateFlow({practice=false}:{practice?:boolean}) {
  const router = useRouter();
  const [step, setStep] = useState(practice?4:0);
  const [examType, setExamType] = useState<ExamType>("CET-4");
  const [difficulty, setDifficulty] = useState<Difficulty>("simple");
  const [style, setStyle] = useState<ExpressionStyle>("natural");
  const [questionType, setQuestionType] = useState<QuestionType>("opinion");
  const [chineseText, setChineseText] = useState(practice?practiceExample.topic+"\n"+practiceExample.idea:"");
  const [userExpressions, setUserExpressions] = useState(practice?practiceExample.phrase:"");
  const [lazyMode, setLazyMode] = useState(false);
  const [lazySelections, setLazySelections] =
    useState<LazyPromptSelections>(defaultLazySelections);
  const [toast, setToast] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingIndex, setLoadingIndex] = useState(0);

  const progress = ((step + 1) / 5) * 100;
  const loadingMessage = loadingMessages[loadingIndex % loadingMessages.length];

  useEffect(() => {
    if (!isSubmitting) {
      return;
    }

    const timer = window.setInterval(() => {
      setLoadingIndex((current) => current + 1);
    }, 1250);

    return () => window.clearInterval(timer);
  }, [isSubmitting]);

  function next() {
    if (isSubmitting) {
      return;
    }

    if (step < 4) {
      setStep((current) => current + 1);
    }
  }

  function previous() {
    if (isSubmitting) {
      return;
    }

    if (step > 0) {
      setStep((current) => current - 1);
    }
  }

  function updateLazySelection(key: LazyPromptKey, value: string) {
    setLazySelections((current) => ({ ...current, [key]: value }));
  }

  function getSelectedLazyOptions() {
    return lazyPromptGroups.map((group) => {
      const selected =
        group.options.find((option) => option.value === lazySelections[group.key]) ??
        group.options[0];

      return { group, option: selected };
    });
  }

  function buildLazyAnswers() {
    return getSelectedLazyOptions().map(
      ({ group, option }) => `${group.title}：${option.prompt}`,
    );
  }

  function buildLazyChineseIdea() {
    const summary = getSelectedLazyOptions()
      .map(
        ({ group, option }) =>
          `${group.title}选择“${option.title}”（${option.description}）`,
      )
      .join("；");

    return `懒人模式：用户没有输入完整作文想法，请根据这些选择生成一套可背、可替换的四六级作文模板。${summary}。`;
  }

  async function submit() {
    if (isSubmitting) {
      return;
    }

    const generatedLazyAnswers = lazyMode ? buildLazyAnswers() : [];
    const generatedChineseIdea = lazyMode ? buildLazyChineseIdea() : chineseText;
    const validation = validateChineseIdea(chineseText);

    if (!lazyMode && !validation.ok) {
      setToast(validation.message);
      return;
    }

    setIsSubmitting(true);
    setLoadingIndex(0);
    setToast(
      lazyMode
        ? "猫猫已经收到你的选项，正在卷模板。"
        : "猫猫已经读懂你的想法，正在叼来模板。",
    );

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examType,
          difficulty,
          expressionStyle: style,
          questionType,
          chineseIdea: generatedChineseIdea,
          userExpressions: lazyMode ? undefined : userExpressions.trim() || undefined,
          lazyAnswers: generatedLazyAnswers,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(data?.message ?? "生成失败，请稍后再试。");
      }

      const data: unknown = await response.json();
      if (!isGenerationApiResponse(data)) throw new Error("这篇作文没有生成完整，你的输入已保留。请重试。");
      if (data.provider !== "mock") writeStoredGeneration(window.sessionStorage, data);
      startTransition(() => router.push(data.provider === "mock" ? "/result/mock" : "/result"));
    } catch (error) {
      setIsSubmitting(false);
      setToast(error instanceof Error ? error.message : "生成失败，请稍后再试。");
    }
  }

  return (
    <MobileFrame bottomNav={false}>
      <Toast message={toast} onDismiss={() => setToast("")} />
      <main className="garden-generate min-h-[calc(100vh-82px)] px-4 pb-32 pt-5 lg:pb-36">
        <div className="garden-generate__workspace">
        <section className="garden-generate__intro">
          <div className="garden-generate__copy">
            <p className="garden-eyebrow"><BrandIcon name="write" /> 四六级写作练习</p>
            <h1>定制写作模板</h1>
            <p className="garden-generate__description">把中文观点整理成一篇英文范文，再提炼换题时用得上的句式。</p>
            <div className="garden-progress" aria-label={`写作定制进度，第 ${step + 1} 步，共 5 步`}>
              <div className="garden-progress__label"><span>进度 {step + 1}/5</span><span>{Math.round(progress)}%</span></div>
              <div className="garden-progress__track"><div style={{ width: `${progress}%` }} /></div>
              <ol>
                {["场次", "难度", "表达", "题型", "想法"].map((label, index) => (
                  <li aria-current={index === step ? "step" : undefined} className={index <= step ? "is-active" : ""} key={label}>{label}</li>
                ))}
              </ol>
            </div>
          </div>
        </section>
        <div className="garden-generate__form">
        {step === 0 ? (
          <ChoiceStep
            choices={examChoices}
            title="你要考哪个？"
            value={examType}
            onChange={setExamType}
          />
        ) : null}
        {step === 1 ? (
          <ChoiceStep
            choices={difficultyChoices}
            title="你想要哪种模板？"
            value={difficulty}
            onChange={setDifficulty}
          />
        ) : null}
        {step === 2 ? (
          <ChoiceStep
            choices={styleChoices}
            title="你想要哪种表达？"
            value={style}
            onChange={setStyle}
          />
        ) : null}
        {step === 3 ? (
          <ChoiceStep
            choices={questionChoices}
            title="这次想练哪类作文？"
            value={questionType}
            onChange={setQuestionType}
          />
        ) : null}
        {step === 4 ? (
          <Card className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h2 className="ink-title text-2xl font-black">
                  {lazyMode ? "懒人模式：点选几项就能生成" : "用中文写一下你的想法"}
                </h2>
                <p className="mt-2 text-sm leading-7 text-[#795d46]">
                  {lazyMode
                    ? "不用填长表单，选好方向后猫猫会把这些选项整理成生成提示。"
                    : "不用写得正式，大白话就行。猫猫会根据你的中文表达习惯生成英文模板。"}
                </p>
              </div>
              <Button
                className="w-full md:w-auto"
                onClick={() => setLazyMode((current) => !current)}
                variant="secondary"
              >
                {lazyMode ? "切回自己写" : "不会写？用懒人模式"}
              </Button>
            </div>
            {lazyMode ? (
              <LazyPromptPanel
                selections={lazySelections}
                onChange={updateLazySelection}
              />
            ) : (
              <>
                <Field hint={`${chineseText.length}/800，至少 20 字`} label="题目要求与中文思路">
                  <TextArea
                    maxLength={800}
                    onChange={(event) => setChineseText(event.target.value)}
                    placeholder={questionType === "chart"
                      ? "贴出题目要求，再写出图表的时间、单位、数值和你发现的主要变化。"
                      : "可先贴题目或指定首句，再写你的观点、理由和一个具体例子。"}
                    rows={6}
                    value={chineseText}
                  />
                </Field>
                <Field label="常用英文表达（选填）">
                  <TextArea
                    maxLength={300}
                    onChange={(event) => setUserExpressions(event.target.value)}
                    placeholder="例如 explain it in my own words"
                    rows={2}
                    value={userExpressions}
                  />
                </Field>
              </>
            )}
          </Card>
        ) : null}
        </div>
        <div className="garden-flow-actions">
          <div className="grid grid-cols-2 gap-3">
            <Button disabled={step === 0} onClick={previous} variant="secondary">上一步</Button>
            {step < 4 ? (
              <Button disabled={isSubmitting} onClick={next}>下一步 <span aria-hidden="true">→</span></Button>
            ) : (
              <Button disabled={isSubmitting} onClick={submit}>{isSubmitting ? "分析中..." : "交给猫猫分析"}</Button>
            )}
          </div>
        </div>
        </div>
        <aside className="garden-generate__scene" aria-label="猫猫书房插画">
          <GardenIllustration alt="草帽猫猫在竹帘下写字，书桌上摆着蓝布书册和茶杯" className="garden-generate__art" scene="writing-veranda" />
        </aside>
      </main>

      {isSubmitting ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-[#2d2a26]/30 px-6 backdrop-blur-sm">
          <div className="motion-page w-full max-w-[360px] rounded-[32px] border border-[#eadbc5] bg-[#fffdf8] p-6 text-center shadow-2xl">
            <div className="float-soft mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#fff1d2] text-3xl">
              喵
            </div>
            <h2 className="ink-title mt-4 text-2xl font-black">猫猫正在卷模板</h2>
            <p className="mt-2 text-sm leading-7 text-[#795d46]">
              {loadingMessage}，马上叼来结果。
            </p>
            <div className="mt-4 grid grid-cols-4 gap-1">
              {loadingMessages.map((message, index) => (
                <span
                  className={`h-2 rounded-full ${
                    index <= loadingIndex % loadingMessages.length
                      ? "bg-[#f3ad45]"
                      : "bg-[#eadbc5]"
                  }`}
                  key={message}
                />
              ))}
            </div>
            <div className="mt-5 h-3 overflow-hidden rounded-full bg-[#f4dfbe]">
              <div className="swim-line h-full w-2/3 rounded-full bg-[#86c5b5]" />
            </div>
          </div>
        </div>
      ) : null}

    </MobileFrame>
  );
}

type ChoiceStepProps<T extends string> = {
  title: string;
  choices: Array<Choice<T>>;
  value: T;
  onChange: (value: T) => void;
};

type LazyPromptPanelProps = {
  selections: LazyPromptSelections;
  onChange: (key: LazyPromptKey, value: string) => void;
};

function LazyPromptPanel({ selections, onChange }: LazyPromptPanelProps) {
  return (
    <div className="space-y-4 rounded-2xl bg-[#faf5ec] p-4">
      {lazyPromptGroups.map((group) => (
        <section className="space-y-3" key={group.key}>
          <h3 className="text-sm font-black text-[#4a3020]">{group.title}</h3>
          <div className="grid gap-2 md:grid-cols-3">
            {group.options.map((option) => {
              const active = selections[group.key] === option.value;

              return (
                <button
                  aria-pressed={active}
                  className={`liquid-glass liquid-choice tap-surface rounded-2xl p-3 text-left ${
                    active ? "is-active" : ""
                  }`}
                  key={option.value}
                  onClick={() => onChange(group.key, option.value)}
                  type="button"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-[#4a3020]">
                      {option.title}
                    </span>
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[#d8bc91] bg-white text-[10px] text-[#b8813d]">
                      {active ? "✓" : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-[#795d46]">
                    {option.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function ChoiceStep<T extends string>({
  title,
  choices,
  value,
  onChange,
}: ChoiceStepProps<T>) {
  return (
    <Card className="space-y-4">
      <h2 className="ink-title text-2xl font-black">{title}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {choices.map((choice) => {
          const active = choice.value === value;
          return (
            <button
              aria-pressed={active}
              className={`liquid-glass liquid-choice tap-surface rounded-3xl p-4 text-left ${
                active ? "is-active" : ""
              }`}
              key={choice.value}
              onClick={() => onChange(choice.value)}
              type="button"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-black text-[#4a3020]">{choice.title}</span>
                <span className="grid h-6 w-6 place-items-center rounded-full border border-[#d8bc91] bg-white text-xs text-[#b8813d]">
                  {active ? "✓" : ""}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-[#795d46]">
                {choice.description}
              </p>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
