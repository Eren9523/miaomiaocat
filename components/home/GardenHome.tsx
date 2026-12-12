import Link from "next/link";

import { BrandIcon } from "@/components/brand/BrandIcon";
import { GardenIllustration } from "@/components/brand/GardenIllustration";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MobileTabBar } from "@/components/mobile/MobileTabBar";

const paths = [
  { icon: "write", title: "作文示例", description: "看一篇英文范文怎样提炼成三段式模板和个人句库。", href: "/result/mock?example=1", action: "查看示例" },
  { icon: "pond", title: "锦鲤池", description: "轻点水面投喂锦鲤，拾起漂过的愿叶。", href: "/koi-pond", action: "去池边坐坐" },
  { icon: "wish", title: "愿望墙", description: "写下备考心愿，也为其他正在努力的人送一句祝福。", href: "/wish-wall", action: "查看心愿" },
] as const;

export function GardenHome() {
  return (
    <div className="garden-shell garden-home">
      <SiteHeader />
      <main id="main-content">
        <section className="garden-hero">
          <div className="garden-hero__copy">
            <p className="garden-eyebrow">四六级作文定制</p>
            <h1>用自己的想法，<br />写好<span>英文作文。</span></h1>
            <p className="garden-hero__description">写下中文观点、理由和例子，整理成英文范文，<br className="garden-desktop-break" />再留下你在考场上写得出来的句式。</p>
            <div className="garden-hero__actions">
              <Link className="garden-button garden-button--large" href="/generate" prefetch={false}>开始定制作文 <span aria-hidden="true">↗</span></Link>
              <Link className="garden-button garden-button--outline garden-button--large" href="/result/mock?example=1#sample" prefetch={false}>先看一篇范文</Link>
            </div>
          </div>
          <div className="garden-hero__art">
            <GardenIllustration alt="草帽猫猫在临水书亭前读书，石阶下有锦鲤与荷花" className="garden-hero__image" scene="reading-garden" />
          </div>
        </section>
        <section aria-label="范文与庭院" className="garden-paths">
          <div className="garden-paths__grid">
            {paths.map((path) => (
              <Link className="garden-path" href={path.href} key={path.icon} prefetch={false}>
                <BrandIcon name={path.icon} />
                <h3>{path.title}</h3>
                <p>{path.description}</p>
                <span className="garden-path__action">{path.action}<span aria-hidden="true">↗</span></span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <footer className="garden-footer"><span>喵喵庙</span><span>AI 辅助的四六级写作练习</span></footer>
      <MobileTabBar />
    </div>
  );
}
