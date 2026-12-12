import Image from "next/image";

import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/SectionTitle";
import { MobileFrame } from "@/components/layout/MobileFrame";
import {
  heroAssets,
  mockGenerationResult,
  mockRepayments,
  mockWishes,
  processSteps,
} from "@/data/mock";

export function HomePage() {
  return (
    <MobileFrame>
      <main className="paper-texture motion-page bottom-safe space-y-6 px-4 pt-5 lg:space-y-8">
        <section className="grid gap-5 lg:min-h-[calc(100vh-132px)] lg:grid-cols-[minmax(0,1.08fr)_minmax(340px,0.92fr)] lg:items-stretch lg:gap-6">
          <Card className="order-1 flex flex-col justify-between gap-6 overflow-hidden p-5 lg:order-2 lg:p-7">
            <div className="space-y-4">
              <Badge>网页端入口</Badge>
              <h1 className="ink-title text-[2.65rem] font-black leading-tight lg:text-6xl">
                别再硬背一眼模板味的四六级作文了
              </h1>
              <p className="text-sm leading-7 text-[#6f4b32] lg:text-base">
                用中文写下你的想法，猫猫会根据你的表达习惯，生成一套更像你自己能写出来的英语作文模板。
              </p>
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-black text-[#8b684b]">
                {["四级/六级", "中文输入", "复制背诵版"].map((item) => (
                  <span className="rounded-2xl border border-[#eadbc5] bg-white/75 px-2 py-2" key={item}>
                    {item}
                  </span>
                ))}
              </div>
            </div>
            <div className="grid gap-3">
              <ButtonLink className="shimmer min-h-14 text-base" href="/generate">
                让猫猫帮我生成模板
              </ButtonLink>
              <ButtonLink className="min-h-14 text-base" href="/koi-pond" variant="secondary">
                先去锦鲤池许个愿
              </ButtonLink>
            </div>
            <div className="liquid-glass rounded-[26px] p-4">
              <p className="text-xs font-black text-[#9a7656]">写作流程</p>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-[11px] font-black text-[#6f4b32]">
                {processSteps.map((step, index) => (
                  <div className="rounded-2xl bg-white/58 px-2 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]" key={step.title}>
                    <span className="mx-auto grid h-7 w-7 place-items-center rounded-full bg-[#f8d99b]">
                      {index + 1}
                    </span>
                    <span className="mt-2 block leading-4">{step.title}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <div className="order-2 relative overflow-hidden rounded-[32px] border border-[#eadbc5] bg-white shadow-[0_22px_54px_rgba(111,75,50,0.14)] lg:order-1">
            <Image
              alt="猫猫在书房里写作文"
              className="h-[360px] w-full object-contain object-center p-3 sm:h-[430px] lg:h-full lg:min-h-[620px] lg:p-6"
              height={1672}
              priority
              src={heroAssets.home}
              width={941}
            />
            <div className="pointer-events-none absolute left-4 top-4 rounded-full border border-[#eadbc5] bg-white/78 px-4 py-2 text-xs font-black text-[#795d46] shadow-[0_8px_22px_rgba(111,75,50,0.10)]">
              喵喵正在整理你的中文想法
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#fffdf8] to-transparent" />
          </div>
        </section>

        <section className="grid grid-cols-3 gap-3 lg:-mt-2">
          {[
            ["4", "步生成"],
            ["10", "句背诵"],
            ["6", "页 MVP"],
          ].map(([value, label]) => (
            <Card className="p-4 text-center" key={label}>
              <p className="text-2xl font-black text-[#4a3020]">{value}</p>
              <p className="mt-1 text-xs font-bold text-[#92735a]">{label}</p>
            </Card>
          ))}
        </section>

        <section className="space-y-3">
          <SectionTitle
            description="从想法到可背诵模板，先把流程做轻，再把心放稳。"
            title="四步交给猫猫"
          />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {processSteps.map((step, index) => (
              <Card className="p-4" key={step.title}>
                <div className="mb-3 flex items-center gap-2">
                  <span className="float-soft grid h-9 w-9 place-items-center rounded-2xl bg-[#f8d99b] font-black text-[#6f4b32]">
                    {index + 1}
                  </span>
                  <span className="text-xs font-black text-[#b8813d]">
                    Step {index + 1}
                  </span>
                </div>
                <h3 className="font-black text-[#4a3020]">{step.title}</h3>
                <p className="mt-2 text-xs leading-5 text-[#7b604a]">
                  {step.description}
                </p>
              </Card>
            ))}
          </div>
        </section>

        <Card className="space-y-4 lg:p-6">
          <SectionTitle eyebrow="生成结果示例" title="猫猫观察到：" />
          <div className="space-y-2 rounded-3xl bg-[#fff7e6] p-4 text-sm leading-7 text-[#60422d]">
            <p>{mockGenerationResult.diagnosis.logicStyle}</p>
            <p>{mockGenerationResult.diagnosis.languageStyle}</p>
            <p>建议使用：简单自然版模板。</p>
          </div>
          <div className="space-y-2 rounded-3xl border border-[#d8e9e4] bg-[#f3fbf8] p-4 text-sm leading-7 text-[#2d5f54]">
            <p>
              In my opinion, we should make good use of this change, but we
              should not depend on it too much.
            </p>
            <p>
              For example, it can help us save time and solve problems in daily
              life.
            </p>
          </div>
        </Card>

        <section className="space-y-3">
          <SectionTitle
            description="考前给自己一点仪式感，考后回来留一块小木牌。"
            title="锦鲤池预览"
          />
          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <Badge>普通许愿</Badge>
                <span className="text-sm font-black text-[#9a7656]">
                  #{mockWishes[0].id}
                </span>
              </div>
              <p className="text-sm leading-7 text-[#60422d]">
                {mockWishes[0].content}
              </p>
            </Card>
            <Card className="border-[#efc0a4] bg-[#fff4ec] p-4">
              <div className="mb-2 flex items-center justify-between">
                <Badge className="border-[#efc0a4] bg-white text-[#cf6a3a]">
                  已还愿
                </Badge>
                <span className="text-sm font-black text-[#9a7656]">
                  #{mockRepayments[0].id}
                </span>
              </div>
              <p className="text-sm leading-7 text-[#60422d]">
                查分后回来还愿。作文虽然一般，但这次终于写完了。
              </p>
            </Card>
          </div>
        </section>

        <Card className="space-y-3 bg-[#f6fbf8]">
          <h2 className="font-black text-[#365f56]">安心说明</h2>
          <div className="grid gap-2 text-sm leading-6 text-[#4f6f67]">
            <p>不承诺考试结果，只提供备考参考。</p>
            <p>不强制付费，不投喂也能正常使用。</p>
            <p>不展示真实个人信息，公开留言请保持匿名。</p>
            <p>生成结果仅供复习、背诵和考前整理使用。</p>
          </div>
        </Card>
      </main>
    </MobileFrame>
  );
}
