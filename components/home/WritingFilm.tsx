"use client";
import { Lettering } from "./StoryArt";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { practiceExample as sample } from "@/lib/practice-example";

const chapters = [
  ["选好写作要求", "选场次、难度、表达和题型。这里用四级观点题演示。"],
  ["说说你的想法", "贴上题目，写一句立场和一个例子。常用的英文表达也可以带上。"],
  ["交给猫猫分析", "确认内容后点击提交。先读完整范文，再看看自己的观点落在哪一句。"],
  ["带走一个句式", "把句子换个话题再写一遍。考前可以直接复制背诵版。"],
];
const span = 6000;
const duration = span * chapters.length;
const options = [
  ["场次", "四级 CET-4"],
  ["难度", "简单"],
  ["表达", "自然"],
  ["题型", "观点类"],
];

export function ShowFilm() {
  return (
    <a
      className="show-film"
      href="#how"
      onClick={(e) => {
        if (
          e.altKey ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          !document.startViewTransition ||
          e.currentTarget.closest(".poster")?.getAttribute("data-stop") === "true" ||
          matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          return;
        const film = document.getElementById("how");
        if (!film) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        const root = document.documentElement;
        root.style.setProperty("--shutter", r.x + r.width / 2 + "px " + (r.y + r.height / 2) + "px");
        root.classList.add("open-film");
        const transition = document.startViewTransition(() => {
          film.scrollIntoView({ block: "start", behavior: "instant" });
          film.focus({ preventScroll: true });
          window.history.pushState(null, "", "#how");
        });
        void transition.finished.finally(() => root.classList.remove("open-film"));
      }}
    >
      <svg viewBox="0 0 32 32" width="26" aria-hidden="true">
        <circle cx="16" cy="16" r="14" fill="currentColor" />
        <path fill="var(--bg)" d="M13 10L22 16L13 22Z" />
      </svg>
      看 24 秒演示
    </a>
  );
}

export function WritingFilm() {
  const screen = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0);
  const [play, setPlay] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [frozen, freeze] = useState(false);
  const running = play ?? (!reduced && !frozen);
  const scene = Math.min(3, Math.floor(pos / span)),
    t = pos - scene * span;
  const complete = (reduced || frozen) && play === null;
  useEffect(() => {
    const el = screen.current;
    if (!el) return;
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(q.matches);
    sync();
    q.addEventListener("change", sync);
    const ob = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.24 });
    ob.observe(el);
    const root = el.closest<HTMLElement>(".poster")!;
    const motion = new MutationObserver(() => {
      freeze(root.dataset.stop === "true");
      setPlay(null);
    });
    motion.observe(root, { attributes: true, attributeFilter: ["data-stop"] });
    freeze(root.dataset.stop === "true");
    return () => {
      ob.disconnect();
      motion.disconnect();
      q.removeEventListener("change", sync);
    };
  }, []);
  useEffect(() => {
    if (!running || !visible) return;
    let then = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(),
        delta = Math.min(100, now - then);
      then = now;
      if (!document.hidden) setPos((n) => (n + delta) % duration);
    }, 50);
    return () => clearInterval(timer);
  }, [running, visible]);
  const typing = (line: string, start: number, length: number) =>
    complete ? line : line.slice(0, Math.max(0, Math.ceil(((t - start) / length) * line.length)));
  return (
    <section className="writing-film" tabIndex={-1} id="how" aria-labelledby="film-heading">
      <div className="film-guide">
        <p className="film-kicker">
          写作演示 <b>24 秒</b>
        </p>
        <h2 id="film-heading">
          <Lettering text="跟着写一篇" />
          <span>。</span>
        </h2>
        <div className="chapter-list">
          {chapters.map(([title, text], i) => (
            <button
              aria-pressed={scene === i}
              onClick={() => {
                setPlay(false);
                setPos(i * span + 4900);
              }}
              key={title}
            >
              <span>0{i + 1}</span>
              <strong>{title}</strong>
              <small>{text}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="film-player" ref={screen} data-play={running && visible}>
        <svg viewBox="0 0 160 100" className="peek-cat" aria-hidden="true">
          <path d="M16 85Q8 18 21 5L57 29Q78 23 99 29L133 4Q149 24 142 86Z" fill="#11111a" />
          <g fill="#fff">
            <ellipse cx="58" cy="53" rx="13" ry="19" />
            <ellipse cx="96" cy="53" rx="13" ry="19" />
          </g>
          <g className="peek-look">
            <ellipse cx="58" cy="59" rx="6" ry="11" />
            <ellipse cx="96" cy="59" rx="6" ry="11" />
          </g>
          <g stroke="#fff" strokeWidth="3">
            <rect x="6" y="72" width="32" height="25" rx="13" />
            <rect x="114" y="72" width="32" height="25" rx="13" />
          </g>
        </svg>
        <div className="film-stage" aria-label="作文操作演示">
          <div className="film-bar">
            <i />
            <i />
            <i />
            <small>MEOW WRITER</small>
          </div>
          <div className="film-sheet" key={scene}>
            <div className="film-top">
              <span>
                {["定制写作模板", "题目要求与中文思路", "示例作文 · 节选", "三段模板 · 结尾"][scene]}
              </span>
              <small>0{scene + 1} / 04</small>
            </div>
            {scene === 0 && (
              <div className="sim-picks">
                {options.map(([label, text], i) => (
                  <div key={text} className={t > 640 + i * 1080 || complete ? "picked" : ""}>
                    <small>{label}</small>
                    <span>{text}</span>
                    <b>✓</b>
                  </div>
                ))}
                <em>下一步　→</em>
              </div>
            )}
            {scene === 1 && (
              <div className="sim-form">
                <div>
                  <i>{sample.topic}</i>
                  <p>
                    {typing(sample.idea, 350, 2820)}
                    <b />
                  </p>
                </div>
                <span>常用英文表达</span>
                <i>{typing(sample.phrase, 3200, 950)}</i>
                <em>交给猫猫分析</em>
              </div>
            )}
            {scene === 2 && (
              <div className="sim-essay">
                <p>
                  AI can help students get unstuck, especially when they need to plan an essay or make sense
                  of a difficult concept.
                </p>
                <p>Suppose a student asks an AI tool for an essay outline. …</p>
                <p>
                  <mark>
                    {typing(
                      "One practical habit is to make a first attempt before asking AI for help.",
                      530,
                      3110,
                    )}
                  </mark>
                </p>
              </div>
            )}
            {scene === 3 && (
              <div className="sim-reuse">
                <small>从原句里提炼</small>
                <p>
                  One practical habit is to <mark>[take a first step]</mark> before{" "}
                  <mark>[asking for help]</mark>.
                </p>
                <small>换成时间管理</small>
                <p>
                  One practical habit is to{" "}
                  <b>{typing("list three priorities before checking your phone.", 550, 2980)}</b>
                </p>
                <em>复制背诵版</em>
              </div>
            )}
            {scene !== 2 && (
              <svg
                viewBox="0 0 40 46"
                width="34"
                style={{ animationDelay: -t / 1000 + "s" }}
                className={"film-pointer cursor-" + scene}
                aria-hidden="true"
              >
                <path
                  d="M5 3L34 26L21 26L28 40L20 43L13 29L4 37Z"
                  stroke="white"
                  strokeLinejoin="round"
                  strokeWidth="3"
                  fill="#191722"
                />
              </svg>
            )}
          </div>
        </div>
        <div className="film-controls">
          <button aria-label={running ? "暂停演示" : "播放演示"} onClick={() => setPlay(!running)}>
            {running ? "Ⅱ" : "▶"}
          </button>
          <span>0:{String(Math.floor(pos / 1000)).padStart(2, "0")}</span>
          <input
            type="range"
            min="0"
            max={duration - 1}
            step="1"
            value={pos}
            aria-label="演示进度"
            aria-valuetext={chapters[scene][0]}
            onChange={(e) => {
              setPos(Number(e.target.value));
              setPlay(false);
            }}
            style={{
              backgroundImage: "linear-gradient(90deg,#dcfd49 " + (pos / duration) * 100 + "%,#ffffff44 0)",
            }}
          />
          <span>0:24</span>
          <button
            aria-label="重播演示"
            onClick={() => {
              setPos(0);
              setPlay(true);
            }}
          >
            ↻
          </button>
        </div>
        <div className="film-actions">
          <Link href="/generate?practice=ai" prefetch={false}>
            用这道题试写 <span>↗</span>
          </Link>
          <Link href="/result/mock?example=1#sample" prefetch={false}>
            读完整范文 →
          </Link>
        </div>
      </div>
    </section>
  );
}
