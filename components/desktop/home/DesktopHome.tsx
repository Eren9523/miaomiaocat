import Image from "next/image";
import Link from "next/link";

import { SealStamp } from "@/components/brand/SealStamp";
import { DesktopHeader } from "@/components/desktop/DesktopHeader";
import { APP_NAME } from "@/lib/brand";

const FEATURES = [
  {
    title: "减少模板腔",
    desc: "按你的表达习惯生成，尽量避开千篇一律的套路句。",
    icon: "M5 4h11l3 3v13H5z M16 4v3h3",
  },
  {
    title: "个性化提炼",
    desc: "提炼你的高频句式，整理成可背诵的专属表达。",
    icon: "M4 18l9-9 3 3-9 9H4z M13 6l3-3 3 3-3 3z",
  },
  {
    title: "四六级适用",
    desc: "覆盖观点、现象、建议等常见题型与场景。",
    icon: "M4 5h16v12H4z M8 9h8 M8 13h5",
  },
  {
    title: "国风治愈体验",
    desc: "水彩国风、锦鲤许愿，让备考也有好心情。",
    icon: "M12 3c3 4 3 7 0 10-3-3-3-6 0-10z M5 14c4 0 7 3 7 6-4 0-7-3-7-6z",
  },
] as const;

export function DesktopHome() {
  return (
    <div className="min-h-screen bg-white">
      <DesktopHeader />

      <main className="motion-page mx-auto w-full max-w-[1280px] px-8">
        <section className="grid items-center gap-6 py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-14">
          <div className="max-w-[520px]">
            <div className="flex items-start gap-2 sm:gap-3">
              <h1 className="ink-title text-[2.35rem] font-black leading-tight sm:text-5xl lg:text-6xl">
                四六级作文
                <br />
                {APP_NAME}
              </h1>
              <SealStamp className="translate-y-2" />
            </div>
            <p className="mt-6 text-xl font-black text-[#6f4b32]">你的专属四六级作文模板定制</p>
            <p className="mt-4 text-base leading-8 text-[#8a6f54]">
              结合你的话题与风格，整理更贴近你表达习惯的范文，
              <br className="hidden lg:block" />
              让写作轻松，让表达脱口而出。
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                className="tap-surface inline-flex min-h-13 items-center gap-2 rounded-full bg-gradient-to-b from-[#c9a06c] to-[#b9894f] px-7 py-3.5 text-base font-black text-white shadow-[0_8px_0_#9a6f3f]"
                href="/generate"
              >
                开始定制模板
                <span aria-hidden>→</span>
              </Link>
              <Link
                className="tap-surface inline-flex min-h-13 items-center gap-2 rounded-full border border-[#d8bc91] bg-white px-7 py-3.5 text-base font-black text-[#8c623b] hover:bg-[#fbf5ea]"
                href="/koi-pond"
                prefetch={false}
              >
                去锦鲤池许愿
              </Link>
            </div>
          </div>

          <div className="relative">
            <Image
              alt="喵喵庙中式庭院里的猫猫"
              className="mx-auto h-auto w-full max-w-[560px] object-contain"
              fetchPriority="high"
              height={1200}
              sizes="(min-width: 1280px) 560px, (min-width: 1024px) calc(50vw - 44px), calc(100vw - 64px)"
              src="/assets/cat-koi/pond-courtyard.png"
              width={960}
            />
          </div>
        </section>

        <section className="grid gap-5 pb-16 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <article
              className="surface-card rounded-[24px] border border-[#efe4d1] bg-[#fffdf8] p-6 shadow-[0_14px_36px_rgba(111,75,50,0.07)]"
              key={feature.title}
            >
              <span className="grid h-11 w-11 place-items-center rounded-2xl border border-[#ecdfc7] bg-[#f7efe1] text-[#b08a52]">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                  <path d={feature.icon} strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <h2 className="mt-4 text-lg font-black text-[#49311f]">{feature.title}</h2>
              <p className="mt-2 text-sm leading-7 text-[#8a6f54]">{feature.desc}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
