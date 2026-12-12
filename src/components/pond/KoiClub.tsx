"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CatDrawing } from "@/components/home/DjCat";
import { WishLeafModal } from "@/src/components/wish/WishLeafModal";
import { useWishStore } from "@/src/stores/useWishStore";
import { usePondStore } from "@/src/stores/usePondStore";
import "./club.css";

function wishAt(index: number) {
  const visible = useWishStore.getState().wishes.filter((w) => w.visibility === "public");
  return visible[index % visible.length]?.id ?? null;
}

export function KoiClub({ onFallback }: { onFallback: (legacy: boolean) => void }) {
  const host = useRef<HTMLElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const interval = useRef<number | null>(null);
  const engine = useRef<ReturnType<typeof import("@/src/engine/koi-club").mountClub> | null>(null);
  const [ready, setReady] = useState(false),
    [quiet, setQuiet] = useState(false),
    [leaf, select] = useState<string | null>(null);
  const balance = usePondStore((s) => s.foodBalance);
  const empty = usePondStore((s) => s.buyPromptOpen);
  const request = usePondStore((s) => s.requestFeedAt);
  const next = usePondStore((s) => s.feedRequest.id);
  const entry = useWishStore((s) => s.entryNotice);
  const selected = useWishStore((s) => s.wishes.find((w) => w.id === leaf && w.visibility === "public"));
  function stop() {
    if (interval.current !== null) window.clearInterval(interval.current);
    interval.current = null;
  }
  useEffect(() => {
    const node = host.current!;
    let mounted = true;
    const fallback = () => {
      if (mounted) onFallback(true);
    };
    performance.clearMarks("koi-pond-ready");
    const timeout = window.setTimeout(fallback, 20000);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuiet(false);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("blur", stop);
    import("@/src/engine/koi-club")
      .then(({ mountClub }) => {
        if (!mounted) return;
        engine.current = mountClub(
          node,
          () => usePondStore.getState().consumeFood(),
          (index: number) => select(wishAt(index)),
          fallback,
        );
        window.clearTimeout(timeout);
        performance.mark("koi-pond-ready");
        setReady(true);
      })
      .catch(fallback);
    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", stop);
      stop();
      engine.current?.destroy();
      engine.current = null;
    };
  }, [onFallback]);
  useEffect(() => {
    const pond = usePondStore.getState();
    if (!ready || !next || !engine.current || pond.handledFeedRequestId >= next) return;
    pond.markFeedHandled(next);
    engine.current.scatter();
  }, [ready, next]);
  useEffect(() => {
    if (!entry) return;
    const timer = setTimeout(useWishStore.getState().clearEntryNotice, 3200);
    return () => clearTimeout(timer);
  }, [entry]);
  return (
    <>
      <main
        className="koi-club"
        id="main-content"
        ref={host}
        data-quiet={quiet}
        data-koi-ready={ready}
        data-pond-view="club"
      >
        <canvas aria-label="点击水面投喂，拖动环视池塘"></canvas>
        <header>
          <Link className="logo" href="/" prefetch={false} aria-label="回喵喵庙首页">
            <svg viewBox="0 0 62 52">
              <path
                fill="var(--pink)"
                d="M4 25L6 3Q7 0 10 2L23 12Q31 10 39 12L52 2Q56 -1 56 4L58 25C70 60 -9 60 4 25Z"
              />
              <ellipse cx="22" cy="29" rx="6" ry="9" />
              <ellipse cx="40" cy="29" rx="6" ry="9" />
            </svg>
            喵喵庙
          </Link>
          <nav aria-label="池景控制">
            <button id="pal" title="换个配色" aria-label="换个配色">
              <i></i>
              <i></i>
              <i></i>
            </button>
            <button id="pause" aria-label="暂停" title="暂停">
              <svg viewBox="0 0 28 28">
                <path d="M5 4H11V24H5ZM17 4H23V24H17Z" />
              </svg>
            </button>
            <button aria-label="打开导航" popoverTarget="club-menu">
              <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M4 6h16M4 12h12M4 18h16" />
              </svg>
            </button>
          </nav>
        </header>
        <div className="intro">
          <h1>
            <i>锦</i>
            <i>鲤</i>
            <i>池</i>
            <svg viewBox="0 0 150 110" className="ray">
              <path
                d="M24 75L52 12M53 85L113 33M74 104L141 90"
                stroke="var(--lime)"
                strokeWidth="14"
                fill="none"
              />
            </svg>
            <svg viewBox="0 0 294 35" className="mark">
              <path
                d="M8 12Q95 1 277 11Q151 10 73 29"
                stroke="#ff6442"
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
          </h1>
          <b>KOI CLUB　✦　AFTER CLASS</b>
        </div>
        <div className="hint">
          <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.5">
            <ellipse cx="20" cy="27" rx="18" ry="7" />
            <ellipse cx="20" cy="26" rx="9" ry="3" />
            <path d="M20 4Q9 19 20 19Q31 19 20 4Z" fill="currentColor" />
          </svg>
          点水投喂 · 点荷叶读心愿 · 拖动环视
        </div>
        <button id="paw" disabled={!ready} aria-label="让猫猫撒鱼粮" title="让猫猫撒鱼粮">
          <CatDrawing />
        </button>
        <aside>
          <button
            id="feed"
            disabled={!ready}
            title="每次消耗 1 份鱼粮，长按连续投喂"
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary) return;
              stop();
              request();
              interval.current = window.setInterval(() => {
                if (!usePondStore.getState().foodBalance) {
                  stop();
                  usePondStore.getState().showBuyPrompt();
                } else request();
              }, 400);
            }}
            onClick={(e) => {
              if (!e.detail) request();
            }}
            onBlur={stop}
            onPointerUp={stop}
            onPointerCancel={stop}
            onPointerLeave={stop}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg viewBox="0 0 36 36">
              <path
                d="M4 4L25 6L32 24L17 19L9 27Z"
                fill="#fff"
                stroke="#11111a"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path d="M14 13L25 6L17 19L9 27Z" />
              <circle cx="19" cy="28" r="3" />
              <circle cx="31" cy="32" r="2.5" />
              <circle cx="24" cy="23" r="2.3" />
            </svg>
            投喂锦鲤
            <b id="count" data-food-balance title="剩余鱼粮" aria-label={`剩余鱼粮 ${balance} 份`}>
              {balance}
            </b>
          </button>
          <button id="eye" disabled={!ready} title="切换视角" aria-label="切换视角" aria-pressed="false">
            <svg viewBox="0 0 48 48">
              <path d="M2 24Q24 -8 46 24Q24 56 2 24Z" fill="white" stroke="#11111a" strokeWidth="3" />
              <circle cx="24" cy="24" r="11" />
              <circle cx="28" cy="20" r="4" fill="white" />
            </svg>
          </button>
        </aside>
        <output id="ripple" aria-hidden="true"></output>
        <div id="club-menu" popover="auto" ref={menu} onClick={() => menu.current?.hidePopover()}>
          <Link href="/" prefetch={false}>
            返回首页
          </Link>
          <Link href="/generate" prefetch={false}>
            作文定制
          </Link>
          <button onClick={() => select(wishAt(0))}>读一片愿叶</button>
          <Link href="/write-wish" prefetch={false}>
            写个心愿
          </Link>
          <Link href="/wish-wall" prefetch={false}>
            愿望墙
          </Link>
          <Link href="/repay" prefetch={false}>
            还愿
          </Link>
          <Link href="/koi-pond?shore=a" prefetch={false}>
            庭院池景 ↗
          </Link>
          <button onClick={() => setQuiet(true)}>隐藏界面</button>
        </div>
        {quiet && (
          <button className="club-restore" aria-label="显示界面" onClick={() => setQuiet(false)}>
            ↙
          </button>
        )}
        {!ready && (
          <div className="club-note" role="status">
            正在铺开水面…
          </div>
        )}
        {ready && entry && (
          <div className="club-note" role="status">
            {entry}
          </div>
        )}
        {empty && (
          <div className="club-note" role="status">
            鱼粮用完啦<button onClick={() => usePondStore.getState().addFood(128)}>模拟补充 128 份</button>
            <button onClick={() => usePondStore.getState().closeBuyPrompt()}>稍后</button>
          </div>
        )}
      </main>
      {selected && (
        <WishLeafModal
          wish={selected}
          onBless={() => useWishStore.getState().blessWish(selected.id)}
          onClose={() => select(null)}
          onFeed={() => {
            select(null);
            request({ reason: "blessing" });
          }}
        />
      )}
    </>
  );
}
