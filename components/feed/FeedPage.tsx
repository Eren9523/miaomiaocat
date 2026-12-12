"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { MobileFrame } from "@/components/layout/MobileFrame";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, TextArea, TextInput } from "@/components/ui/FormField";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { Toast } from "@/components/ui/Toast";
import { feedOptions, heroAssets } from "@/data/mock";
import { validateFeedNote } from "@/lib/validate";

export function FeedPage() {
  const router = useRouter();
  const [selectedAmount, setSelectedAmount] = useState(6.6);
  const [customAmount, setCustomAmount] = useState("");
  const [note, setNote] = useState("");
  const [toast, setToast] = useState("");

  function submitFeed() {
    const validation = validateFeedNote(note);
    if (!validation.ok) {
      setToast(validation.message);
      return;
    }

    setToast("投喂记录已收到，稍后回到锦鲤池。");
    window.setTimeout(() => router.push("/koi-pond"), 420);
  }

  return (
    <MobileFrame>
      <Toast message={toast} onDismiss={() => setToast("")} />
      <main className="paper-texture motion-page bottom-safe space-y-5 px-4 pt-5 lg:space-y-8">
        <Card className="overflow-hidden p-0 lg:grid lg:min-h-[520px] lg:grid-cols-[1fr_0.9fr]">
          <div className="relative min-h-[360px] overflow-hidden lg:min-h-full">
            <Image
              alt="猫猫给锦鲤添粮"
              className="object-cover object-center"
              fill
              priority
              sizes="(max-width: 768px) 100vw, 52vw"
              src={heroAssets.feed}
            />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_44%_42%,rgba(255,255,255,0)_0,rgba(255,255,255,0)_48%,rgba(255,255,255,0.62)_100%)]" />
          </div>
          <div className="space-y-3 p-5 lg:flex lg:flex-col lg:justify-center lg:p-8">
            <Badge>自愿支持</Badge>
            <SectionTitle
              description="投喂完全自愿，不影响任何功能。不投喂也可以正常生成模板、许愿和还愿。"
              title="帮猫猫给锦鲤添点粮"
            />
          </div>
        </Card>

        <section className="grid gap-5 lg:grid-cols-[0.92fr_1.08fr]">
          <Card className="space-y-4">
            <h2 className="ink-title text-2xl font-black">选择添粮心意</h2>
            <div className="grid grid-cols-3 gap-3">
              {feedOptions.map((option) => (
                <button
                  className={`liquid-glass liquid-choice tap-surface rounded-3xl p-3 text-center ${
                    selectedAmount === option.amount
                      ? "is-active"
                      : ""
                  }`}
                  key={option.amount}
                  onClick={() => setSelectedAmount(option.amount)}
                  type="button"
                >
                  <p className="text-xl font-black text-[#4a3020]">¥{option.amount}</p>
                  <p className="mt-1 text-xs font-bold text-[#8b684b]">{option.title}</p>
                </button>
              ))}
            </div>
            <Field label="自定义金额">
              <TextInput
                inputMode="decimal"
                onChange={(event) => {
                  setCustomAmount(event.target.value);
                  setSelectedAmount(Number(event.target.value) || selectedAmount);
                }}
                placeholder="可不填"
                value={customAmount}
              />
            </Field>
          </Card>

          <Card className="space-y-4">
            <h2 className="ink-title text-2xl font-black">自愿支持登记</h2>
            <div className="liquid-glass grid min-h-44 place-items-center rounded-[28px] p-5 text-center">
              <div>
                <p className="float-soft text-5xl">锦鲤</p>
                <p className="mt-3 text-sm font-bold text-[#8b684b]">
                  当前版本只记录你的支持意向，不在网页内发起真实支付。
                </p>
                <p className="mt-2 text-xs leading-5 text-[#b8813d]">
                  后续可接入微信、支付宝、爱发电或其他固定收款链接。
                </p>
              </div>
            </div>
            <Field hint={`${note.length}/120，可选`} label="投喂留言">
              <TextArea
                maxLength={120}
                onChange={(event) => setNote(event.target.value)}
                rows={4}
                value={note}
              />
            </Field>
          </Card>
        </section>

        <Card className="space-y-3 bg-[#f6fbf8]">
          <h2 className="font-black text-[#365f56]">合规提示</h2>
          <p className="text-sm leading-7 text-[#4f6f67]">
            投喂是自愿支持，不代表任何考试结果承诺，也不会影响生成内容。
          </p>
          <div className="grid gap-3">
            <Button onClick={submitFeed}>我已投喂，返回锦鲤池</Button>
            <Button onClick={() => router.push("/koi-pond")} variant="secondary">
              暂时不投喂，返回锦鲤池
            </Button>
          </div>
        </Card>
      </main>
    </MobileFrame>
  );
}
