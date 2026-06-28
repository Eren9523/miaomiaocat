"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useState, useSyncExternalStore } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Toast } from "@/components/ui/Toast";
import { heroAssets, mockGenerationResult } from "@/data/mock";
import { formatFullResult, formatMemorization } from "@/lib/format";
import { readStoredGeneration } from "@/lib/generated-result";
import type { GenerationApiResponse, GenerationResult } from "@/types";

const workspaceSections = [
  { href: "#diagnosis", label: "风格诊断" },
  { href: "#template", label: "三段模板" },
  { href: "#sentence-bank", label: "个人句库" },
  { href: "#replacement", label: "题型替换" },
  { href: "#sample", label: "示例作文" },
  { href: "#memorize", label: "背诵清单" },
] as const;

function subscribeToStoredGeneration(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);

  return () => window.removeEventListener("storage", onStoreChange);
}

function getStoredGenerationSnapshot() {
  return readStoredGeneration(window.sessionStorage);
}

function getStoredGenerationServerSnapshot() {
  return null;
}

async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

export function ResultPage() {
  const [toast, setToast] = useState("");
  const savedGeneration = useSyncExternalStore(
    subscribeToStoredGeneration,
    getStoredGenerationSnapshot,
    getStoredGenerationServerSnapshot,
  ) as GenerationApiResponse | null;
  const result: GenerationResult = savedGeneration?.result ?? mockGenerationResult;
  const sourceLabel =
    savedGeneration?.provider === "deepseek"
      ? "DeepSeek 生成"
      : savedGeneration?.provider === "mock"
        ? "本地 mock 生成"
        : "示例模板";

  async function handleCopy(kind: "full" | "memo") {
    const text = kind === "full" ? formatFullResult(result) : formatMemorization(result);
    try {
      await copyText(text);
      setToast(kind === "full" ? "已复制完整模板。" : "已复制考前背诵版。");
    } catch {
      setToast("复制失败，请稍后再试。");
    }
  }

  return (
    <MobileFrame bottomNav={false}>
      <Toast message={toast} />
      <main className="paper-texture motion-page space-y-5 px-4 pb-32 pt-5 lg:pb-36">
        <Card className="overflow-hidden p-0 lg:grid lg:grid-cols-[0.9fr_1.1fr]">
          <Image
            alt="猫猫叼来作文模板卷轴"
            className="h-72 w-full object-cover object-top lg:h-full lg:min-h-[380px]"
            height={1536}
            priority
            src={heroAssets.result}
            width={1152}
          />
          <div className="space-y-3 p-5">
            <Badge>{sourceLabel}</Badge>
            <h1 className="ink-title text-3xl font-black">
              猫猫叼来了你的专属作文模板
            </h1>
            <p className="text-sm leading-7 text-[#795d46]">
              {savedGeneration
                ? "下面这份内容来自刚刚的生成结果，建议优先背“考前背诵版”。"
                : "还没有检测到本次生成结果，先展示一份示例模板；你可以回到生成页重新生成。"}
            </p>
            <div className="grid gap-2 rounded-3xl bg-white/70 p-3 text-xs font-bold text-[#8b684b] sm:grid-cols-2">
              <span>结果 ID：{savedGeneration?.id ?? "mock-preview"}</span>
              <span>
                生成时间：
                {savedGeneration
                  ? new Date(savedGeneration.createdAt).toLocaleString("zh-CN")
                  : "示例预览"}
              </span>
            </div>
            <div className="grid gap-2 pt-1 sm:grid-cols-3">
              <ButtonLink className="px-3 text-xs" href="/generate" variant="secondary">
                再生成一次
              </ButtonLink>
              <ButtonLink className="px-3 text-xs" href="/write-wish" variant="teal">
                写下心愿
              </ButtonLink>
              <ButtonLink className="px-3 text-xs" href="/wish-wall" variant="secondary">
                看愿望墙
              </ButtonLink>
            </div>
          </div>
        </Card>

        <section className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="hidden self-start lg:sticky lg:top-24 lg:block">
            <Card className="space-y-4">
              <div>
                <p className="text-xs font-black text-[#b8813d]">文档工作台</p>
                <h2 className="ink-title mt-1 text-2xl font-black">目录与操作</h2>
              </div>
              <div className="grid gap-2">
                <Button className="w-full" onClick={() => handleCopy("memo")}>
                  复制背诵版
                </Button>
                <Button className="w-full" onClick={() => handleCopy("full")} variant="secondary">
                  复制完整模板
                </Button>
              </div>
              <nav className="grid gap-2 text-sm font-bold text-[#6f4b32]">
                {workspaceSections.map((section) => (
                  <a
                    className="liquid-nav-item tap-surface rounded-2xl border border-[#eadbc5]/60 bg-white/46 px-3 py-2"
                    href={section.href}
                    key={section.href}
                  >
                    {section.label}
                  </a>
                ))}
              </nav>
            </Card>
          </aside>

          <div className="space-y-5">
            <ResultCard id="diagnosis" title="你的写作风格诊断">
              <p className="font-bold text-[#6f4b32]">猫猫观察到：</p>
              <p>{result.diagnosis.logicStyle}</p>
              <p>{result.diagnosis.languageStyle}</p>
              <p>{result.diagnosis.recommendedTemplate}</p>
            </ResultCard>

            <ResultCard id="template" title="你的三段式模板">
              <TemplateBlock label="开头段" lines={result.template.opening} />
              <TemplateBlock label="中间段" lines={result.template.body} />
              <TemplateBlock label="结尾段" lines={result.template.ending} />
            </ResultCard>

            <ResultCard id="sentence-bank" title="你的个人句库">
              <div className="grid gap-3 lg:grid-cols-2">
                {result.sentenceBank.map((item) => (
                  <div className="liquid-glass rounded-2xl p-3" key={item.english}>
                    <p className="text-xs font-bold text-[#b8813d]">{item.chinese}</p>
                    <p className="mt-1 font-bold text-[#3f3026]">{item.english}</p>
                    <p className="mt-1 text-xs text-[#8b684b]">{item.usage}</p>
                  </div>
                ))}
              </div>
            </ResultCard>

            <ResultCard id="replacement" title="不同题型可以这样替换">
              {Object.entries(result.replacementSentences).map(([type, lines]) => (
                <div className="field-glass rounded-2xl p-3" key={type}>
                  <p className="mb-1 text-xs font-black text-[#b8813d]">
                    {questionTypeLabels[type as keyof typeof questionTypeLabels]}
                  </p>
                  {lines.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              ))}
            </ResultCard>

            <ResultCard id="sample" title="示例作文">
              <Badge>{result.sampleEssay.chineseOutline}</Badge>
              <p className="leading-8">{result.sampleEssay.englishEssay}</p>
            </ResultCard>

            <Card id="memorize" className="space-y-4 border-[#d89a3a] bg-[#fff1d2]">
              <SectionTitle title="考前只背这一块" />
              <TemplateBlock label="3 句开头" lines={result.memorizationVersion.opening} numbered />
              <TemplateBlock label="5 句中间句" lines={result.memorizationVersion.body} numbered />
              <TemplateBlock label="2 句结尾" lines={result.memorizationVersion.ending} numbered />
              <TemplateBlock label="10 个万能短语" lines={result.memorizationVersion.phrases} numbered />
            </Card>
          </div>
        </section>

        <Button className="w-full" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} variant="secondary">
          回到顶部
        </Button>
      </main>

      <div className="fixed inset-x-3 bottom-4 z-30 mx-auto grid max-w-[406px] grid-cols-3 gap-2 rounded-[28px] border border-[#eadbc5] bg-[#fffaf2]/95 px-3 py-3 shadow-[0_18px_45px_rgba(111,75,50,0.16)] backdrop-blur md:bottom-8 md:left-1/2 md:right-auto md:w-[min(760px,calc(100vw-3rem))] md:max-w-none md:-translate-x-1/2 md:px-4">
        <Button className="px-2 text-xs" onClick={() => handleCopy("memo")}>复制背诵版</Button>
        <Button className="px-2 text-xs" onClick={() => handleCopy("full")} variant="secondary">复制全文</Button>
        <ButtonLink className="px-2 text-xs" href="/koi-pond" variant="teal">去许愿</ButtonLink>
      </div>
    </MobileFrame>
  );
}

const questionTypeLabels = {
  opinion: "观点类",
  phenomenon: "现象类",
  suggestion: "建议类",
  experience: "经历类",
  application: "应用文",
};

function ResultCard({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="scroll-mt-28 space-y-4" id={id}>
      <h2 className="ink-title text-2xl font-black">{title}</h2>
      <div className="space-y-3 text-sm leading-7 text-[#60422d]">{children}</div>
    </Card>
  );
}

function TemplateBlock({
  label,
  lines,
  numbered = false,
}: {
  label: string;
  lines: string[];
  numbered?: boolean;
}) {
  return (
    <div className="space-y-2 rounded-2xl bg-white/70 p-3 text-sm leading-7 text-[#60422d]">
      <p className="font-black text-[#4a3020]">{label}</p>
      {lines.map((line, index) => (
        <p key={line}>{numbered ? `${index + 1}. ` : ""}{line}</p>
      ))}
    </div>
  );
}
