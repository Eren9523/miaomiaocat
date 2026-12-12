import { Flower, Star } from "./DjCat";

// Hand-drawn block alphabet. Each glyph has its own pivot for scroll-driven typesetting.
const letters: Record<string, string> = {
  I: "M11 2H89V33H68V87H89V118H11V87H32V33H11Z",
  D: "M3 2H42Q98 2 98 60T42 118H3ZM40 34V86C69 86 69 34 40 34Z",
  E: "M5 2H95V33H42V45H89V74H42V87H96V118H5Z",
  A: "M-3 118L27 2H73L103 118H66L62 98H37L33 118ZM49 36L41 71H57Z",
  S: "M89 43Q66 33 53 32Q38 30 39 37C39 48 99 40 98 83C97 128 33 127 2 108L11 77Q29 87 47 88Q64 90 61 82C58 72 1 79 2 36Q5 -16 98 10Z",
  "!": "M26 2H75L65 74H36ZM28 99A22 21 0 1 0 72 99A22 21 0 1 0 28 99Z",
  R: "M4 118V2H53C104 2 110 61 80 75L102 118H60L45 83H40V118ZM40 31V56C67 56 66 31 40 31Z",
  M: "M0 118V2H36L50 44L64 2H100V118H68V63L55 103H45L32 63V118Z",
  X: "M-2 2H38L51 32L64 2H103L73 57L105 118H64L50 87L36 118H-4L28 57Z",
  O: "M0 60C0 -20 100 -20 100 60S0 140 0 60ZM38 60C38 96 62 96 62 60S38 24 38 60Z",
  W: "M-3 2H27L32 62L44 2H57L68 62L73 2H103L88 118H59L50 76L41 118H12Z",
};
const words = ["IDEAS!", "REMIX!", "MEOW!"];
function Burst() {
  return (
    <svg className="story-burst" viewBox="-220 -220 440 440">
      <polygon
        points={Array.from({ length: 34 }, (_, i) => {
          const angle = (i * Math.PI) / 17,
            r = i % 2 ? 137 : 212;
          return [Math.round(Math.cos(angle) * r), Math.round(Math.sin(angle) * r)].join(",");
        }).join(" ")}
      />
    </svg>
  );
}
function Sticker({ index }: { index: number }) {
  return (
    <svg className="story-seal" viewBox="-65 -65 130 130" fill="var(--ink)">
      {index === 0 ? (
        <>
          <Flower color="var(--lemon)" />
          <ellipse cx="-10" cy="-7" rx="5" ry="10" />
          <ellipse cx="10" cy="-7" rx="5" ry="10" />
          <path d="M-20 4Q1 38 21 4" stroke="currentColor" strokeWidth="4" fill="none" />
        </>
      ) : index === 1 ? (
        <g transform="rotate(16)">
          <circle r="57" fill="var(--coral)" />
          <g fill="none" stroke="#fff" strokeWidth="8" strokeLinejoin="round">
            <path d="M-35 -1A35 35 0 0 1 30 -17M35 1A35 35 0 0 1 -30 17" />
            <path d="M6 -11L32 -15L33 -41M-6 11L-32 15L-33 41" />
          </g>
        </g>
      ) : (
        <>
          <path d="M-48 -26L60 -47L-11 50L-9 10Z" fill="#fff" />
          <path d="M-9 10L-11 50L22 29L60 -47Z" fill="var(--accent)" />
          <path d="M-11 50L4 13L60 -47Z" fill="var(--bg)" />
          <path d="M4 13L60 -47L38 46Z" fill="white" />
        </>
      )}
    </svg>
  );
}

export function Interlude({ index }: { index: number }) {
  const word = words[index];
  return (
    <div className={"story-cut cut-" + index} aria-hidden="true">
      <div className="story-set">
        {index === 1 ? (
          <div className="story-fan">
            <i />
            <i />
            <i />
          </div>
        ) : (
          <Burst />
        )}
        <div className="story-word">
          {[...word].map((letter, i) => (
            <svg key={i} viewBox="0 0 100 120" fillRule="evenodd">
              <path
                fill="var(--shade)"
                stroke="var(--shade)"
                strokeWidth="4"
                strokeLinejoin="round"
                d={letters[letter]}
                transform="translate(1 7)"
              />
              <path d={letters[letter]} fill={index === 1 && i === 2 ? "var(--coral)" : "currentColor"} />
            </svg>
          ))}
        </div>
        <Sticker index={index} />
        {[-1, 1].map((side) => (
          <svg key={side} viewBox="-55 -55 110 110" className={"cut-spark spark-" + (side < 0 ? "l" : "r")}>
            <Star />
          </svg>
        ))}
      </div>
    </div>
  );
}

export function InkRail() {
  return (
    <svg className="ink-rail" aria-hidden="true" fill="none" strokeLinecap="round">
      <path id="flight-ink" />
      <use href="#flight-ink" stroke="var(--ink)" strokeWidth="1.22em" />
      <use href="#flight-ink" stroke="var(--line)" strokeWidth="0.98em" />
      <use href="#flight-ink" stroke="#fff" strokeWidth=".17em" strokeDasharray="1.1em 1.5em" />
      {["white", "var(--coral)", "var(--lemon)", "white"].map((c, i) => (
        <g key={i} className="ink-twinkle">
          <Star color={c} />
        </g>
      ))}
      <g className="flight-flash">
        <Star color="var(--lemon)" />
        <g transform="scale(.5)">
          <Star color="white" />
        </g>
      </g>
    </svg>
  );
}

export function Lettering({ text }: { text: string }) {
  return (
    <>
      {[...text].map((char, i) => (
        <i className="type-pop" key={i}>
          {char}
        </i>
      ))}
    </>
  );
}
