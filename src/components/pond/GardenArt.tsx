// Tiny painted emblems for the pond. Each has its own silhouette at touch size.
export function GardenArt({
  name,
}: {
  name:
    | "a"
    | "b"
    | "classic"
    | "day"
    | "dusk"
    | "night"
    | "top"
    | "low"
    | "feed"
    | "repay"
    | "wish"
    | "bless";
}) {
  const scene = name === "a" || name === "b" || name === "classic";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={"pond-art art-" + name}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      {scene && (
        <>
          <circle
            cx="32"
            cy="32"
            r="30"
            fill={name === "b" ? "#ffd7b0" : name === "a" ? "#a6dfda" : "#85cfc3"}
          />
          {name !== "classic" && (
            <>
              <circle cx="41" cy="20" r="10" fill="#fff6c7" />
              <path d="M4 31Q16 12 24 28T43 27T60 33L55 44H8Z" fill={name === "a" ? "#5fa995" : "#db9082"} />
              <path d="M4 36Q13 27 25 35T60 34Q56 61 32 61Q10 61 4 36" fill="#44877b" />
              <path d="M11 45Q27 41 56 45Q33 61 11 45" fill="#8fdacf" />
              <path d="M15 47h13m6 4h12" stroke="#fff0bc" strokeWidth="2" />
            </>
          )}
          {name === "a" && (
            <>
              <path
                d="M14 39Q33 26 53 39M14 33Q33 20 53 33M16 30v10m11-15v9m12-9v9m11-4v10"
                strokeWidth="3.1"
                stroke="#b44127"
              />
              <path d="M8 39L17 10M13 25l14-7" strokeWidth="2.8" stroke="#37633d" />
              <path
                d="M15 18Q20 6 33 9Q27 17 15 18M13 28Q5 25 6 16Q15 20 13 28M19 22Q31 16 35 23Z"
                fill="#468148"
              />
            </>
          )}
          {name === "b" && (
            <>
              <path
                d="M9 42V26H55V42H41A10 10 0 1 0 23 42Z"
                fill="#fff4d8"
                stroke="#7d6251"
                strokeWidth="1.6"
              />
              <path d="M7 18Q31 25 57 18L54 25H10Z" fill="#475762" stroke="#3d4a4b" strokeWidth="2" />
              <path d="M44 41l7-10-3-14" stroke="#754238" strokeWidth="2.5" />
              <path
                d="M46 15C38 13 34 20 41 23C39 30 49 32 50 26C57 29 61 20 55 17Q55 9 46 15"
                fill="#ec8493"
              />
              <circle cx="48" cy="20" r="3" fill="#fff2b0" />
            </>
          )}
          {name === "classic" && (
            <>
              <path d="M6 28Q15 35 28 30T56 32M14 48Q24 43 31 45T49 45" stroke="#d2f7d9" strokeWidth="2" />
              <g transform="rotate(-32 32 32)" strokeWidth="1.7" stroke="#904535">
                <path d="M39 31Q50 17 56 20L53 31L56 42Q45 41 39 34Q17 51 9 32Q15 12 39 31" fill="#fff6d9" />
                <path
                  d="M14 26Q21 20 28 26T34 37Q23 34 24 40L18 39Q22 31 14 26Z"
                  fill="#e35c35"
                  stroke="none"
                />
                <circle cx="15" cy="32" r="1.8" fill="#263d38" stroke="none" />
              </g>
            </>
          )}
        </>
      )}
      {(name === "day" || name === "dusk") && (
        <>
          <g stroke="#c57532" strokeWidth="4">
            <path d="M32 4v6M12 12l5 5M4 32h6m44 0h6m-8-20-5 5" />
            {name === "day" && <path d="M32 54v6M12 52l5-5m35 5-5-5" />}
            <circle cx="32" cy="32" r="15" fill={name === "day" ? "#ffca53" : "#ff8752"} strokeWidth="2.5" />
          </g>
          {name === "dusk" && (
            <>
              <path d="M3 36Q18 32 33 36T61 35L57 46H7Z" fill="#ffe0ab" />
              <path d="M6 39h52M14 47h29m-21 8h26" stroke="#a05344" strokeWidth="4.2" />
            </>
          )}
        </>
      )}
      {name === "night" && (
        <>
          <path
            d="M37 7C8 3 1 48 29 55Q48 60 57 38C34 50 20 20 37 7"
            fill="#ffd164"
            stroke="#785441"
            strokeWidth="3"
          />
          <path d="M47 9l2 9 8 3-8 2-2 8-3-8-8-2 8-3Z" fill="#e79037" />
        </>
      )}
      {(name === "top" || name === "low") && (
        <g stroke="currentColor" strokeWidth="4.5">
          <ellipse cx="32" cy="39" rx="26" ry={name === "top" ? 14 : 8} />
          <path d="M9 34l7-10 10 12 16-23 13 22" fill="#8fc6a4" />
          {name === "top" ? <path d="M26 5v16m-7-7 7 7 7-7" /> : <path d="M27 21V5m-7 8 7-8 7 8" />}
        </g>
      )}
      {name === "feed" && (
        <g stroke="#7d4526" strokeWidth="2.7" transform="rotate(-12 32 32)">
          <path d="M24 20L17 7L33 10L46 6L40 20Q71 56 34 58Q-4 58 24 20Z" fill="#f6c574" />
          <path d="M22 18Q32 21 43 17L44 23Q33 26 21 23Z" fill="#c45134" />
          <path d="M12 42Q17 56 34 52T52 39Q54 57 32 57T12 42" fill="#dda054" stroke="none" />
          <path d="M19 38Q28 25 38 37L44 32V43L38 40Q28 49 19 38" fill="#fff1bf" />
          <circle cx="25" cy="37" r="1" />
        </g>
      )}
      {name === "wish" && (
        <g transform="rotate(-11 32 32)" stroke="#815134" strokeWidth="2.4">
          <path d="M12 13H50V55H12Q5 46 12 41Z" fill="#f8e2aa" />
          <path d="M11 13Q7 7 14 6H52V14H11M12 47H42L47 55H11Z" fill="#e1a95c" />
          <path d="M18 23h14m-14 7h8" stroke="#ac8151" />
          <path d="M29 42Q36 17 58 9Q56 27 41 33L47 28Q41 38 29 42Z" fill="#699b80" />
          <path d="M26 46L47 23" />
        </g>
      )}
      {name === "bless" && (
        <g stroke="#8c4934" strokeWidth="2.6" transform="rotate(9 32 32)">
          <rect x="6" y="17" width="52" height="36" rx="6" fill="#f8ce85" />
          <path d="M8 50L30 31L56 50M7 21L32 40L57 21" fill="#ffefbf" />
          <path d="M32 25C23 12 9 26 32 41C55 26 41 12 32 25" fill="#f57c5f" />
        </g>
      )}
      {name === "repay" && (
        <g stroke="#854d34" strokeWidth="2.6">
          <path d="M32 6L42 16L32 26L22 16Z" fill="#ffe3a3" />
          <path d="M31 47L24 60L18 55L22 43M34 48L40 60L47 56L43 45" fill="#cc4b36" />
          <path d="M31 16C12 11 3 35 15 44Q31 53 48 44C63 30 49 13 31 16Z" fill="#ffca60" />
          <path d="M11 32H53M32 19V45M26 23Q12 32 26 42M39 22Q50 32 39 41" stroke="#ca652f" />
          <path d="M19 15H45V21H19Z" fill="#cf573e" />
        </g>
      )}
    </svg>
  );
}
