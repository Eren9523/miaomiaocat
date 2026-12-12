"use client";
import { mountFlight } from "./scrollFlight";
import { Lettering } from "./StoryArt";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Star } from "./DjCat";
const links = [
  ["首页", "#top"],
  ["作文定制", "/generate"],
  ["作文示例", "/result/mock?example=1#sample"],
  ["锦鲤池", "/koi-pond"],
  ["愿望墙", "/wish-wall"],
];
const colors = ["莓果粉", "薄荷绿", "雾紫色"];
export function PosterControls() {
  const [menu, setMenu] = useState(false);
  const [color, setColor] = useState(0);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".poster")!;
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const reset = () => setStopped(q.matches);
    reset();
    q.addEventListener("change", reset);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("keydown", onKey);
    const restore = window.requestAnimationFrame(() => {
      try {
        const index = Number(localStorage.getItem("pop-color"));
        if (colors[index]) {
          root.dataset.color = String(index);
          setColor(index);
        }
      } catch {
        /* Private browsing can disable persistent storage. */
      }
    });
    return () => {
      window.cancelAnimationFrame(restore);
      q.removeEventListener("change", reset);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".poster")!;
    root.dataset.stop = String(stopped);
    return mountFlight(root, stopped);
  }, [stopped]);
  function palette() {
    const root = document.querySelector<HTMLElement>(".poster")!;
    const n = (color + 1) % colors.length;
    const change = () => {
      root.dataset.color = String(n);
      setColor(n);
      try {
        localStorage.setItem("pop-color", String(n));
      } catch {
        /* The palette still works for this visit. */
      }
    };
    if (!document.startViewTransition || stopped) {
      change();
      return;
    }
    document.documentElement.classList.add("pop-wipe");
    void document
      .startViewTransition(change)
      .finished.finally(() => document.documentElement.classList.remove("pop-wipe"));
  }
  return (
    <>
      <nav id="pop-nav" data-open={menu} aria-label="主导航">
        {links.map(([text, href], i) => (
          <Link
            href={href}
            key={href}
            prefetch={false}
            aria-current={i === 0 ? "page" : undefined}
            onClick={() => setMenu(false)}
          >
            {text}
          </Link>
        ))}
      </nav>
      <div className="pop-tools">
        <button
          type="button"
          className="pop-style"
          aria-label={"切换配色，当前" + colors[color]}
          title="切换配色"
          onClick={palette}
        >
          <i />
          <i />
          <i />
        </button>
        <button
          type="button"
          className="pop-toggle"
          aria-label={stopped ? "播放页面动效" : "暂停页面动效"}
          title={stopped ? "播放页面动效" : "暂停页面动效"}
          onClick={() => setStopped(!stopped)}
        >
          {stopped ? (
            <svg viewBox="0 0 28 28">
              <path d="M8 4L24 14L8 24Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 28 28">
              <g stroke="currentColor" strokeWidth="5" strokeLinecap="round">
                <path d="M9 6V22M19 6V22" />
              </g>
            </svg>
          )}
        </button>
        <button
          type="button"
          className="pop-menu"
          aria-expanded={menu}
          aria-controls="pop-nav"
          aria-label={menu ? "收起导航" : "打开导航"}
          onClick={() => setMenu(!menu)}
        >
          <i />
          <i />
        </button>
      </div>
    </>
  );
}
const samples = [
  ["AI 学习", "make a first attempt", "asking AI for help", "先自己尝试，再向 AI 求助。"],
  ["时间管理", "list three priorities", "checking your phone", "先列出三件要紧事，再看手机。"],
  ["小组合作", "hear everyone’s ideas", "making a decision", "先听听每个人的想法，再做决定。"],
];
export function CopyLab() {
  const [selected, pick] = useState(0);
  const [, first, last, hint] = samples[selected];
  return (
    <section className="lab" aria-labelledby="lab-title">
      <div className="lab-inner">
        <div className="lab-left">
          <h2 id="lab-title">
            <Lettering text="换个题，" />
            <br />
            <Lettering text="再写一句" />
            <span>。</span>
          </h2>
          <p>试试把范文里的结尾句用在新话题里。</p>
          <div className="lab-choices">
            {samples.map(([topic], i) => (
              <button key={topic} aria-pressed={i === selected} type="button" onClick={() => pick(i)}>
                {topic}
              </button>
            ))}
          </div>
          <Link href="/result/mock?example=1#sample" prefetch={false}>
            读完整范文 ↗
          </Link>
        </div>
        <div className="stack">
          <div className="lab-sheet" aria-live="polite" key={selected}>
            <b>
              结尾句 <i /> 0{selected + 1} / 03
            </b>
            <p lang="en">
              One practical habit is to <mark key={first}>{first}</mark> before <mark key={last}>{last}</mark>
              .
            </p>
            <small>{hint}</small>
            <svg viewBox="-55 -55 110 110" aria-hidden="true">
              <Star color="#ff4b29" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
