import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

export type KoiPondTransparentWaterFxProps = {
  intensity: number;
  showDebugPondMask: boolean;
};

const WIDTH = 1448;
const HEIGHT = 1024;
const WATER = {
  cx: WIDTH * 0.5,
  cy: HEIGHT * 0.5,
  rx: WIDTH * 0.4,
  ry: HEIGHT * 0.37,
};
const INLET = { x: WIDTH * 0.22, y: HEIGHT * 0.2 };
const OUTLET = { x: WIDTH * 0.74, y: HEIGHT * 0.85 };
const TWO_PI = Math.PI * 2;

type Point = {
  x: number;
  y: number;
};

type CausticPath = {
  d: string;
  width: number;
  alpha: number;
  phase: number;
  drift: Point;
};

type Ring = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  max: number;
  phase: number;
  tilt: number;
};

type Foam = {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  side: number;
};

const CAUSTICS = Array.from({ length: 32 }, (_, index): CausticPath => {
  const row = index % 8;
  const col = Math.floor(index / 8);
  const x = 185 + row * 142 + Math.sin(index * 2.17) * 54;
  const y = 250 + col * 132 + Math.cos(index * 1.63) * 46;
  const wobble = 20 + (index % 5) * 9;
  const length = 94 + (index % 4) * 30;
  const d = [
    `M ${x.toFixed(1)} ${y.toFixed(1)}`,
    `C ${(x + length * 0.34).toFixed(1)} ${(y - wobble).toFixed(1)}`,
    `${(x + length * 0.62).toFixed(1)} ${(y + wobble * 0.8).toFixed(1)}`,
    `${(x + length).toFixed(1)} ${(y + Math.sin(index) * 18).toFixed(1)}`,
  ].join(" ");

  return {
    d,
    width: 1.2 + (index % 6) * 0.22,
    alpha: 0.14 + (index % 5) * 0.025,
    phase: index / 32,
    drift: {
      x: Math.cos(index * 0.77) * 18,
      y: Math.sin(index * 1.13) * 14,
    },
  };
});

const CURRENT_BANDS = Array.from({ length: 18 }, (_, index) => {
  const y = 238 + index * 35 + Math.sin(index * 1.9) * 16;
  const x = 212 + Math.cos(index * 0.83) * 44;
  const length = 790 + (index % 5) * 72;
  const bend = 20 + (index % 4) * 7;
  const d = [
    `M ${x.toFixed(1)} ${y.toFixed(1)}`,
    `C ${(x + length * 0.24).toFixed(1)} ${(y + bend).toFixed(1)}`,
    `${(x + length * 0.54).toFixed(1)} ${(y - bend * 0.85).toFixed(1)}`,
    `${(x + length).toFixed(1)} ${(y + Math.sin(index * 2.2) * 18).toFixed(1)}`,
  ].join(" ");

  return {
    d,
    alpha: 0.08 + (index % 5) * 0.014,
    dash: 42 + (index % 4) * 12,
    gap: 118 + (index % 6) * 16,
    phase: index / 18,
    width: 1.1 + (index % 4) * 0.35,
  };
});

const RIPPLE_RINGS: Ring[] = [
  { x: 350, y: 205, rx: 1, ry: 0.58, max: 86, phase: 0.05, tilt: -0.45 },
  { x: 392, y: 330, rx: 1, ry: 0.54, max: 118, phase: 0.34, tilt: -0.26 },
  { x: 980, y: 510, rx: 1, ry: 0.62, max: 92, phase: 0.18, tilt: 0.12 },
  { x: 1045, y: 808, rx: 1, ry: 0.48, max: 132, phase: 0.58, tilt: 0.18 },
  { x: 660, y: 590, rx: 1, ry: 0.55, max: 104, phase: 0.74, tilt: -0.1 },
];

const INLET_FOAM = Array.from({ length: 18 }, (_, index): Foam => ({
  x: INLET.x + 22 + Math.sin(index * 1.4) * 24,
  y: INLET.y + 12 + Math.cos(index * 0.83) * 18,
  size: 1.2 + (index % 4) * 0.55,
  phase: index / 18,
  speed: 0.72 + (index % 5) * 0.11,
  side: Math.sin(index * 2.3),
}));

const OUTLET_FOAM = Array.from({ length: 22 }, (_, index): Foam => ({
  x: OUTLET.x + Math.sin(index * 1.9) * 34,
  y: OUTLET.y + 34 + Math.cos(index * 0.72) * 22,
  size: 1.4 + (index % 5) * 0.5,
  phase: index / 22,
  speed: 0.58 + (index % 6) * 0.08,
  side: Math.cos(index * 1.7),
}));

function wrap01(value: number) {
  return value - Math.floor(value);
}

function wave(value: number) {
  return Math.sin(value * TWO_PI);
}

function fadeLoop(progress: number) {
  return Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
}

function flowPoint(start: Point, end: Point, progress: number, side: number, width: number): Point {
  const t = progress * progress * (3 - 2 * progress);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / length;
  const ny = dx / length;

  return {
    x: start.x + dx * t + nx * side * width,
    y: start.y + dy * t + ny * side * width,
  };
}

function WaterCaustics({ progress, intensity }: { progress: number; intensity: number }) {
  const slow = wave(progress) * 9;
  const fast = wave(progress * 2 + 0.2) * 5;

  return (
    <g clipPath="url(#water-ellipse)" style={{ mixBlendMode: "screen" }}>
      <g opacity={0.82 * intensity} transform={`translate(${slow.toFixed(2)} ${fast.toFixed(2)})`}>
        {CAUSTICS.map((path, index) => {
          const local = progress + path.phase;
          const dx = wave(local) * path.drift.x;
          const dy = Math.cos(local * TWO_PI) * path.drift.y;

          return (
            <path
              key={`caustic-${index}`}
              d={path.d}
              fill="none"
              opacity={path.alpha * (0.72 + wave(local + 0.12) * 0.16)}
              stroke="#ffffff"
              strokeLinecap="round"
              strokeWidth={path.width}
              transform={`translate(${dx.toFixed(2)} ${dy.toFixed(2)})`}
            />
          );
        })}
      </g>
      <g opacity={0.4 * intensity} transform={`translate(${(-slow * 0.45).toFixed(2)} ${(fast * 0.7).toFixed(2)})`}>
        {CAUSTICS.slice(6, 26).map((path, index) => (
          <path
            key={`fine-caustic-${index}`}
            d={path.d}
            fill="none"
            opacity={path.alpha * 0.66}
            stroke="#dffbf7"
            strokeLinecap="round"
            strokeWidth={Math.max(0.8, path.width * 0.62)}
            transform={`scale(1.025 0.982) rotate(${(wave(progress + path.phase) * 1.5).toFixed(2)} ${WATER.cx} ${WATER.cy})`}
          />
        ))}
      </g>
    </g>
  );
}

function RippleLayer({ progress, intensity }: { progress: number; intensity: number }) {
  return (
    <g clipPath="url(#water-ellipse)">
      {RIPPLE_RINGS.map((ring, index) => {
        const age = wrap01(progress * 1.45 + ring.phase);
        const radius = 16 + age * ring.max;
        const alpha = fadeLoop(age) * (1 - age * 0.42) * 0.33 * intensity;

        return (
          <g key={`ripple-${index}`} transform={`rotate(${ring.tilt * 57.2958} ${ring.x} ${ring.y})`}>
            <ellipse
              cx={ring.x}
              cy={ring.y}
              fill="none"
              opacity={alpha}
              rx={radius * ring.rx}
              ry={radius * ring.ry}
              stroke="#ffffff"
              strokeWidth={1.6}
            />
            <ellipse
              cx={ring.x}
              cy={ring.y}
              fill="none"
              opacity={alpha * 0.58}
              rx={radius * ring.rx * 0.72}
              ry={radius * ring.ry * 0.72}
              stroke="#caeee9"
              strokeWidth={1.15}
            />
          </g>
        );
      })}
    </g>
  );
}

function WaterCurrentBands({ progress, intensity }: { progress: number; intensity: number }) {
  return (
    <g clipPath="url(#water-ellipse)" opacity={intensity}>
      <ellipse
        cx={WATER.cx}
        cy={WATER.cy}
        fill="#c8fff7"
        opacity={0.035 + wave(progress + 0.25) * 0.006}
        rx={WATER.rx * 0.92}
        ry={WATER.ry * 0.82}
      />
      {CURRENT_BANDS.map((band, index) => {
        const drift = wave(progress + band.phase) * 13;
        const dashOffset = -(progress * (180 + index * 7) + band.phase * 80);

        return (
          <path
            key={`current-band-${index}`}
            d={band.d}
            fill="none"
            opacity={band.alpha}
            stroke={index % 3 === 0 ? "#dffffb" : "#ffffff"}
            strokeDasharray={`${band.dash} ${band.gap}`}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            strokeWidth={band.width}
            transform={`translate(${drift.toFixed(2)} ${(Math.cos((progress + band.phase) * TWO_PI) * 7).toFixed(2)})`}
          />
        );
      })}
    </g>
  );
}

function FlowStreaks({
  progress,
  start,
  end,
  count,
  width,
  color,
  direction,
}: {
  progress: number;
  start: Point;
  end: Point;
  count: number;
  width: number;
  color: string;
  direction: "inlet" | "outlet";
}) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const angle = Math.atan2(dy, dx) * 57.2958;

  return (
    <g mask={`url(#${direction}-soft-mask)`}>
      {Array.from({ length: count }, (_, index) => {
        const age = wrap01(progress * (direction === "inlet" ? 1.55 : 1.16) + index / count);
        const side = Math.sin(index * 2.14) * 0.58 + Math.sin(progress * TWO_PI + index) * 0.08;
        const point = flowPoint(start, end, age, side, width);
        const length = direction === "inlet" ? 46 + (index % 4) * 18 : 58 + (index % 5) * 20;
        const alpha = fadeLoop(age) * (direction === "inlet" ? 0.4 : 0.32);

        return (
          <line
            key={`${direction}-streak-${index}`}
            opacity={alpha}
            stroke={color}
            strokeLinecap="round"
            strokeWidth={direction === "inlet" ? 1.8 : 2.1}
            transform={`rotate(${angle.toFixed(2)} ${point.x.toFixed(2)} ${point.y.toFixed(2)})`}
            x1={point.x - length * 0.5}
            x2={point.x + length * 0.5}
            y1={point.y}
            y2={point.y}
          />
        );
      })}
    </g>
  );
}

function FoamLayer({
  progress,
  particles,
  start,
  end,
  width,
}: {
  progress: number;
  particles: Foam[];
  start: Point;
  end: Point;
  width: number;
}) {
  return (
    <g>
      {particles.map((foam, index) => {
        const age = wrap01(progress * foam.speed + foam.phase);
        const point = flowPoint(start, end, age, foam.side * 0.42, width);
        const alpha = fadeLoop(age) * 0.52;
        const scale = 0.8 + age * 0.85;

        return (
          <circle
            key={`foam-${index}`}
            cx={point.x + Math.sin(progress * TWO_PI + index) * 2.5}
            cy={point.y + Math.cos(progress * TWO_PI * 0.8 + index) * 2}
            fill="#ffffff"
            opacity={alpha}
            r={foam.size * scale}
          />
        );
      })}
    </g>
  );
}

function InletOutletFx({ progress, intensity }: { progress: number; intensity: number }) {
  const inletEnd = { x: 448, y: 320 };
  const outletStart = { x: 1012, y: 802 };
  const outletEnd = { x: 1102, y: 980 };
  const inletPulse = 0.78 + wave(progress * 1.6) * 0.08;
  const outletPulse = 0.7 + Math.cos(progress * TWO_PI * 1.2) * 0.08;
  const inletDash = -(progress * 190);
  const outletDash = -(progress * 235);

  return (
    <g style={{ mixBlendMode: "screen" }} opacity={intensity}>
      <path
        d={`M ${INLET.x - 62} ${INLET.y - 52} C ${INLET.x - 20} ${INLET.y - 12}, ${INLET.x + 42} ${INLET.y + 54}, ${inletEnd.x} ${inletEnd.y}`}
        fill="none"
        filter="url(#soft-flow-blur)"
        mask="url(#inlet-soft-mask)"
        opacity={0.26 * inletPulse}
        stroke="url(#inlet-flow-gradient)"
        strokeLinecap="round"
        strokeWidth={96}
      />
      <path
        d={`M ${INLET.x - 50} ${INLET.y - 42} C ${INLET.x - 10} ${INLET.y - 4}, ${INLET.x + 46} ${INLET.y + 58}, ${inletEnd.x + 4} ${inletEnd.y + 4}`}
        fill="none"
        mask="url(#inlet-soft-mask)"
        opacity={0.34 * inletPulse}
        stroke="#f7ffff"
        strokeDasharray="18 42"
        strokeDashoffset={inletDash}
        strokeLinecap="round"
        strokeWidth={9}
      />
      <path
        d={`M ${INLET.x - 28} ${INLET.y - 24} C ${INLET.x + 12} ${INLET.y + 22}, ${INLET.x + 74} ${INLET.y + 78}, ${inletEnd.x + 6} ${inletEnd.y + 6}`}
        fill="none"
        opacity={0.24 * inletPulse}
        stroke="#ffffff"
        strokeLinecap="round"
        strokeWidth={34}
      />
      <FlowStreaks
        color="#f7ffff"
        count={17}
        direction="inlet"
        end={inletEnd}
        progress={progress}
        start={{ x: INLET.x - 28, y: INLET.y - 20 }}
        width={52}
      />
      <FoamLayer
        end={inletEnd}
        particles={INLET_FOAM}
        progress={progress}
        start={{ x: INLET.x - 16, y: INLET.y - 8 }}
        width={50}
      />
      <path
        d={`M ${outletStart.x} ${outletStart.y} C ${OUTLET.x - 10} ${OUTLET.y + 40}, ${OUTLET.x + 20} ${OUTLET.y + 92}, ${outletEnd.x} ${outletEnd.y}`}
        fill="none"
        filter="url(#soft-flow-blur)"
        mask="url(#outlet-soft-mask)"
        opacity={0.3 * outletPulse}
        stroke="url(#outlet-flow-gradient)"
        strokeLinecap="round"
        strokeWidth={118}
      />
      <path
        d={`M ${outletStart.x - 8} ${outletStart.y + 8} C ${OUTLET.x - 18} ${OUTLET.y + 48}, ${OUTLET.x + 18} ${OUTLET.y + 96}, ${outletEnd.x - 4} ${outletEnd.y + 6}`}
        fill="none"
        mask="url(#outlet-soft-mask)"
        opacity={0.38 * outletPulse}
        stroke="#f7ffff"
        strokeDasharray="20 48"
        strokeDashoffset={outletDash}
        strokeLinecap="round"
        strokeWidth={10}
      />
      <path
        d={`M ${OUTLET.x - 36} ${OUTLET.y + 8} C ${OUTLET.x - 18} ${OUTLET.y + 54}, ${OUTLET.x + 16} ${OUTLET.y + 100}, ${outletEnd.x - 6} ${outletEnd.y + 4}`}
        fill="none"
        opacity={0.34 * outletPulse}
        stroke="#ffffff"
        strokeLinecap="round"
        strokeWidth={28}
      />
      <FlowStreaks
        color="#f2ffff"
        count={19}
        direction="outlet"
        end={outletEnd}
        progress={progress}
        start={outletStart}
        width={60}
      />
      <FoamLayer end={outletEnd} particles={OUTLET_FOAM} progress={progress} start={outletStart} width={68} />
    </g>
  );
}

export const KoiPondTransparentWaterFx = ({
  intensity,
  showDebugPondMask,
}: KoiPondTransparentWaterFxProps) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const progress = frame / durationInFrames;

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent", overflow: "hidden" }}>
      <svg height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <clipPath id="water-ellipse">
            <ellipse cx={WATER.cx} cy={WATER.cy} rx={WATER.rx + 24} ry={WATER.ry + 18} />
          </clipPath>
          <radialGradient id="water-fade" cx="50%" cy="50%" r="54%">
            <stop offset="70%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="pond-soft-mask">
            <rect fill="black" height={HEIGHT} width={WIDTH} x="0" y="0" />
            <ellipse cx={WATER.cx} cy={WATER.cy} fill="url(#water-fade)" rx={WATER.rx + 38} ry={WATER.ry + 32} />
          </mask>
          <mask id="inlet-soft-mask">
            <rect fill="black" height={HEIGHT} width={WIDTH} x="0" y="0" />
            <ellipse cx={INLET.x + 44} cy={INLET.y + 54} fill="white" opacity="0.9" rx="118" ry="150" />
            <ellipse cx={INLET.x + 98} cy={INLET.y + 112} fill="white" opacity="0.55" rx="96" ry="86" />
          </mask>
          <mask id="outlet-soft-mask">
            <rect fill="black" height={HEIGHT} width={WIDTH} x="0" y="0" />
            <ellipse cx={OUTLET.x + 12} cy={OUTLET.y + 72} fill="white" opacity="0.9" rx="126" ry="170" />
            <ellipse cx={OUTLET.x + 30} cy={OUTLET.y + 124} fill="white" opacity="0.62" rx="104" ry="110" />
          </mask>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id="inlet-flow-gradient"
            x1={INLET.x - 72}
            x2={INLET.x + 154}
            y1={INLET.y - 54}
            y2={INLET.y + 134}
          >
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="32%" stopColor="#e9fffb" stopOpacity="0.55" />
            <stop offset="58%" stopColor="#8eece6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id="outlet-flow-gradient"
            x1={OUTLET.x - 70}
            x2={OUTLET.x + 76}
            y1={OUTLET.y - 10}
            y2={OUTLET.y + 160}
          >
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="38%" stopColor="#eafffb" stopOpacity="0.58" />
            <stop offset="66%" stopColor="#9ceee9" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <filter id="soft-flow-blur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        {showDebugPondMask ? (
          <ellipse cx={WATER.cx} cy={WATER.cy} fill="#6ec8c8" opacity="0.14" rx={WATER.rx} ry={WATER.ry} />
        ) : null}
        <g mask="url(#pond-soft-mask)">
          <WaterCurrentBands intensity={intensity} progress={progress} />
          <WaterCaustics intensity={intensity} progress={progress} />
          <RippleLayer intensity={intensity} progress={progress} />
        </g>
        <InletOutletFx intensity={intensity} progress={progress} />
      </svg>
    </AbsoluteFill>
  );
};
