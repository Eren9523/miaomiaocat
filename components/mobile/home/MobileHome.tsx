import Image from "next/image";
import Link from "next/link";

import { SealStamp } from "@/components/brand/SealStamp";
import { MobileTabBar } from "@/components/mobile/MobileTabBar";
import { APP_NAME } from "@/lib/brand";

const STEPS = [
  { n: 1, title: "选择类型", desc: "选择作文题型" },
  { n: 2, title: "写下想法", desc: "输入中文思路" },
  { n: 3, title: "猫猫生成", desc: "整理背诵版" },
  { n: 4, title: "回来还愿", desc: "记录好消息" },
] as const;

const TILES = [
  { title: "背诵清单", desc: "查看示例结果", href: "/result/mock" },
  { title: "范文参考", desc: "拆开模板结构", href: "/result/mock#sample" },
  { title: "写作定制", desc: "输入中文想法", href: "/generate" },
  { title: "愿望墙", desc: "看看大家心愿", href: "/wish-wall" },
] as const;

export function MobileHome() {
  return (
    <div className="min-h-screen bg-white pb-24">
      <main className="motion-page mx-auto w-full max-w-md px-5 pt-6">
        <header className="text-center">
          <div className="flex items-center justify-center gap-2">
            <h1 className="ink-title text-3xl font-black">四六级作文 · {APP_NAME}</h1>
            <SealStamp className="translate-y-1" />
          </div>
          <p className="mt-3 text-sm font-bold leading-6 text-[#8a6f54]">
            写下你的中文想法
            <br />
            一键生成专属四六级写作模板
          </p>
        </header>

        <div className="mt-5 overflow-hidden rounded-[28px] border border-[#f0e7d6] bg-[#fffdf8]">
          <Image
            alt="猫猫在书房写作文"
            className="h-auto w-full object-contain"
            fetchPriority="high"
            height={1200}
            sizes="(max-width: 448px) calc(100vw - 40px), 408px"
            src="/assets/cat-koi/writing-room.png"
            width={960}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <Link
            className="tap-surface rounded-[22px] bg-gradient-to-b from-[#c9a06c] to-[#b9894f] p-4 text-white shadow-[0_7px_0_#9a6f3f]"
            href="/generate"
          >
            <p className="text-base font-black">开始生成模板</p>
            <p className="mt-1 text-xs font-bold text-white/85">一键生成专属四六级写作模板</p>
          </Link>
          <Link
            className="tap-surface rounded-[22px] border border-[#e8dcc4] bg-[#fffdf8] p-4 text-[#6f4b32] shadow-[0_7px_0_#ece0cb]"
            href="/koi-pond"
            prefetch={false}
          >
            <p className="text-base font-black">去锦鲤池许愿</p>
            <p className="mt-1 text-xs font-bold text-[#a08a6b]">向锦鲤许下心愿，考后回来还愿</p>
          </Link>
        </div>

        <div className="mt-4 rounded-[22px] border border-[#f0e7d6] bg-[#fffdf8] p-4">
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {STEPS.map((step) => (
              <div key={step.n}>
                <span className="mx-auto grid h-8 w-8 place-items-center rounded-full bg-[#f6e7c6] text-sm font-black text-[#9a6f3f]">
                  {step.n}
                </span>
                <p className="mt-2 text-xs font-black text-[#5f4630]">{step.title}</p>
                <p className="mt-0.5 text-[10px] leading-tight text-[#a08a6b]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          {TILES.map((tile) => (
            <Link
              className="tap-surface rounded-[20px] border border-[#f0e7d6] bg-[#fffdf8] p-4"
              href={tile.href}
              key={tile.title}
              prefetch={false}
            >
              <p className="text-sm font-black text-[#5f4630]">{tile.title}</p>
              <p className="mt-1 text-[11px] leading-tight text-[#a08a6b]">{tile.desc}</p>
            </Link>
          ))}
        </div>
      </main>

      <MobileTabBar />
    </div>
  );
}
