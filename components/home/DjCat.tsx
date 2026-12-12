"use client";
import { useEffect, useRef, useState } from "react";

// Each part pivots in the same 820 × 720 drawing space, including the pencil tip.
export function Star({ color = "currentColor" }: { color?: string }) {
  return <path fill={color} d="M0 -54 Q6 -8 45 0 Q6 7 0 54 Q-7 8 -45 0 Q-6 -7 0 -54Z" />;
}
export function Flower({ color = "currentColor" }: { color?: string }) {
  return (
    <g fill={color}>
      {Array.from({ length: 11 }, (_, i) => (
        <ellipse key={i} transform={"rotate(" + (i * 360) / 11 + ")"} cy="-26" rx="12" ry="25" />
      ))}
    </g>
  );
}
function Eye({ x }: { x: number }) {
  return (
    <g transform={"translate(" + x + " 282)"}>
      <g className="dj-blink">
        <ellipse rx="54" ry="74" fill="#fffef7" />
        <g className="dj-pupil">
          <ellipse cx="-9" cy="5" rx="24" ry="43" />
          <circle cx="-17" cy="-15" r="7" fill="white" />
        </g>
      </g>
      <path
        className="dj-happy"
        d="M-42 7Q-4 -45 37 7"
        fill="none"
        stroke="#fff"
        strokeWidth="14"
        strokeLinecap="round"
      />
    </g>
  );
}
function Phones() {
  return (
    <g>
      <path fill="none" stroke="#11101b" strokeWidth="46" d="M185 298C139 -14 579 -47 590 273" />
      <path fill="none" stroke="#3152ff" strokeWidth="35" d="M185 290C139 -21 579 -54 590 270" />
      <path d="M232 121Q297 40 417 59" stroke="#90beff" strokeWidth="7" strokeLinecap="round" fill="none" />
      <g transform="translate(187 300) rotate(-13)">
        <rect
          x="-48"
          y="-82"
          width="92"
          height="164"
          rx="43"
          fill="#2335cb"
          stroke="#10101c"
          strokeWidth="5"
        />
        <path
          d="M-30 -44Q-42 -10 -29 30"
          stroke="#607cff"
          strokeWidth="9"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}
function Pencil() {
  return (
    <g transform="translate(80 592) rotate(-20)">
      <path fill="#ffe5b5" d="M0 0L110 -50V50Z" />
      <path fill="#f6ab66" d="M0 0H111V50Z" />
      <path d="M-5 0L35 -17Q49 -2 36 17Z" />
      <path fill="#ffbb00" d="M110 -50H568V50H110Q82 38 110 19Q82 4 110 -15Q86 -33 110 -50Z" />
      <path fill="#ffea39" d="M110 -50H561V-15H110Q86 -33 110 -50Z" />
      <path fill="#ff8725" d="M110 19H555V50H110Q82 38 110 19Z" />
      <path fill="#ff795f" d="M540 -50H643C705 -50 705 50 643 50H540Z" />
      <path fill="#ff4733" d="M534 19H653Q675 18 688 6Q684 48 645 50H534Z" />
      <rect x="550" y="-50" width="61" height="100" fill="#e9e9f7" />
      <path fill="#a399bc" d="M550 19H611V50H550Z" />
      <path fill="none" stroke="#141320" strokeWidth="4" d="M561 -50V50M599 -50V50" />
      <path fill="none" stroke="#fff8e4" strokeWidth="9" strokeLinecap="round" d="M626 -30H647" />
      <text
        x="300"
        y="10"
        fontSize="20"
        fontFamily="Arial Black, sans-serif"
        fontWeight="900"
        letterSpacing="2"
      >
        MEOW ✦ 2B
      </text>
      <path
        fill="none"
        stroke="#121222"
        strokeWidth="5"
        strokeLinejoin="round"
        d="M-4 0L110 -50H643C705 -50 705 50 643 50H110Z"
      />
    </g>
  );
}
function Note() {
  return (
    <g transform="translate(619 111) rotate(22)">
      <path
        d="M-53 -79 Q14 -66 68 -80 L72 49 L42 80 Q0 86 -56 73Z"
        stroke="#121222"
        strokeWidth="5"
        fill="#fffdf2"
        strokeLinejoin="round"
      />
      <path d="M42 80L40 49L72 49Z" fill="#a3b5ff" stroke="#121222" strokeWidth="4" />
      <path stroke="#16141c" strokeWidth="4" d="M-28 11H46M-27 31H17M-28 51H4" />
      <g fill="none" stroke="#ff4021" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-19 -7L-3 -51L11 -6M-12 -22H12 M22 -37H46M34 -50V-24" />
        <path d="M35 -61C-41 -72 -67 13 8 -1S68 -74 6 -65" strokeWidth="3" />
      </g>
    </g>
  );
}
function Face() {
  return (
    <g transform="rotate(-8 351 286)">
      <path d="M203 233Q185 174 209 77Q222 42 252 69L331 142Q377 128 430 144L512 80Q543 61 551 99Q572 193 552 258Q594 365 524 422C441 494 250 471 199 394Q155 327 203 233Z" />
      <path
        d="M221 180L227 98Q230 89 239 99L290 149Q251 158 221 180M474 150L522 111Q534 101 534 119L531 193Z"
        fill="#ff87a8"
      />
      <path
        d="M262 206Q276 194 288 196M421 192Q441 191 453 202"
        stroke="#fff"
        fill="none"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <Eye x={294} />
      <Eye x={423} />
      <g className="dj-mouth">
        <path d="M327 362Q353 377 391 358Q381 413 358 411Q335 409 327 362" fill="#ff6b85" />
        <path d="M334 369L348 373L343 385ZM372 370L385 366L380 381Z" fill="#fff" />
        <path d="M339 338Q357 330 373 338Q365 354 357 355Q347 353 339 338" fill="#ffacbc" />
        <path
          d="M316 356Q336 380 357 352Q382 375 399 351"
          fill="none"
          stroke="#fffdf4"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>
      <path
        fill="none"
        stroke="#ff96b2"
        strokeWidth="7"
        strokeLinecap="round"
        d="M228 350L223 363M245 352L240 365M262 354L257 367M455 352L450 365M472 349L467 362M489 346L484 359"
      />
      <path
        fill="none"
        stroke="#121222"
        strokeWidth="6"
        strokeLinecap="round"
        d="M208 333L117 310M209 349L112 354M214 367L137 395M489 331L634 311M485 350L650 357M483 367L611 401"
      />
      <g transform="translate(562 295) rotate(12)">
        <rect
          x="-57"
          y="-92"
          width="119"
          height="184"
          rx="55"
          stroke="#121222"
          strokeWidth="6"
          fill="#1d28b7"
        />
        <rect
          x="-29"
          y="-86"
          width="105"
          height="170"
          rx="51"
          stroke="#121222"
          strokeWidth="5"
          fill="#3455ff"
        />
        <path fill="none" stroke="#87aaff" strokeWidth="8" strokeLinecap="round" d="M-11 -39Q-1 -79 34 -70" />
        <g transform="translate(24 4) scale(.69)" className="ear-mark">
          <Star color="#fff" />
        </g>
      </g>
    </g>
  );
}
export function DjCat() {
  const el = useRef<HTMLButtonElement>(null);
  const [jump, setJump] = useState(0);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    let id = 0;
    function point(e: PointerEvent) {
      if (node?.closest("[data-stop=true]")) return;
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => {
        const r = node!.getBoundingClientRect();
        if (r.bottom < 0 || r.width === 0) return;
        const dx = (e.clientX - r.left) / r.width - 0.43,
          dy = (e.clientY - r.top) / r.height - 0.42;
        const dist = Math.hypot(dx, dy) + 0.16;
        node!.style.setProperty("--eye-x", (dx / dist) * 19 + "px");
        node!.style.setProperty("--eye-y", (dy / dist) * 21 + "px");
      });
    }
    window.addEventListener("pointermove", point, { passive: true });
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("pointermove", point);
    };
  }, []);
  return (
    <button
      ref={el}
      type="button"
      className="dj-cat"
      aria-label="和猫猫击掌"
      onClick={(e) => {
        if (!e.currentTarget.closest("[data-stop=true]")) setJump((n) => n + 1);
      }}
    >
      <svg viewBox="0 0 820 720" aria-hidden="true" fill="#11111a" overflow="visible">
        <defs>
          <pattern
            id="dots-dj"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(28)"
          >
            <circle cx="2" cy="2" r="1.1" fill="#fff" />
          </pattern>
        </defs>
        <g className="dj-parallax">
          <g className="dj-paper">
            <Note />
          </g>
          <g className="dj-cross" transform="translate(85 213) rotate(15)">
            <Star color="#fffdf1" />
            <g transform="translate(40 -39) scale(.42)">
              <Star />
            </g>
          </g>
          <g className="dj-sun" transform="translate(693 553) rotate(14) scale(1.59)">
            <g className="dj-petals">
              <Flower color="#ccfa47" />
            </g>
            <ellipse rx="4" ry="8" cx="-9" cy="-6" />
            <ellipse rx="4" ry="8" cx="9" cy="-6" />
            <path d="M-17 5Q0 29 18 5" stroke="#15141f" strokeWidth="3.6" strokeLinecap="round" fill="none" />
          </g>
        </g>
        <g className="dj-streak" fill="none" stroke="var(--accent)" strokeLinecap="round">
          <path
            d="M-12 632Q88 729 287 660C421 615 302 580 241 629C165 704 545 743 590 626Q604 554 440 607Q282 651 80 592"
            strokeWidth="15"
          />
        </g>
        <g className="dj-character">
          <g
            key={jump}
            className={jump ? "dj-jump" : ""}
            onAnimationEnd={(e) => {
              if (e.animationName === "dj-jump") setJump(0);
            }}
          >
            <g className="dj-tail">
              <path
                fill="none"
                stroke="#11111a"
                strokeWidth="66"
                strokeLinecap="round"
                d="M515 492C669 553 664 362 765 336C889 305 804 201 752 263"
              />
              <path
                fill="none"
                stroke="url(#dots-dj)"
                strokeWidth="40"
                strokeLinecap="round"
                d="M686 414Q734 327 807 329"
                opacity=".26"
              />
            </g>
            <path d="M334 387 C389 338 492 311 591 380C713 465 622 580 538 549C530 615 434 622 394 544L290 502Z" />
            <path
              d="M520 528Q548 538 574 512M448 568Q445 581 449 591M469 569L471 593"
              fill="none"
              stroke="#fff9ed"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <Phones />
            <Face />
            <g className="dj-pen">
              <Pencil />
              <path d="M231 419C197 438 169 495 224 519C277 546 302 492 311 450L312 426ZM443 420C440 464 489 480 520 452Q558 425 526 376L494 363Z" />
              <path
                d="M200 480Q205 517 235 521M226 493L223 511M246 499L244 518M443 423Q450 466 494 463M474 435L477 455M496 433L500 451"
                fill="none"
                stroke="#fffdf5"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </g>
            {jump > 0 && (
              <g className="dj-confetti">
                {Array.from({ length: 16 }, (_, i) => (
                  <g key={i} transform={"translate(381 329) rotate(" + 22.5 * i + ")"}>
                    <path
                      d="M-9 -63H10L12 -21L-10 -15Z"
                      fill={["#fd4f26", "#fff", "#c5ff3d", "#3455ff"][i % 4]}
                      style={{ animationDelay: (i % 3) * 0.04 + "s" }}
                    />
                  </g>
                ))}
              </g>
            )}
          </g>
        </g>
        <g transform="translate(87 415) rotate(-15) scale(.75)">
          <g className="dj-spark">
            <Star color="#ff512b" />
          </g>
        </g>
        <path
          d="M69 539L28 502M96 519L80 481M47 567L11 564"
          fill="none"
          stroke="#11111a"
          strokeWidth="9"
          strokeLinecap="round"
          className="dj-dash"
        />
      </svg>
    </button>
  );
}
