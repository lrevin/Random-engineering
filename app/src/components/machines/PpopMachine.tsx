/**
 * 그림 뽑기 기계 (쿠지 · 캡슐 · 사탕): 퍼블리싱 팀 뽑기 인터랙션(draw.js)을 앱으로 옮긴 것.
 * - 장면 좌표는 347 × 396 (draw.js와 같음), 시간은 초. 연출 길이 3.15초
 * - 기계 본체 · 먼지는 그림 파일(assets/machines, 테마마다 색을 칠한 본체), 배출물(쿠지 종이 · 캡슐 · 사탕)과 반짝이는 코드로 그림
 * - 결과 카드는 앱 화면(View)으로 그려 홈이 넘겨 준 주제 내용(children)을 넣음
 * - 뽑을 때마다 6색 중 직전 색을 뺀 5색에서 하나를 고름 (기계를 바꿔도 직전 색을 기억)
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Image as SvgImage, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";
import { sfx } from "@/lib/sfx";
import { useActiveThemeId } from "@/lib/skins";
import { ColorPatch } from "@/theme";
import { WINDOW_PATCH } from "../Slot";

export type PpopKind = "kuji" | "capsule" | "candy";

/** 기계 그림: 테마마다 몸통 · 강조색을 칠한 그림 (python scripts/machine_recolor.py). 클래식은 원본 */
const IMG: Record<PpopKind, Record<string, number>> = {
  kuji: {
    classic: require("../../../assets/machines/kuji.webp"),
    honey: require("../../../assets/machines/kuji-honey.webp"),
    sunset: require("../../../assets/machines/kuji-sunset.webp"),
    aurora: require("../../../assets/machines/kuji-aurora.webp"),
    mocha: require("../../../assets/machines/kuji-mocha.webp"),
    vermilion: require("../../../assets/machines/kuji-vermilion.webp"),
    ocean: require("../../../assets/machines/kuji-ocean.webp"),
    matcha: require("../../../assets/machines/kuji-matcha.webp"),
    prism: require("../../../assets/machines/kuji-prism.webp"),
    obsidian: require("../../../assets/machines/kuji-obsidian.webp"),
    midnight: require("../../../assets/machines/kuji-midnight.webp"),
    eclipse: require("../../../assets/machines/kuji-eclipse.webp"),
  },
  capsule: {
    classic: require("../../../assets/machines/capsule.webp"),
    honey: require("../../../assets/machines/capsule-honey.webp"),
    sunset: require("../../../assets/machines/capsule-sunset.webp"),
    aurora: require("../../../assets/machines/capsule-aurora.webp"),
    mocha: require("../../../assets/machines/capsule-mocha.webp"),
    vermilion: require("../../../assets/machines/capsule-vermilion.webp"),
    ocean: require("../../../assets/machines/capsule-ocean.webp"),
    matcha: require("../../../assets/machines/capsule-matcha.webp"),
    prism: require("../../../assets/machines/capsule-prism.webp"),
    obsidian: require("../../../assets/machines/capsule-obsidian.webp"),
    midnight: require("../../../assets/machines/capsule-midnight.webp"),
    eclipse: require("../../../assets/machines/capsule-eclipse.webp"),
  },
  candy: {
    classic: require("../../../assets/machines/candy.webp"),
    honey: require("../../../assets/machines/candy-honey.webp"),
    sunset: require("../../../assets/machines/candy-sunset.webp"),
    aurora: require("../../../assets/machines/candy-aurora.webp"),
    mocha: require("../../../assets/machines/candy-mocha.webp"),
    vermilion: require("../../../assets/machines/candy-vermilion.webp"),
    ocean: require("../../../assets/machines/candy-ocean.webp"),
    matcha: require("../../../assets/machines/candy-matcha.webp"),
    prism: require("../../../assets/machines/candy-prism.webp"),
    obsidian: require("../../../assets/machines/candy-obsidian.webp"),
    midnight: require("../../../assets/machines/candy-midnight.webp"),
    eclipse: require("../../../assets/machines/candy-eclipse.webp"),
  },
};
const DUST = require("../../../assets/machines/dust.webp");

const PALETTE = [
  { name: "체리", base: "#e84448", light: "#ffb0a5", dark: "#981f35" },
  { name: "레몬", base: "#efa81b", light: "#ffe99a", dark: "#a45d11" },
  { name: "블루", base: "#318ada", light: "#a2ddff", dark: "#1a458c" },
  { name: "그린", base: "#4bb46c", light: "#c2ed94", dark: "#236549" },
  { name: "민트", base: "#17b7af", light: "#a7f5e4", dark: "#146a75" },
  { name: "포도", base: "#9656cb", light: "#e1b6ff", dark: "#52318b" },
];
type Tone = (typeof PALETTE)[number];
const DURATION = 3.15;
/** 결과 카드가 나타나기 시작하는 때: 이 직전에 주제를 정함(onLand) */
const CARD_AT = 2.22;
/** 화면에 보이는 장면 범위 (기계 발 밑이 바닥에 닿게 아래 여백을 자름) */
const VIEW = { x: 20, y: 12, w: 307, h: 348 };
/** 결과 카드 (장면 좌표, 가운데 기준) */
/** 결과 카드 (장면 좌표, 가운데 기준). 링크(204 × 128)보다 넓게: 분야 · 난이도 배지가 한 줄에 들어가게. 높이는 내용에 맞춰 늘어남 */
const CARD = { cx: 174, cy: 176, w: 270, h: 128 };

// ───────── draw.js 계산 도우미 ─────────
const unit = (n: number) => Math.max(0, Math.min(1, n));
const phase = (t: number, a: number, b: number) => unit((t - a) / (b - a));
const ease = (n: number) => 1 - (1 - n) ** 3;
const smooth = (n: number) => n * n * (3 - 2 * n);
const mix = (a: number, b: number, n: number) => a + (b - a) * n;
const deg = (rad: number) => (rad * 180) / Math.PI;
type Key = [number, number, number, number, number]; // 시간, x, y, 크기, 회전(라디안)
function pathAt(t: number, keys: Key[]) {
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const n = smooth(phase(t, keys[i - 1][0], keys[i][0]));
      return keys[i].slice(1).map((v, j) => mix(keys[i - 1][j + 1], v, n));
    }
  }
  return keys[keys.length - 1].slice(1);
}
const ticketOrigin = (color: number, row: number) => [90.5 + color * 33.35, 110 + row * 29.7];

/** 기계를 바꿔도 직전 색을 기억 (draw.js의 렌더러 하나와 같게) */
let lastColor = -1;

interface Draw { color: number; row: number }

// ───────── 배출물 그림 (draw.js item) ─────────
function Item({ kind, tone, open, id }: { kind: PpopKind; tone: Tone; open: number; id: string }) {
  if (kind === "kuji") {
    const fold = 1 - Math.cos(open * Math.PI * 0.5), drop = 24 * fold, shade = Math.sin(open * Math.PI);
    return (
      <G transform={`translate(0 ${-7 * open})`}>
        <Defs>
          <LinearGradient id={`${id}p`} gradientUnits="userSpaceOnUse" x1={-20} y1={-23} x2={18} y2={24}>
            <Stop offset={0} stopColor="#fffdf2" /><Stop offset={0.7} stopColor="#fff3d9" /><Stop offset={1} stopColor="#d9bb8c" />
          </LinearGradient>
          <LinearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1={0} y1={-23} x2={0} y2={-6}>
            <Stop offset={0} stopColor={tone.light} /><Stop offset={0.25} stopColor={tone.base} /><Stop offset={1} stopColor={tone.dark} />
          </LinearGradient>
          <LinearGradient id={`${id}f`} gradientUnits="userSpaceOnUse" x1={0} y1={17} x2={0} y2={19 + drop}>
            <Stop offset={0} stopColor="#cfb48c" /><Stop offset={0.35} stopColor="#f3dfbd" /><Stop offset={1} stopColor="#fff7e6" />
          </LinearGradient>
          <ClipPath id={`${id}c`}><Rect x={-28} y={-23} width={56} height={47} rx={5} /></ClipPath>
        </Defs>
        <Rect x={-28} y={-23} width={56} height={47} rx={5} fill={`url(#${id}p)`} />
        <G clipPath={`url(#${id}c)`}>
          <Rect x={-28} y={-23} width={56} height={14} fill={`url(#${id}b)`} />
          <Line x1={-26} y1={0} x2={26} y2={0} stroke="#bda783" strokeWidth={0.9} strokeDasharray="2.2 2.7" />
        </G>
        <Path d="M18 23 L27 13 Q27 23 18 23 Z" fill="#dcc69f" />
        {open > 0 && (
          <>
            <Polygon points={`-27,18 27,18 ${27 + 2 * shade},${18 + drop} ${-27 + 2 * shade},${18 + drop}`} fill={`url(#${id}f)`} />
            {drop > 8 && <Line x1={-16} y1={18 + drop * 0.54} x2={16} y2={18 + drop * 0.54} stroke="#d7c5a9" strokeWidth={0.85} />}
          </>
        )}
      </G>
    );
  }
  if (kind === "candy") {
    return (
      <G>
        <Defs>
          <RadialGradient id={`${id}r`} gradientUnits="userSpaceOnUse" cx={3} cy={3} r={26} fx={-9} fy={-12}>
            <Stop offset={0} stopColor="#fff5df" /><Stop offset={0.16} stopColor={tone.light} /><Stop offset={0.43} stopColor={tone.base} />
            <Stop offset={0.8} stopColor={tone.base} /><Stop offset={1} stopColor={tone.dark} />
          </RadialGradient>
        </Defs>
        <Circle cx={0} cy={0} r={23} fill={`url(#${id}r)`} />
        <G transform={`rotate(${deg(-0.48)})`}>
          <Ellipse cx={-3} cy={-14} rx={7} ry={3.3} fill="#ffffff" fillOpacity={0.73} />
          <Ellipse cx={9} cy={16} rx={3.3} ry={1.4} fill="#ffffff" fillOpacity={0.31} />
        </G>
      </G>
    );
  }
  // 캡슐: 아래 반쪽(투명) · 위 반쪽(색)을 따로 움직여 엶
  const TOP = "M-23 0 A23 23 0 0 1 23 0 C12 4 -12 4 -23 0 Z";
  const BOT = "M23 0 A23 23 0 0 1 -23 0 C-12 4 12 4 23 0 Z";
  return (
    <G>
      <Defs>
        <LinearGradient id={`${id}t`} gradientUnits="userSpaceOnUse" x1={-12} y1={-21} x2={14} y2={4}>
          <Stop offset={0} stopColor={tone.light} /><Stop offset={0.35} stopColor={tone.base} /><Stop offset={1} stopColor={tone.dark} />
        </LinearGradient>
        <LinearGradient id={`${id}d`} gradientUnits="userSpaceOnUse" x1={-16} y1={2} x2={16} y2={21}>
          <Stop offset={0} stopColor="#fff4e5" /><Stop offset={0.41} stopColor="#e9dcdf" /><Stop offset={0.77} stopColor="#b6adc7" /><Stop offset={1} stopColor="#8c839c" />
        </LinearGradient>
        <ClipPath id={`${id}ct`}><Path d={TOP} /></ClipPath>
        <ClipPath id={`${id}cb`}><Path d={BOT} /></ClipPath>
      </Defs>
      <G transform={`translate(${5 * open} ${13 * open}) rotate(${deg(0.28 * open)})`}>
        <Path d={BOT} fill={`url(#${id}d)`} />
        <G clipPath={`url(#${id}cb)`}><Ellipse cx={-12} cy={9} rx={2.3} ry={5} fill="#ffffff" fillOpacity={0.61} /></G>
      </G>
      <G transform={`translate(${-5 * open} ${-28 * open}) rotate(${deg(-0.52 * open)})`}>
        <Path d={TOP} fill={`url(#${id}t)`} />
        <G clipPath={`url(#${id}ct)`}>
          <G transform={`rotate(${deg(-0.45)})`}><Ellipse cx={-3} cy={-15} rx={8} ry={2.6} fill="#ffffff" fillOpacity={0.74} /></G>
        </G>
      </G>
    </G>
  );
}

/** 손잡이가 도는 부분: 기계 그림의 그 자리만 오려 돌림 (쿠지는 없음) */
function Mechanism({ kind, p, img }: { kind: PpopKind; p: number; img: number }) {
  if (!p || p >= 1 || kind === "kuji") return null;
  const a = 360 * smooth(p);
  const body = <SvgImage href={img} x={0} y={0} width={347} height={372} preserveAspectRatio="none" />;
  if (kind === "capsule") {
    const x = 125.5, y = 286;
    return (
      <>
        <Defs><ClipPath id="pm-dial"><Circle cx={x} cy={y} r={36.2} /></ClipPath></Defs>
        <G clipPath="url(#pm-dial)"><G transform={`rotate(${a} ${x} ${y})`}>{body}</G></G>
      </>
    );
  }
  const x = 174, y = 273;
  return (
    <>
      <Defs>
        <ClipPath id="pm-plate"><Rect x={x - 8} y={y - 23} width={16} height={48} /></ClipPath>
        <ClipPath id="pm-handle"><Ellipse cx={x} cy={y} rx={6.5} ry={23} /></ClipPath>
      </Defs>
      {/* 가만히 있는 손잡이를 놋쇠판 조각으로 가림 (그림의 손잡이 왼쪽 좁은 띠를 늘려 덮음) */}
      <G clipPath="url(#pm-plate)">
        <G transform={`translate(${x - 8} ${y - 23}) scale(${16 / 3} 1) translate(${-(x - 20)} ${-(y - 23)})`}>{body}</G>
      </G>
      <G transform={`rotate(${a} ${x} ${y})`}><G clipPath="url(#pm-handle)">{body}</G></G>
    </>
  );
}

function Sparkles({ p, tone }: { p: number; tone: Tone }) {
  if (p <= 0 || p >= 1) return null;
  return (
    <G opacity={Math.sin(Math.PI * p)}>
      {Array.from({ length: 8 }, (_, i) => {
        const a = i * Math.PI / 4 + 0.22, x = 174 + Math.cos(a) * (52 + 74 * p), y = 176 + Math.sin(a) * (41 + 48 * p);
        const r = (1 - p * 0.65) * (i % 2 ? 3 : 5);
        const pts = Array.from({ length: 8 }, (_, k) => {
          const z = Math.PI * k / 4, sz = k % 2 ? r * 0.28 : r;
          return `${x + Math.cos(z) * sz},${y + Math.sin(z) * sz}`;
        }).join(" ");
        return <Polygon key={i} points={pts} fill={i % 2 ? tone.light : "#ffe19a"} />;
      })}
    </G>
  );
}

/** 장면 한 장면 (t초). t < 0 = 가만히 있는 기계 */
function Scene({ kind, t, draw, img }: { kind: PpopKind; t: number; draw: Draw | null; img: number }) {
  const running = !!draw && t >= 0;
  const tone = PALETTE[running ? draw.color : 0];
  const shake = running ? Math.sin(Math.PI * phase(t, 0.04, 0.93)) : 0;
  const dx = shake * 2.8 * Math.sin(t * 64), dy = shake * 2.0 * Math.cos(t * 62);
  let kuji: ReactNode = null;
  if (running && kind === "kuji") {
    const [x, y] = ticketOrigin(draw.color, draw.row);
    if (t < 0.84 && t > 0.12) {
      // 고르는 동안 종이 칸 위를 훑는 노란 테두리
      const step = Math.floor(t * 15), col = step % 6, row = (step * 3) % 7;
      kuji = <Rect x={76 + col * 33.35} y={97 + row * 29.7} width={29} height={26} rx={3} fill="none" stroke="#fff3a7" strokeWidth={2} />;
    } else if (t >= 0.84) {
      // 뜯겨 나간 자리
      kuji = (
        <>
          <Rect x={x - 15} y={y - 14} width={30} height={28} rx={2} fill="#161d34" />
          <Line x1={x - 12} y1={y - 10} x2={x + 12} y2={y - 10} stroke="#080f22" strokeWidth={2} />
        </>
      );
    }
  }
  const dust = running ? phase(t, 0.08, 1.02) : 0;
  let flying: ReactNode = null;
  if (running && t >= 0.84 && t < 2.55) {
    const open = ease(phase(t, 1.96, 2.46));
    let pos: number[];
    if (kind === "kuji") {
      const [x, y] = ticketOrigin(draw.color, draw.row);
      pos = pathAt(t, [[0.84, x, y, 0.5, 0], [1.04, x, y - 5, 0.54, -0.07], [1.43, 162, 157, 1.5, -0.22], [1.78, 174, 180, 1.91, 0.05], [2.11, 174, 176, 2.21, 0], [2.55, 174, 176, 2.54, 0]]);
    } else if (kind === "capsule") {
      pos = pathAt(t, [[0.84, 221, 276, 0.15, -1.6], [1.06, 220, 304, 0.47, -0.75], [1.31, 214, 345, 0.64, 0.55], [1.58, 193, 320, 0.79, 0.92], [1.95, 174, 190, 1.54, -0.23], [2.55, 174, 177, 1.58, -0.07]]);
    } else {
      pos = pathAt(t, [[0.84, 174, 321, 0.1, 0], [1.04, 174, 330, 0.41, 0.3], [1.27, 178, 366, 0.61, 1.1], [1.48, 192, 315, 0.73, 1.9], [1.65, 199, 346, 0.79, 2.3], [1.95, 174, 187, 1.34, 2.8], [2.55, 174, 176, 1.57, 3.1]]);
    }
    flying = (
      <G opacity={1 - smooth(phase(t, CARD_AT, 2.55))} transform={`translate(${pos[0]} ${pos[1]}) rotate(${deg(pos[3])}) scale(${pos[2]})`}>
        <Item kind={kind} tone={tone} open={open} id="pm-item" />
      </G>
    );
  }
  return (
    <>
      <G transform={`translate(${dx} ${dy})`}>
        <SvgImage href={img} x={0} y={0} width={347} height={372} preserveAspectRatio="none" />
        {running && <Mechanism kind={kind} p={phase(t, 0.08, 0.83)} img={img} />}
        {kuji}
      </G>
      {dust > 0 && dust < 1 && [-1, 1].map((sign) => {
        const w = 36 + 57 * dust;
        return (
          <G key={sign} opacity={0.58 * Math.sin(dust * Math.PI)}
            transform={`translate(${174 + sign * (72 + 28 * dust)} ${350 + 2 * Math.sin(4 * dust)}) scale(${-sign} 1)`}>
            <SvgImage href={DUST} x={-w * 0.65} y={-w * 0.23} width={w} height={w * 0.32} preserveAspectRatio="none" />
          </G>
        );
      })}
      {flying}
      {running && <Sparkles p={phase(t, 1.98, 2.92)} tone={tone} />}
    </>
  );
}

export interface PpopProps {
  kind: PpopKind;
  /** 결과 카드 안에 넣을 주제 내용 (홈이 넘겨 줌) */
  children?: ReactNode;
  /** 결과 카드를 보여 줄지 (뽑은 주제가 있을 때) */
  revealed?: boolean;
  disabled?: boolean;
  /** 뽑기 시작 (홈이 주제를 고름) */
  onPull?: () => void;
  /** 결과 카드가 나타나기 직전: 홈이 고른 주제를 확정 */
  onLand?: () => void;
  /** 결과 카드 안쪽 높이 (홈이 넣을 줄 수를 고름) */
  onWindowHeight?: (h: number) => void;
  /** 버튼으로 뽑을 때 */
  pullRef?: { current: (() => void) | null };
  /** 상점 미리 보기: 가만히 있는 기계만 */
  preview?: boolean;
}

export function PpopMachine({ kind, children, revealed, disabled, onPull, onLand, onWindowHeight, pullRef, preview }: PpopProps) {
  const theme = useActiveThemeId();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [t, setT] = useState(-1);
  const [draw, setDraw] = useState<Draw | null>(null);
  const busy = useRef(false);
  const cb = useRef({ onPull, onLand });
  useEffect(() => { cb.current = { onPull, onLand }; });
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const pull = useCallback(() => {
    if (busy.current || disabled || preview) return;
    const choices = PALETTE.map((_, i) => i).filter((i) => i !== lastColor);
    lastColor = choices[Math.floor(Math.random() * choices.length)];
    setDraw({ color: lastColor, row: Math.floor(Math.random() * 7) });
    busy.current = true;
    // 기계마다 한 판 소리 (연출과 같은 시간표로 만든 소리 하나: 손잡이 · 안에서 구르는 소리 · 배출 · 열림 · 반짝)
    sfx(`mc_${kind}`);
    cb.current.onPull?.();
    const start = Date.now();
    let landed = false;
    const tick = () => {
      if (!busy.current) return;
      const now = (Date.now() - start) / 1000;
      if (!landed && now >= CARD_AT - 0.02) { landed = true; cb.current.onLand?.(); }
      if (now >= DURATION) { busy.current = false; setT(DURATION); return; }
      setT(now);
      frame.current = requestAnimationFrame(tick);
    };
    setT(0);
    frame.current = requestAnimationFrame(tick);
  }, [disabled, preview, kind]);

  useEffect(() => {
    if (!pullRef || preview) return;
    pullRef.current = pull;
    return () => { pullRef.current = null; };
  }, [pullRef, pull, preview]);

  // 장면 → 화면: 칸 안에 비율을 지켜 넣고 아래(바닥)에 붙임
  const k = box.w > 0 ? Math.min(box.w / VIEW.w, box.h / VIEW.h) : 0;
  const sw = VIEW.w * k, sh = VIEW.h * k;
  const ox = (box.w - sw) / 2, oy = box.h - sh;
  const toX = (x: number) => ox + (x - VIEW.x) * k, toY = (y: number) => oy + (y - VIEW.y) * k;

  const cardW = Math.min(CARD.w * k, box.w - 8);
  const inner = Math.max(0, CARD.h * k - 6 * k - 20);
  // 카드 실제 높이 (내용이 많으면 늘어남): 가운데를 CARD.cy에 맞춤
  const [cardH, setCardH] = useState(0);
  // 링크의 결과 카드처럼 분야 · 난이도 배지 + 주제 이름 한 줄이 들어가게 알림 (홈은 120 이상이면 배지를 넣음)
  useEffect(() => { if (inner > 0 && !preview) onWindowHeight?.(Math.min(139, Math.max(120, inner))); }, [inner, onWindowHeight, preview]);

  // 결과 카드: 뽑는 중엔 CARD_AT부터 커지며 나타남, 끝난 뒤엔 그대로
  const running = !!draw && t >= 0 && t < DURATION;
  const cp = running ? phase(t, CARD_AT, 2.91) : revealed ? 1 : 0;
  const showCard = !preview && revealed && cp > 0;
  const e = ease(cp);
  const tone = PALETTE[draw ? draw.color : 0];

  return (
    <View style={{ flex: 1 }} onLayout={(ev) => setBox({ w: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height })}>
      {k > 0 && (
        <>
          <Svg width={sw} height={sh} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} style={{ position: "absolute", left: ox, top: oy }}>
            <Scene kind={kind} t={preview ? -1 : t} draw={preview ? null : draw} img={IMG[kind][theme] ?? IMG[kind].classic} />
          </Svg>
          {!preview && (
            <Pressable onPress={pull} disabled={disabled} accessibilityRole="button" accessibilityLabel="주제 뽑기"
              style={{ position: "absolute", left: ox, top: oy, width: sw, height: sh }} />
          )}
          {showCard && (
            <View pointerEvents="none" onLayout={(ev) => setCardH(ev.nativeEvent.layout.height)} style={{
              position: "absolute", left: toX(CARD.cx) - cardW / 2, top: toY(CARD.cy) - cardH / 2, width: cardW, minHeight: CARD.h * k,
              opacity: cardH > 0 ? smooth(unit(cp * 1.6)) : 0,
              transform: [{ translateY: (1 - e) * 18 * k }, { scaleX: 0.45 + 0.55 * e }, { scaleY: 0.15 + 0.85 * e }],
              borderRadius: 12 * k, borderWidth: 1.4, borderColor: "#c5a879", backgroundColor: "#fff8e7",
              shadowColor: "#201728", shadowOpacity: 0.39, shadowRadius: 13, shadowOffset: { width: 0, height: 6 }, elevation: 6,
            }}>
              <View style={{ height: 6 * k, backgroundColor: tone.base, borderTopLeftRadius: 12 * k - 1.4, borderTopRightRadius: 12 * k - 1.4 }} />
              <View style={{ flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 }}>
                <ColorPatch.Provider value={WINDOW_PATCH}>{children}</ColorPatch.Provider>
              </View>
              <View style={{ alignSelf: "center", width: 34 * k, height: 1.4, marginBottom: 10, backgroundColor: "#d7bc8e" }} />
            </View>
          )}
        </>
      )}
    </View>
  );
}
