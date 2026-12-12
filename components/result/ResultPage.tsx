"use client";

import type { ReactNode } from "react";
import { useState, useSyncExternalStore } from "react";

import { GardenIllustration } from "@/components/brand/GardenIllustration";
import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Toast } from "@/components/ui/Toast";
import { mockGenerationResult } from "@/data/mock";
import { countEssayWords, formatFullResult, formatMemorization, sourcedSentences } from "@/lib/format";
import { readStoredGeneration } from "@/lib/generated-result";
import type { GenerationApiResponse, GenerationResult } from "@/types";
import { generationLabels, questionTypeLabels } from "@/types";

const workspaceSections = [
  { href: "#sample", label: "示例作文" },
  { href: "#diagnosis", label: "风格诊断" },
  { href: "#template", label: "三段模板" },
  { href: "#sentence-bank", label: "个人句库" },
  { href: "#replacement", label: "题型替换" },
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

export function ResultPage({ showExample = false }: { showExample?: boolean }) {
  const [toast, setToast] = useState("");
  const storedGeneration = useSyncExternalStore(
    subscribeToStoredGeneration,
    getStoredGenerationSnapshot,
    getStoredGenerationServerSnapshot,
  ) as GenerationApiResponse | null;
  const savedGeneration = showExample || storedGeneration?.provider === "mock" ? null : storedGeneration;
  if (!showExample && !savedGeneration) {
    return (
      <MobileFrame bottomNav={false}>
        <main className="garden-result motion-page">
          <h1 className="ink-title text-2xl">这个标签页里还没有定制作文</h1>
          <p className="my-4">结果保存在生成作文的标签页里。请回到原标签页，或从中文思路开始一篇新练习。</p>
          <ButtonLink href="/generate">开始写作</ButtonLink>
        </main>
      </MobileFrame>
    );
  }
  const result: GenerationResult = savedGeneration?.result ?? mockGenerationResult;
  const { sampleEssay, memorizationVersion } = result;
  const paragraphs = sampleEssay.englishEssay.trim().split(/\n\s*\n/);
  const wordCount = countEssayWords(sampleEssay.englishEssay);
  const sourceLabel = savedGeneration ? generationLabels[savedGeneration.provider] : "写作示例";
  const essayTitle = savedGeneration ? "我的定制作文" : "示例作文";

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
      <Toast message={toast} onDismiss={() => setToast("")} />
      <main className="garden-result motion-page">
        <header className="garden-result__intro">
          <div>
            <p className="garden-eyebrow">{sourceLabel}</p>
            <h1>{savedGeneration ? "你的写作练习" : "从一篇范文到写作模板"}</h1>
            <p className="text-sm leading-7 text-[#795d46]">
              {savedGeneration
                ? "先读正文，再对照三段模板和背诵清单。关闭标签页前，记得复制保存。"
                : "这份示例演示如何从正文里提炼可替换的句式和句库。"}
            </p>
            <div className="garden-result__links">
              <ButtonLink href="/generate">{savedGeneration ? "再练一篇" : "定制我的模板"}</ButtonLink>
              <ButtonLink href="/write-wish" variant="secondary">写下心愿</ButtonLink>
              <ButtonLink href="/wish-wall" variant="ghost">看愿望墙</ButtonLink>
            </div>
          </div>
          <div className="garden-result__illustration" aria-hidden="true">
            <GardenIllustration alt="" className="garden-result__art" scene="writing-veranda" />
          </div>
        </header>

        <section className="grid gap-5 lg:grid-cols-[228px_minmax(0,1fr)]">
          <aside className="hidden self-start lg:sticky lg:top-24 lg:block">
            <Card className="space-y-4">
              <div>
                <h2 className="ink-title text-xl font-bold">写作目录</h2>
              </div>
              <div className="grid gap-2">
                <Button className="w-full" onClick={() => handleCopy("memo")}>
                  复制背诵版
                </Button>
                <Button className="w-full" onClick={() => handleCopy("full")} variant="secondary">
                  复制完整模板
                </Button>
                <ButtonLink href="/koi-pond" variant="ghost">去许愿</ButtonLink>
              </div>
              <nav aria-label="写作结果目录" className="grid gap-1 text-sm text-[#6f4b32]">
                {workspaceSections.map((section) => (
                  <a
                    className="liquid-nav-item tap-surface flex min-h-11 items-center rounded-2xl border border-[#eadbc5]/60 bg-white/46 px-3 py-2"
                    href={section.href}
                    key={section.href}
                  >
                    {section.href === "#sample" ? essayTitle : section.label}
                  </a>
                ))}
              </nav>
            </Card>
          </aside>

          <div className="min-w-0 space-y-5">
            <ResultCard id="sample" title={essayTitle}>
              <p className="whitespace-pre-line">{sampleEssay.chineseOutline}</p>
              <Badge>{wordCount} 词</Badge>
              <div className="garden-result__essay" lang="en">
                {paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
              </div>
            </ResultCard>

            <ResultCard id="diagnosis" title="写作风格诊断">
              <p>{result.diagnosis.logicStyle}</p>
              <p>{result.diagnosis.languageStyle}</p>
              <p>{result.diagnosis.risk}</p>
              <p>{result.diagnosis.recommendedTemplate}</p>
            </ResultCard>

            <ResultCard id="template" title="你的三段式模板">
              <TemplateBlock label="开头段" lines={result.template.opening} />
              <TemplateBlock label="中间段" lines={result.template.body} />
              <TemplateBlock label="结尾段" lines={result.template.ending} />
            </ResultCard>

            <ResultCard id="sentence-bank" title="你的个人句库">
              <div className="grid gap-3 lg:grid-cols-2">
                {sourcedSentences(result).map((item, index) => (
                  <div className="liquid-glass rounded-2xl p-3" key={index}>
                    <p className="mb-1 text-xs font-bold text-[#436a5a]">{item.source}</p>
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

            <Card id="memorize" className="scroll-mt-28 space-y-4">
              <SectionTitle title="考前背诵版" />
              <TemplateBlock label={`${memorizationVersion.opening.length} 句开头`} lines={memorizationVersion.opening} numbered />
              <TemplateBlock label={`${memorizationVersion.body.length} 句中间句`} lines={memorizationVersion.body} numbered />
              <TemplateBlock label={`${memorizationVersion.ending.length} 句结尾`} lines={memorizationVersion.ending} numbered />
              <TemplateBlock label={`${memorizationVersion.phrases.length} 个常用短语`} lines={memorizationVersion.phrases} numbered />
            </Card>
          </div>
        </section>

        <Button className="w-full" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} variant="secondary">
          回到顶部
        </Button>
      </main>

      <div className="garden-result__actions">
        <Button className="px-2 text-xs" onClick={() => handleCopy("memo")}>复制背诵版</Button>
        <Button className="px-2 text-xs" onClick={() => handleCopy("full")} variant="secondary">复制全文</Button>
        <ButtonLink className="px-2 text-xs" href="/koi-pond" variant="teal">去许愿</ButtonLink>
      </div>
    </MobileFrame>
  );
}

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
