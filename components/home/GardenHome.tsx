import Link from "next/link";
import { DjCat, Flower, Star } from "./DjCat";
import { PosterControls, CopyLab } from "./PosterControls";
import { ShowFilm, WritingFilm } from "./WritingFilm";
import { Interlude, InkRail, Lettering } from "./StoryArt";
import "./poster.css";
import "./story.css";

function Mark() {
  return (
    <a className="pop-brand" href="#top" aria-label="喵喵庙首页">
      <svg viewBox="0 0 62 52" aria-hidden="true">
        <path
          fill="currentColor"
          d="M4 25L6 3Q7 0 10 2L23 12Q31 10 39 12L52 2Q56 -1 56 4L58 25C70 60 -9 60 4 25Z"
        />
        <g fill="var(--bg)">
          <ellipse cx="22" cy="29" rx="6" ry="9" />
          <ellipse cx="40" cy="29" rx="6" ry="9" />
        </g>
        <g fill="currentColor">
          <ellipse cx="24" cy="29" rx="2.6" ry="5" />
          <ellipse cx="42" cy="29" rx="2.6" ry="5" />
        </g>
      </svg>
      <b>喵喵庙</b>
    </a>
  );
}

function Tape() {
  return (
    <div className="pop-tape" aria-hidden="true">
      <div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="tape-roll">
            <b>CET-4</b>
            <svg viewBox="-55 -55 110 110">
              <Flower color="#ffcbe5" />
            </svg>
            <b>MY IDEAS</b>
            <svg viewBox="-55 -55 110 110">
              <Star color="#e1fc45" />
            </svg>
            <b>CET-6</b>
            <svg viewBox="-55 -55 110 110">
              <Flower color="#ff7047" />
            </svg>
            <b>MY WORDS</b>
            <svg viewBox="-55 -55 110 110">
              <Star color="#ffdc26" />
            </svg>
          </div>
        ))}
      </div>
    </div>
  );
}

function AfterClass() {
  return (
    <section id="break" className="break-time" aria-labelledby="break-title">
      <svg className="night-cat" viewBox="0 0 310 100" aria-hidden="true">
        <path
          d="M0 100L14 11Q17 -2 31 5L103 49Q155 39 207 49L279 5Q293 -2 296 11L310 100Z"
          fill="var(--ink)"
        />
        <g fill="var(--lemon)">
          <ellipse cx="128" cy="77" rx="19" ry="12" />
          <ellipse cx="182" cy="77" rx="19" ry="12" />
        </g>
        <g className="night-pupils" fill="var(--ink)">
          <ellipse cx="128" cy="77" rx="6" ry="13" />
          <ellipse cx="182" cy="77" rx="6" ry="13" />
        </g>
      </svg>
      <div className="break-inner">
        <div className="break-heading">
          <h2 id="break-title">
            <Lettering text="课间休息" />
            <span>。</span>
          </h2>
          <Link prefetch={false} href="/generate">
            继续写作 <span>↗</span>
          </Link>
        </div>
        <div className="break-links">
          <Link href="/koi-pond" prefetch={false}>
            <h3>
              锦鲤池 <span>↗</span>
            </h3>
            <svg viewBox="0 0 360 264" aria-hidden="true">
              <g className="fin">
                <path d="M-65 195C-57 142 33 66 69 92Q35 163 99 184Q25 148 -6 226Z" fill="#ff4a29" />
                <path d="M68 119C125 75 230 55 321 112Q322 176 240 202Q153 217 58 138Z" fill="#fffef1" />
                <path
                  d="M103 99Q135 83 176 82Q205 103 167 169Q165 131 103 154L91 121ZM230 84Q295 92 321 112Q324 136 300 165Q240 160 230 84Z"
                  fill="#ff4a29"
                />
                <path d="M172 141Q175 180 116 205Q96 157 172 141Z" fill="#ff9237" />
                <circle cx="271" cy="123" r="22" fill="white" />
                <circle cx="279" cy="120" r="11" />
                <g stroke="#14141b" fill="none" strokeWidth="4">
                  <circle cx="330" cy="64" r="13" />
                  <circle cx="303" cy="25" r="7" />
                </g>
              </g>
            </svg>
          </Link>
          <Link href="/wish-wall" prefetch={false}>
            <h3>
              愿望墙 <span>↗</span>
            </h3>
            <svg viewBox="0 0 360 264" aria-hidden="true">
              <g className="heart">
                <path d="M183 250C-85 83 113 -36 183 85C245 -34 451 74 183 250Z" fill="#fa4e34" />
                <g fill="#fff">
                  <ellipse cx="148" cy="125" rx="25" ry="36" />
                  <ellipse cx="205" cy="125" rx="25" ry="36" />
                </g>
                <ellipse cx="140" cy="123" rx="11" ry="19" />
                <ellipse cx="197" cy="123" rx="11" ry="19" />
                <g transform="translate(50 65) scale(.62)">
                  <Star />
                </g>
                <g transform="translate(309 199) scale(.4)">
                  <Star />
                </g>
              </g>
            </svg>
          </Link>
          <Link href="/write-wish" prefetch={false}>
            <h3>
              写个心愿 <span>↗</span>
            </h3>
            <svg viewBox="0 0 360 264" aria-hidden="true">
              <path
                d="M0 119C37 299 249 253 181 200S111 291 350 17"
                strokeDasharray="13 8"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <g className="plane">
                <path d="M44 94L323 17L174 199L143 133Z" fill="#fff" />
                <path d="M143 133L158 198L234 158L323 17Z" fill="#16141e" />
                <path d="M158 198L175 141L323 17Z" fill="#ffc4d7" />
                <path d="M175 141L323 17L263 220Z" fill="#fff" />
              </g>
            </svg>
          </Link>
        </div>
        <footer>
          <Mark />
          <Link href="/repay" prefetch={false}>
            来还愿
          </Link>
          <a href="#top">回到顶部 ↑</a>
        </footer>
      </div>
    </section>
  );
}

export function GardenHome() {
  return (
    <div className="poster" id="top">
      <a href="#main-content" className="pop-skip">
        跳至正文
      </a>
      <header>
        <Mark />
        <PosterControls />
      </header>
      <main id="main-content">
        <section className="pop-cover" aria-labelledby="headline">
          <div className="pop-hero">
            <div className="pop-copy">
              <p className="pop-tag">
                <svg viewBox="-55 -55 110 110" width="26" aria-hidden="true">
                  <Flower />
                </svg>
                大学英语四六级写作
              </p>
              <h1 id="headline">
                <span>
                  把想法
                  <svg className="pop-flash" aria-hidden="true" viewBox="0 0 150 110">
                    <path
                      d="M24 75L52 12M53 85L113 33M74 104L141 90"
                      stroke="#ff512e"
                      strokeWidth="14"
                      fill="none"
                    />
                  </svg>
                </span>
                <span>
                  写成
                  <em>
                    英文
                    <svg aria-hidden="true" viewBox="0 0 276 27">
                      <path
                        d="M6 21Q93 -1 268 11Q133 12 68 23"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="7"
                        strokeLinecap="round"
                      />
                    </svg>
                  </em>
                </span>
              </h1>
              <p className="pop-summary">
                写下你的中文思路，生成一篇四六级英文范文。
                <br />
                拆出常用句式，换个题目也能写。
              </p>
              <div className="pop-actions">
                <Link href="/generate" prefetch={false} className="pop-start">
                  开始写作<span>↗</span>
                </Link>
                <ShowFilm />
              </div>
            </div>
            <div className="pop-art">
              <div className="flight-cat">
                <DjCat />
              </div>
            </div>
          </div>
          <div className="pop-foot">
            <a href="#how">
              <span>↓</span> 向下探索
            </a>
            <span aria-hidden="true">
              MIAOMIAO <b>✦</b> WRITING CLUB
            </span>
          </div>
        </section>
        <div className="cinema">
          <Tape />
          <Interlude index={0} />
          <WritingFilm />
        </div>
        <Interlude index={1} />
        <CopyLab />
        <Interlude index={2} />
        <AfterClass />
      </main>
      <InkRail />
    </div>
  );
}
