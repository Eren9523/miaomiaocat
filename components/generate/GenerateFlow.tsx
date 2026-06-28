"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, TextArea } from "@/components/ui/FormField";
import { Toast } from "@/components/ui/Toast";
import { heroAssets } from "@/data/mock";
import { writeStoredGeneration } from "@/lib/generated-result";
import { validateChineseIdea } from "@/lib/validate";
import type {
  Difficulty,
  ExamType,
  ExpressionStyle,
  GenerationApiResponse,
  QuestionType,
} from "@/types";

type Choice<T> = {
  value: T;
  title: string;
  description: string;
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
  { value: "suggestion", title: "建议类", description: "如何提高沟通能力、如何管理时间" },
  { value: "experience", title: "经历类", description: "一次有意义的活动、一次帮助他人的经历" },
  { value: "application", title: "应用文", description: "建议信、邀请信、感谢信、通知" },
];

const lazyQuestions = [
  "你支持还是反对这个观点？",
  "你想举什么例子？",
  "你想表达的核心意思是什么？",
  "你希望模板简单稳一点，还是展开更完整？",
  "有没有你想保留的中文句子？",
];

const loadingMessages = [
  "正在读你的中文想法",
  "正在整理作文结构",
  "正在生成可替换句库",
  "正在打磨背诵版本",
];

export function GenerateFlow() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [examType, setExamType] = useState<ExamType>("CET-4");
  const [difficulty, setDifficulty] = useState<Difficulty>("simple");
  const [style, setStyle] = useState<ExpressionStyle>("natural");
  const [questionType, setQuestionType] = useState<QuestionType>("opinion");
  const [chineseText, setChineseText] = useState("");
  const [lazyMode, setLazyMode] = useState(false);
  const [lazyAnswers, setLazyAnswers] = useState<string[]>(Array(5).fill(""));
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

  async function submit() {
    if (isSubmitting) {
      return;
    }

    const hasLazyAnswer = lazyAnswers.some((answer) => answer.trim().length > 0);
    const validation = validateChineseIdea(chineseText);

    if (!validation.ok && !hasLazyAnswer) {
      setToast(validation.message);
      return;
    }

    setIsSubmitting(true);
    setLoadingIndex(0);
    setToast("猫猫已经读懂你的想法，正在叼来模板。");

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examType,
          difficulty,
          expressionStyle: style,
          questionType,
          chineseIdea: chineseText,
          lazyAnswers,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(data?.message ?? "生成失败，请稍后再试。");
      }

      const data = (await response.json()) as GenerationApiResponse;
      writeStoredGeneration(window.sessionStorage, data);

      startTransition(() => router.push("/result/mock"));
    } catch (error) {
      setIsSubmitting(false);
      setToast(error instanceof Error ? error.message : "生成失败，请稍后再试。");
    }
  }

  return (
    <MobileFrame bottomNav={false}>
      <Toast message={toast} />
      <main className="paper-texture motion-page min-h-[calc(100vh-82px)] space-y-5 px-4 pb-32 pt-5 lg:pb-36">
        <Card className="overflow-hidden p-0 lg:grid lg:min-h-[520px] lg:grid-cols-[0.86fr_1.14fr]">
          <div className="relative min-h-[310px] overflow-hidden p-4 sm:min-h-[380px] lg:min-h-full lg:p-8">
            <div className="brush-frame absolute inset-4 bg-[#fffaf2] lg:inset-8">
              <Image
                alt="猫猫在书房里整理作文模板"
                className="object-cover object-center"
                fill
                priority
                sizes="(max-width: 768px) 100vw, 42vw"
                src={heroAssets.generate}
              />
            </div>
            <div className="liquid-glass absolute bottom-5 left-5 right-5 rounded-[26px] p-4 lg:bottom-9 lg:left-9 lg:right-9">
              <p className="text-xs font-black text-[#b8813d]">猫猫书房工作流</p>
              <p className="mt-1 text-sm leading-6 text-[#60422d]">
                从右侧开始选择场次、难度和题型，再把中文想法交给猫猫整理。
              </p>
            </div>
          </div>
          <div className="space-y-3 p-5 lg:flex lg:flex-col lg:justify-center lg:p-8">
            <Badge>开始生成模板</Badge>
            <h1 className="ink-title text-3xl font-black">定制你的专属写作模板</h1>
            <p className="text-sm leading-7 text-[#795d46]">
              先选几个轻量选项，再用中文写下真实想法。猫猫会把它整理成更适合你背诵和替换的英文模板。
            </p>
            <div>
              <div className="mb-2 flex justify-between text-xs font-bold text-[#8b684b]">
                <span>进度 {step + 1}/5</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-[#f4dfbe]">
                <div
                  className="h-full rounded-full bg-[#f3ad45] transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <div className="liquid-glass grid grid-cols-5 gap-1 rounded-full p-1">
              {["场次", "难度", "表达", "题型", "想法"].map((label, index) => (
                <span
                  className={`liquid-nav-item rounded-full px-2 py-1 text-center text-[10px] font-black ${
                    index <= step ? "is-active" : ""
                  }`}
                  key={label}
                >
                  {label}
                </span>
              ))}
            </div>
          </div>
        </Card>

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
            <h2 className="ink-title text-2xl font-black">用中文写一下你的想法</h2>
            <p className="text-sm leading-7 text-[#795d46]">
              不用写得正式，大白话就行。猫猫会根据你的中文表达习惯生成英文模板。
            </p>
            <Field hint={`${chineseText.length}/800，建议至少 20 字`} label="中文想法">
              <TextArea
                maxLength={800}
                onChange={(event) => setChineseText(event.target.value)}
                placeholder="例如：我觉得大学生可以用AI帮助学习，但是不能完全依赖AI。它可以帮我们整理文章结构、解释难懂的知识点。但是如果什么都靠AI，我们就会失去独立思考的能力。所以AI应该是工具，而不是替我们学习的人。"
                rows={7}
                value={chineseText}
              />
            </Field>
            <Button
              className="w-full"
              onClick={() => setLazyMode((current) => !current)}
              variant="secondary"
            >
              不会写？用懒人模式
            </Button>
            {lazyMode ? (
              <div className="space-y-3 rounded-3xl bg-[#fff7e6] p-4">
                {lazyQuestions.map((question, index) => (
                  <Field key={question} label={question}>
                    <TextArea
                      onChange={(event) => {
                        const nextAnswers = [...lazyAnswers];
                        nextAnswers[index] = event.target.value;
                        setLazyAnswers(nextAnswers);
                      }}
                      rows={2}
                      value={lazyAnswers[index]}
                    />
                  </Field>
                ))}
              </div>
            ) : null}
          </Card>
        ) : null}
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

      <div className="liquid-glass fixed inset-x-3 bottom-4 z-30 mx-auto max-w-[406px] rounded-[28px] px-4 py-3 md:bottom-8 md:left-1/2 md:right-auto md:w-[min(760px,calc(100vw-3rem))] md:max-w-none md:-translate-x-1/2 md:px-5">
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={step === 0} onClick={previous} variant="secondary">
            上一步
          </Button>
          {step < 4 ? (
            <Button disabled={isSubmitting} onClick={next}>下一步</Button>
          ) : (
            <Button disabled={isSubmitting} onClick={submit}>
              {isSubmitting ? "分析中..." : "交给猫猫分析"}
            </Button>
          )}
        </div>
      </div>
    </MobileFrame>
  );
}

type ChoiceStepProps<T extends string> = {
  title: string;
  choices: Array<Choice<T>>;
  value: T;
  onChange: (value: T) => void;
};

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
