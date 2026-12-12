"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { BrandIcon } from "@/components/brand/BrandIcon";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MobileTabBar } from "@/components/mobile/MobileTabBar";
import { FishFoodPanel } from "@/src/components/pond/FishFoodPanel";
import { KoiPondCanvas } from "@/src/components/pond/KoiPondCanvas";
import { useWishStore } from "@/src/stores/useWishStore";
import "./pool.css";

export function KoiPondPage() {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (!quiet) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('dialog[open], [role="dialog"]')) setQuiet(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [quiet]);
  const [pondStatus, setPondStatus] = useState<"loading" | "ready" | "error">("loading");
  const entryNotice = useWishStore((state) => state.entryNotice);
  const clearEntryNotice = useWishStore((state) => state.clearEntryNotice);

  useEffect(() => {
    if (!entryNotice) return;
    const timer = window.setTimeout(clearEntryNotice, 3200);
    return () => window.clearTimeout(timer);
  }, [entryNotice, clearEntryNotice]);

  return (
    <div className={`garden-shell garden-pond${quiet ? " garden-pond--quiet" : ""}`}>
      <SiteHeader />
      <main className="garden-pond__layout" id="main-content">
        <div className="garden-pond__intro">
          <p className="garden-eyebrow">庭院一隅 / 留一点闲暇</p>
          <h1>
            锦鲤池
            <span className="garden-seal" aria-hidden="true">
              有<br />余
            </span>
          </h1>
          <p className="garden-pond__description">
            水慢慢流，心慢慢静。
            <br />
            在池边坐一会，给努力的自己一点好运。
          </p>
        </div>
        <section aria-label="可互动的锦鲤池" className="garden-pond__water">
          <KoiPondCanvas onStatusChange={setPondStatus} />
          {pondStatus === "ready" && (
            <button
              type="button"
              aria-label={quiet ? "显示界面" : "隐藏界面"}
              title={quiet ? "显示界面 (Esc)" : "隐藏界面"}
              onClick={() => setQuiet((v) => !v)}
              className="pond-quiet"
            >
              <svg
                aria-hidden="true"
                width="23"
                height="23"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d={quiet ? "M3 8h5V3m8 0v5h5M3 16h5v5m8 0v-5h5" : "M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5"}
                />
              </svg>
            </button>
          )}
          <div className="garden-pond__caption">
            <span className="garden-live" role="status">
              <span />{" "}
              {pondStatus === "ready"
                ? "鱼儿正在悠游"
                : pondStatus === "error"
                  ? "水池暂未就绪"
                  : "正在铺开水面"}
            </span>
            <span>
              <span className="pond-drag-tip">左右拖动环看 · </span>点水投喂 · 点愿叶读心愿
            </span>
          </div>
        </section>
        <aside aria-label="投喂与心愿" className="garden-pond__tools">
          <FishFoodPanel disabled={pondStatus !== "ready"} />
          <div className="garden-pond__links">
            <Link href="/write-wish" prefetch={false}>
              <BrandIcon name="write" />
              <span>
                写个心愿<small>让期待随愿叶漂流</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
            <Link href="/wish-wall" prefetch={false}>
              <BrandIcon name="wish" />
              <span>
                送句祝福<small>陪另一个人一起努力</small>
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <Link className="garden-pond__repay" href="/repay" prefetch={false}>
            还愿 <span aria-hidden="true">→</span>
          </Link>
        </aside>
      </main>
      <footer className="garden-footer garden-pond__footer">
        <span>有鱼、有水，也有正在努力的你。</span>
        <Link href="/koi-pond/lab" prefetch={false}>
          水体实验室 ↗
        </Link>
      </footer>
      <MobileTabBar />
      {entryNotice ? (
        <div className="garden-toast" role="status">
          {entryNotice}
        </div>
      ) : null}
    </div>
  );
}
