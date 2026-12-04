import { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import type { MachineSpec } from "./MachineFrame";

/**
 * 새 뽑기 기계 설계도 (쿠지 · 캡슐 · 사탕). 색은 전부 c(MachineColors)에서만 꺼내 씀:
 * 그림에 색 코드를 직접 쓰지 않아야 테마별 색 표만 추가해서 모든 테마로 칠할 수 있음 (흰 반사광 · 그림자만 예외).
 */

type Rect4 = [number, number, number, number];

/** 위는 색, 아래는 흰 반쪽인 캡슐 한 알 (half로 반쪽만) */
function Capsule({ x, y, r, color, tilt = 0, half }: { x: number; y: number; r: number; color: string; tilt?: number; half?: "a" | "b" }) {
  return (
    <G rotation={tilt} origin={`${x}, ${y}`}>
      {half !== "b" && <Path d={`M${x - r} ${y} A${r} ${r} 0 0 1 ${x + r} ${y} Z`} fill={color} stroke="#000" strokeOpacity={0.2} strokeWidth={1.2} />}
      {half !== "a" && <Path d={`M${x - r} ${y} A${r} ${r} 0 0 0 ${x + r} ${y} Z`} fill="#fbfbfb" stroke="#000" strokeOpacity={0.2} strokeWidth={1.2} />}
      {half !== "b" && <Ellipse cx={x - r * 0.38} cy={y - r * 0.5} rx={r * 0.28} ry={r * 0.16} fill="#fff" opacity={0.7} rotation={-30} origin={`${x - r * 0.38}, ${y - r * 0.5}`} />}
    </G>
  );
}

/** 반짝이는 알사탕 한 알 */
function Candy({ x, y, r, color }: { x: number; y: number; r: number; color: string }) {
  return (
    <G>
      <Circle cx={x} cy={y} r={r} fill={color} />
      <Circle cx={x} cy={y} r={r} fill="#000" opacity={0.12} />
      <Circle cx={x - r * 0.12} cy={y - r * 0.12} r={r * 0.82} fill={color} />
      <Ellipse cx={x - r * 0.36} cy={y - r * 0.4} rx={r * 0.3} ry={r * 0.2} fill="#fff" opacity={0.75} rotation={-35} origin={`${x - r * 0.36}, ${y - r * 0.4}`} />
    </G>
  );
}

/** 양끝이 꼬인 비닐 포장 사탕의 왼쪽(a) · 오른쪽(b) 반쪽 */
function WrappedHalf({ x, y, r, color, side }: { x: number; y: number; r: number; color: string; side: "a" | "b" }) {
  const d = side === "a" ? -1 : 1;
  const w = r * 0.6, h = r * 0.46, q = r * 0.3;
  const body = `M${x} ${y - h} L${x + d * (w - q)} ${y - h} Q${x + d * w} ${y - h} ${x + d * w} ${y} Q${x + d * w} ${y + h} ${x + d * (w - q)} ${y + h} L${x} ${y + h} Z`;
  const end = `M${x + d * (w - 2)} ${y} L${x + d * r} ${y - h * 1.05} Q${x + d * r * 0.9} ${y} ${x + d * r} ${y + h * 1.05} Z`;
  return (
    <G>
      <Path d={end} fill={color} opacity={0.85} stroke="#000" strokeOpacity={0.15} strokeWidth={1} />
      <Path d={body} fill={color} stroke="#000" strokeOpacity={0.18} strokeWidth={1.2} />
      {[0.25, 0.6].map((t) => <Line key={t} x1={x + d * w * t} y1={y - h} x2={x + d * w * (t + 0.22)} y2={y + h} stroke="#fff" strokeOpacity={0.55} strokeWidth={r * 0.1} />)}
      {side === "a" && <Ellipse cx={x - w * 0.45} cy={y - h * 0.5} rx={r * 0.16} ry={r * 0.08} fill="#fff" opacity={0.75} />}
    </G>
  );
}

/** 위아래로 밝은 면 → 그늘이 지는 세로 그라데이션 */
const vGrad = (id: string, a: string, b: string, d: string) => (
  <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    <Stop offset="0" stopColor={a} /><Stop offset="0.45" stopColor={b} /><Stop offset="1" stopColor={d} />
  </LinearGradient>
);
/** 왼쪽이 밝고 오른쪽이 어두운 몸통 그라데이션 */
const hGrad = (id: string, a: string, b: string, d: string) => (
  <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
    <Stop offset="0" stopColor={a} /><Stop offset="0.3" stopColor={b} /><Stop offset="0.75" stopColor={b} /><Stop offset="1" stopColor={d} />
  </LinearGradient>
);

// ───────── 캡슐 뽑기: 유리 상자 가득 캡슐이 섞이다 하나가 배출구로 → 앞으로 커지며 열리고 종이가 펼쳐짐 ─────────
/** 유리 상자 안 캡슐 [x, y, 기울기] (아래쪽부터 층층이, 위치는 늘 같게) */
const CAPSULES: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (let row = 0; row < 7; row++) {
    const y = 240 - row * 26;
    for (let x = 50 + (row % 2) * 14; x <= 252; x += 28) out.push([x, y, ((out.length * 47) % 80) - 40]);
  }
  return out;
})();

export const CAPSULE_SPEC: MachineSpec = {
  w: 300, h: 400,
  win: [50, 66, 250, 222],
  body: (c) => (
    <G>
      <Defs>
        {hGrad("cp-body", c.bodyLight, c.body, c.bodyDeep)}
        {vGrad("cp-cap", c.accentLight, c.accent, c.accentDeep)}
        {vGrad("cp-trim", c.trimLight, c.trim, c.trimDeep)}
        <LinearGradient id="cp-glass" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={c.glass} /><Stop offset="1" stopColor={c.glassEdge} />
        </LinearGradient>
      </Defs>
      <Ellipse cx={150} cy={392} rx={120} ry={7} fill="#000" opacity={0.14} />
      <Rect x={40} y={368} width={46} height={20} rx={7} fill={c.bodyDeep} />
      <Rect x={214} y={368} width={46} height={20} rx={7} fill={c.bodyDeep} />
      {/* 뚜껑 */}
      <Path d="M30 48 Q30 10 72 10 H228 Q270 10 270 48 Z" fill="url(#cp-cap)" />
      <Path d="M52 30 Q58 20 78 20 H160" stroke="#fff" strokeOpacity={0.4} strokeWidth={5} strokeLinecap="round" fill="none" />
      {/* 유리 상자 */}
      <Rect x={24} y={44} width={252} height={222} rx={16} fill="url(#cp-body)" />
      <Rect x={34} y={54} width={232} height={202} rx={10} fill="url(#cp-glass)" />
      <Rect x={24} y={40} width={252} height={9} rx={4.5} fill="url(#cp-trim)" />
      {/* 아래 몸통 */}
      <Rect x={20} y={262} width={260} height={112} rx={16} fill="url(#cp-body)" />
      <Rect x={20} y={356} width={260} height={18} rx={9} fill={c.bodyDeep} />
      <Rect x={20} y={262} width={260} height={7} rx={3.5} fill="url(#cp-trim)" />
      {/* 손잡이 판 */}
      <Circle cx={100} cy={316} r={40} fill={c.trimDeep} />
      <Circle cx={100} cy={314} r={38} fill="url(#cp-trim)" />
      <Circle cx={100} cy={314} r={29} fill={c.bodyDeep} opacity={0.25} />
      {/* 배출구 */}
      <Rect x={168} y={284} width={86} height={66} rx={14} fill={c.trimDeep} />
      <Rect x={173} y={289} width={76} height={56} rx={11} fill={c.hole} />
      <Path d="M173 300 Q173 289 184 289 H238 Q249 289 249 300 V306 H173 Z" fill={c.bodyLight} opacity={0.9} />
      {[[36, 282], [264, 282], [36, 344], [264, 344]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={3.5} fill={c.trim} />)}
    </G>
  ),
  items: (c, g) => (
    <G>
      {CAPSULES.map(([x, y, tilt], i) => (i % 4 === g ? <Capsule key={i} x={x} y={y} r={13} color={c.prizes[(i * 7) % c.prizes.length]} tilt={tilt} /> : null))}
    </G>
  ),
  jiggle: { groups: 4, x: 5, y: 6 },
  front: () => (
    <G>
      <Path d="M40 60 L88 60 L40 150 Z" fill="#fff" opacity={0.28} />
      <Path d="M98 60 L112 60 L40 196 L40 170 Z" fill="#fff" opacity={0.2} />
      <Rect x={34} y={54} width={232} height={202} rx={10} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2} />
    </G>
  ),
  handle: {
    hit: [52, 266, 148, 362], box: [60, 274, 140, 354], motion: "spin", label: "손잡이 돌려서 주제 뽑기",
    draw: (c) => (
      <G>
        <Rect x={91} y={278} width={18} height={72} rx={9} fill={c.accentDeep} />
        <Rect x={92} y={278} width={16} height={70} rx={8} fill={c.accent} />
        <Rect x={95} y={284} width={4} height={56} rx={2} fill="#fff" opacity={0.35} />
        <Circle cx={100} cy={314} r={11} fill={c.trimDeep} />
        <Circle cx={100} cy={313} r={9} fill={c.trimLight} />
      </G>
    ),
  },
  reveal: {
    kind: "open", split: "vertical", chute: { cx: 211, cy: 324, r: 16 }, grow: 0.42,
    half: (_c, color, side) => <Capsule x={211} y={324} r={15} color={color} half={side} />,
  },
};

// ───────── 사탕 뽑기: 유리 구슬 안 알사탕이 섞이다 포장 사탕 하나가 톡 → 커지며 포장을 까면 종이가 펼쳐짐 ─────────
const GLOBE = { cx: 150, cy: 158, r: 126 };
/** 유리 구슬 안 사탕 자리 (구슬 안쪽에 고르게, 위치는 늘 같게) */
const CANDIES = (() => {
  const out: [number, number][] = [];
  for (let y = GLOBE.cy - GLOBE.r + 18; y < GLOBE.cy + GLOBE.r; y += 22) {
    for (let x = GLOBE.cx - GLOBE.r + 14 + ((y / 22) % 2) * 11; x < GLOBE.cx + GLOBE.r; x += 22) {
      if (Math.hypot(x - GLOBE.cx, y - GLOBE.cy) < GLOBE.r - 15) out.push([x, y]);
    }
  }
  return out;
})();

export const CANDY_SPEC: MachineSpec = {
  w: 300, h: 420,
  win: [64, 86, 236, 232],
  body: (c) => (
    <G>
      <Defs>
        {hGrad("cd-base", c.accentLight, c.accent, c.accentDeep)}
        {vGrad("cd-trim", c.trimLight, c.trim, c.trimDeep)}
        {vGrad("cd-cap", c.accentLight, c.accent, c.accentDeep)}
        <RadialGradient id="cd-glass" cx="40%" cy="35%" r="70%">
          <Stop offset="0" stopColor={c.glass} /><Stop offset="1" stopColor={c.glassEdge} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={150} cy={412} rx={106} ry={7} fill="#000" opacity={0.14} />
      {/* 받침 */}
      <Path d="M96 290 H204 L238 394 Q242 408 226 408 H74 Q58 408 62 394 Z" fill="url(#cd-base)" />
      <Path d="M62 394 Q58 408 74 408 H226 Q242 408 238 394 Z" fill={c.accentDeep} />
      {/* 유리 구슬 */}
      <Circle cx={GLOBE.cx} cy={GLOBE.cy} r={GLOBE.r} fill="url(#cd-glass)" />
      {/* 뚜껑 */}
      <Path d="M108 42 Q108 16 150 16 Q192 16 192 42 Z" fill="url(#cd-cap)" />
      <Circle cx={150} cy={12} r={9} fill={c.accentDeep} />
      <Circle cx={147} cy={9} r={3} fill="#fff" opacity={0.5} />
      {/* 목 테 */}
      <Rect x={82} y={276} width={136} height={18} rx={9} fill="url(#cd-trim)" />
      {/* 손잡이 판 · 배출구 */}
      <Rect x={110} y={304} width={80} height={62} rx={14} fill={c.trimDeep} />
      <Rect x={112} y={304} width={76} height={58} rx={12} fill="url(#cd-trim)" />
      <Circle cx={150} cy={333} r={20} fill={c.trimDeep} opacity={0.55} />
      <Rect x={118} y={370} width={64} height={30} rx={8} fill={c.trimDeep} />
      <Rect x={122} y={373} width={56} height={24} rx={6} fill={c.hole} />
    </G>
  ),
  items: (c, g) => (
    <G>
      {CANDIES.map(([x, y], i) => (i % 4 === g ? <Candy key={i} x={x} y={y} r={11} color={c.prizes[(i * 5) % c.prizes.length]} /> : null))}
    </G>
  ),
  jiggle: { groups: 4, x: 4, y: 5 },
  front: (c) => (
    <G>
      <Circle cx={GLOBE.cx} cy={GLOBE.cy} r={GLOBE.r} fill="none" stroke={c.glassEdge} strokeWidth={4} />
      <Path d="M58 120 A100 100 0 0 1 122 50" stroke="#fff" strokeOpacity={0.55} strokeWidth={9} strokeLinecap="round" fill="none" />
      <Circle cx={66} cy={146} r={5} fill="#fff" opacity={0.5} />
      <Path d="M238 210 A100 100 0 0 1 206 256" stroke="#fff" strokeOpacity={0.3} strokeWidth={5} strokeLinecap="round" fill="none" />
      {/* 뚜껑 아래 테 (구슬 위에 얹힘) */}
      <Rect x={100} y={38} width={100} height={10} rx={5} fill={c.trim} />
    </G>
  ),
  handle: {
    hit: [104, 298, 196, 370], box: [122, 305, 178, 361], motion: "spin", label: "손잡이 돌려서 주제 뽑기",
    draw: (c) => (
      <G>
        <Rect x={143} y={309} width={14} height={48} rx={7} fill={c.trimDeep} />
        <Rect x={144} y={309} width={12} height={46} rx={6} fill={c.trimLight} />
        <Circle cx={150} cy={315} r={7} fill={c.accent} />
        <Circle cx={148} cy={313} r={2.5} fill="#fff" opacity={0.6} />
        <Circle cx={150} cy={333} r={8} fill={c.trim} stroke={c.trimDeep} strokeWidth={2} />
      </G>
    ),
  },
  reveal: {
    kind: "open", split: "horizontal", chute: { cx: 150, cy: 385, r: 22 }, grow: 0.62,
    half: (_c, color, side) => <WrappedHalf x={150} y={385} r={21} color={color} side={side} />,
  },
};

// ───────── 쿠지 뽑기: 접힌 종이가 빼곡한 뽑기판, 쪽지 하나가 뜯겨 날아와 뒤집히면 주제 ─────────
/** 뽑기판 쪽지 자리 (6줄 × 7칸) */
const TABS: Rect4[] = (() => {
  const out: Rect4[] = [];
  for (let row = 0; row < 7; row++) for (let col = 0; col < 6; col++) {
    const x = 36 + col * 39, y = 98 + row * 34;
    out.push([x, y, x + 33, y + 29]);
  }
  return out;
})();

/** 접힌 쪽지 하나 (윗부분 색 띠 · 접힌 귀퉁이) */
function Tab({ r, color, paper, line }: { r: Rect4; color: string; paper: string; line: string }) {
  const [x0, y0, x1, y1] = r;
  return (
    <G>
      <Rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={3} fill={paper} stroke={line} strokeWidth={1.2} />
      <Rect x={x0} y={y0} width={x1 - x0} height={7} rx={3} fill={color} />
      <Path d={`M${x1 - 9} ${y1} L${x1} ${y1 - 9} L${x1} ${y1} Z`} fill={line} />
      <Line x1={x0 + 5} y1={y0 + 16} x2={x1 - 12} y2={y0 + 16} stroke={line} strokeWidth={1.2} strokeDasharray="2 2" />
    </G>
  );
}

export const KUJI_SPEC: MachineSpec = {
  w: 300, h: 400,
  win: [52, 116, 248, 312],
  body: (c) => (
    <G>
      <Defs>
        {hGrad("kj-body", c.bodyLight, c.body, c.bodyDeep)}
        {vGrad("kj-sign", c.accentLight, c.accent, c.accentDeep)}
        {vGrad("kj-trim", c.trimLight, c.trim, c.trimDeep)}
      </Defs>
      <Ellipse cx={150} cy={392} rx={130} ry={7} fill="#000" opacity={0.14} />
      {/* 받침 다리 */}
      <Path d="M70 340 L48 388 H66 L92 340 Z" fill={c.bodyDeep} />
      <Path d="M230 340 L252 388 H234 L208 340 Z" fill={c.bodyDeep} />
      {/* 판 테두리 */}
      <Rect x={16} y={66} width={268} height={290} rx={16} fill="url(#kj-body)" />
      <Rect x={16} y={340} width={268} height={16} rx={8} fill={c.bodyDeep} />
      <Rect x={28} y={90} width={244} height={246} rx={8} fill={c.hole} opacity={0.85} />
      {/* 쪽지가 빠진 자리 (뜯기면 이 자리가 보임) */}
      {TABS.map(([x0, y0, x1, y1], i) => <Rect key={i} x={x0 + 2} y={y0 + 2} width={x1 - x0 - 4} height={y1 - y0 - 4} rx={3} fill={c.bodyDeep} stroke={c.trimDeep} strokeOpacity={0.5} strokeWidth={1} strokeDasharray="3 2" />)}
      {/* 간판 */}
      <Rect x={44} y={14} width={212} height={60} rx={14} fill={c.trimDeep} />
      <Rect x={46} y={14} width={208} height={56} rx={13} fill="url(#kj-sign)" />
      <Rect x={56} y={22} width={188} height={40} rx={9} fill="none" stroke={c.trimLight} strokeWidth={2} strokeDasharray="5 4" />
      {[86, 118, 150, 182, 214].map((x, i) => (
        <Path key={x} d={`M${x} ${32} L${x + 4} ${40} L${x + 12} ${42} L${x + 6} ${48} L${x + 8} ${56} L${x} ${52} L${x - 8} ${56} L${x - 6} ${48} L${x - 12} ${42} L${x - 4} ${40} Z`} fill={i === 2 ? c.trimLight : c.trim} />
      ))}
      {[[28, 78], [272, 78], [28, 330], [272, 330]].map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={4} fill="url(#kj-trim)" />)}
    </G>
  ),
  items: (c, g, torn) => (
    <G>
      {TABS.map((r, i) => (i % 4 === g && i !== torn ? <Tab key={i} r={r} color={c.prizes[i % c.prizes.length]} paper={c.paper} line={c.paperLine} /> : null))}
    </G>
  ),
  jiggle: { groups: 4, x: 1.5, y: 2.5 },
  handle: { hit: [16, 14, 284, 356], motion: "none", label: "뽑기판을 눌러 쪽지 뜯어서 주제 뽑기" },
  reveal: {
    kind: "tear", tabs: TABS,
    // 날아오는 쪽지의 뒷면 (그 쪽지 색 띠 그대로, 카드 크기로 커짐)
    back: (c, t) => (
      <G>
        <Rect x={53} y={117} width={194} height={194} rx={12} fill={c.paper} stroke={c.paperLine} strokeWidth={3} />
        <Rect x={53} y={117} width={194} height={44} rx={12} fill={c.prizes[t % c.prizes.length]} />
        <Rect x={53} y={145} width={194} height={16} fill={c.prizes[t % c.prizes.length]} />
        <Path d="M207 311 L247 271 L247 311 Z" fill={c.paperLine} />
        <Line x1={72} y1={214} x2={212} y2={214} stroke={c.paperLine} strokeWidth={4} strokeDasharray="8 7" />
        <Circle cx={150} cy={256} r={18} fill="none" stroke={c.paperLine} strokeWidth={4} />
      </G>
    ),
  },
};
