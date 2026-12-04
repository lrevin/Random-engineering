import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, View } from "react-native";
import Svg from "react-native-svg";
import { sfx } from "@/lib/sfx";
import { ColorPatch } from "@/theme";
import { tap } from "../ui";
import { WINDOW_PATCH } from "../Slot";
import { useMachineColors, type MachineColors } from "./colors";

type Rect = [number, number, number, number];

/**
 * 코드로 그리는 뽑기 기계 한 대의 설계도. 좌표는 모두 기계 그림 단위(viewBox)이고,
 * 색은 MachineColors에서만 받아서 테마가 바뀌면 같은 그림이 그 테마 색으로 다시 그려짐.
 *
 * 뽑는 순서 (reveal):
 * - "tear": 뽑기판이 들썩이다 쪽지 하나가 뜯겨 날아와 커지고, 뒤집히면 주제가 적혀 있음 (쿠지)
 * - "open": 안의 알갱이가 섞이다 하나가 배출구로 떨어지고, 앞으로 커지며 반으로 열리면 종이가 펼쳐져 주제가 나옴 (캡슐 · 사탕)
 */
export interface MachineSpec {
  /** 그림 크기 */
  w: number; h: number;
  /** 주제가 적힌 종이(카드)가 놓이는 자리 [왼, 위, 오른, 아래] */
  win: Rect;
  /** 몸통 (움직이지 않는 부분) */
  body: (c: MachineColors) => ReactNode;
  /** 섞이는 알갱이 (group마다 따로 흔들림). torn = 뜯겨 나간 쪽지 번호 */
  items: (c: MachineColors, group: number, torn: number | null) => ReactNode;
  /** 알갱이 묶음 수와 흔들림 크기 (그림 단위) */
  jiggle: { groups: number; x: number; y: number };
  /** 알갱이 위에 덮는 그림 (유리 반사 등) */
  front?: (c: MachineColors) => ReactNode;
  /** 손잡이: 누르는 자리(hit), 그리는 자리(box), 움직임(spin = 한 바퀴 돌리기, none = 손잡이 없이 판을 누름) */
  handle: { hit: Rect; label: string; motion: "spin" | "none"; box?: Rect; draw?: (c: MachineColors) => ReactNode };
  reveal:
    | { kind: "tear"; tabs: Rect[]; back: (c: MachineColors, tab: number) => ReactNode }
    | { kind: "open"; split: "vertical" | "horizontal"; chute: { cx: number; cy: number; r: number };
        /** 앞으로 올라왔을 때 크기 (종이 폭 대비) */
        grow: number;
        half: (c: MachineColors, color: string, side: "a" | "b") => ReactNode };
}

export interface MachineProps {
  children?: ReactNode;
  disabled?: boolean;
  onPull?: () => void;
  /** 종이가 펼쳐지는 순간: 이때 화면이 뽑힌 주제를 정해 창(종이)에 적음 */
  onLand?: () => void;
  /** 섞는 동안만 true (기계 덜컹 · 먼지 연출) */
  onShake?: (on: boolean) => void;
  onWindowHeight?: (h: number) => void;
  /** 화면 버튼이 손잡이를 대신 당길 때 부르는 함수를 여기에 넣어 줌 */
  pullRef?: { current: (() => void) | null };
  /** 상점 미리 보기: 누를 수 없고 종이 없이 기계만 */
  preview?: boolean;
}

const SHUFFLE = 1100;

/** 설계도대로 기계를 칸 안에 비율 그대로 꽉 맞춰(바닥에 붙여) 그리고, 뽑을 때 섞기 → 꺼내기 → 펼치기 연출 */
export function MachineFrame({ spec, children, disabled, onPull, onLand, onShake, onWindowHeight, pullRef, preview }: MachineProps & { spec: MachineSpec }) {
  const c = useMachineColors();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [anim] = useState(() => ({
    knob: new Animated.Value(0), jig: new Animated.Value(0), card: new Animated.Value(1),
    fly: new Animated.Value(1), flip: new Animated.Value(1), drop: new Animated.Value(0), rise: new Animated.Value(0), open: new Animated.Value(0),
  }));
  /** 뜯겨 나간 쪽지 번호 · 배출구 알갱이 (보일 때만) · 종이가 날아오는 출발점 */
  const [torn, setTorn] = useState<number | null>(null);
  const [prize, setPrize] = useState<string | null>(null);
  const [src, setSrc] = useState({ x: 0, y: 0, s: 1, back: 0 });

  const k = box.w ? Math.min(box.w / spec.w, box.h / spec.h) : 0;
  const W = spec.w * k, H = spec.h * k;
  const [wx0, wy0, wx1, wy1] = spec.win.map((v) => v * k);
  const cw = wx1 - wx0, ch = wy1 - wy0;
  useEffect(() => { if (ch > 0 && !preview) onWindowHeight?.(ch); }, [ch, onWindowHeight, preview]);

  // 최신 콜백 (연출 도중 화면이 다시 그려져도 마지막 것을 부르게)
  const cb = useRef({ onPull, onLand, onShake });
  useEffect(() => { cb.current = { onPull, onLand, onShake }; });
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);
  // 상태(뜯긴 쪽지 · 출발점 · 알갱이 색)를 바꾼 뒤, 화면에 그려지고 나서 움직이기 시작 (안 그러면 바뀌기 전 모습으로 잠깐 움직임)
  const [painted, setPainted] = useState(0);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => { const f = pending.current; pending.current = null; f?.(); }, [painted]);
  const afterPaint = (f: () => void) => { pending.current = f; setPainted((n) => n + 1); };

  const { handle, reveal } = spec;
  const pull = useMemo(() => () => {
    if (disabled || preview) return;
    const id = ++run.current;
    const later = (ms: number, f: () => void) => setTimeout(() => { if (run.current === id) f(); }, ms);
    const { knob, jig, card, fly, flip, drop, rise, open } = anim;

    if (handle.motion === "spin") {
      knob.setValue(0);
      Animated.timing(knob, { toValue: 1, duration: 560, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => knob.setValue(0));
    }
    sfx("lever");
    later(200, () => cb.current.onPull?.());

    // 1) 섞기: 종이를 치우고 알갱이가 들썩임 (기계도 덜컹)
    Animated.timing(card, { toValue: 0, duration: 180, useNativeDriver: true }).start();
    setTorn(null);
    setPrize(null);
    cb.current.onShake?.(true);
    jig.setValue(0);
    const loop = Animated.loop(Animated.timing(jig, { toValue: 1, duration: 340, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    const stopShuffle = () => { loop.stop(); jig.setValue(0); cb.current.onShake?.(false); };

    if (reveal.kind === "tear") {
      // 2) 쪽지 하나가 뜯겨 나와 카드 자리로 날아오며 커짐 → 3) 뒤집히며 주제
      later(SHUFFLE, () => {
        stopShuffle();
        const t = Math.floor(Math.random() * reveal.tabs.length);
        const [tx0, ty0, tx1, ty1] = reveal.tabs[t];
        setTorn(t);
        setSrc({ x: ((tx0 + tx1) / 2 - (spec.win[0] + spec.win[2]) / 2) * k, y: ((ty0 + ty1) / 2 - (spec.win[1] + spec.win[3]) / 2) * k, s: (tx1 - tx0) / (spec.win[2] - spec.win[0]), back: t });
        fly.setValue(0);
        flip.setValue(0);
        afterPaint(() => {
          if (run.current !== id) return;
          card.setValue(1);
          sfx("tick");
          Animated.sequence([
            Animated.timing(fly, { toValue: 1, duration: 620, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }),
            Animated.delay(120),
            Animated.timing(flip, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
          ]).start(({ finished }) => { if (finished) sfx("slot_win"); });
          // 뒤집기 시작할 때 주제를 정해 앞면에 미리 적어 둠 (앞면은 반쯤 뒤집힌 뒤에야 보임)
          later(620, () => cb.current.onLand?.());
        });
      });
    } else {
      const DROP = 480, WAIT = 160, RISE = 460, OPEN = 340;
      // 2) 알갱이 하나가 배출구로 떨어지고 → 앞으로 커지며 올라옴 → 3) 반으로 열림
      later(SHUFFLE, () => {
        stopShuffle();
        drop.setValue(0); rise.setValue(0); open.setValue(0);
        setPrize(c.prizes[Math.floor(Math.random() * c.prizes.length)]);
        // 종이는 알갱이 가운데에서 아주 작게 시작 (주제는 알갱이가 올라오는 동안 미리 적어 둠)
        setSrc({ x: 0, y: 0, s: 0.12, back: 0 });
        afterPaint(() => {
          if (run.current !== id) return;
          Animated.sequence([
            Animated.timing(drop, { toValue: 1, duration: DROP, easing: Easing.bounce, useNativeDriver: true }),
            Animated.delay(WAIT),
            Animated.timing(rise, { toValue: 1, duration: RISE, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
            Animated.timing(open, { toValue: 1, duration: OPEN, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          ]).start();
          later(DROP + WAIT, () => { fly.setValue(0); flip.setValue(1); cb.current.onLand?.(); });
          // 4) 열리는 순간 안에서 종이가 튀어나와 펼쳐지며 주제
          later(DROP + WAIT + RISE + 90, () => {
            card.setValue(1);
            Animated.timing(fly, { toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start(({ finished }) => { if (finished) sfx("slot_win"); });
          });
          later(DROP + WAIT + RISE + OPEN + 80, () => setPrize(null));
        });
      });
    }
  }, [disabled, preview, anim, handle.motion, reveal, spec.win, k, c.prizes]);

  useEffect(() => {
    if (!pullRef || preview) return;
    pullRef.current = pull;
    return () => { pullRef.current = null; };
  }, [pullRef, pull, preview]);

  const { knob, jig, card, fly, flip, drop, rise, open } = anim;
  const groups = Array.from({ length: spec.jiggle.groups }, (_, g) => g);
  /** 묶음마다 박자를 엇갈려 흔들기: 0 → +a → 0 → -a → 0 을 g칸씩 밀어서 */
  const wave = (g: number, a: number) => {
    const base = [0, a, 0, -a, 0, a, 0, -a];
    return jig.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: base.slice(g % 4, (g % 4) + 5) });
  };

  // 종이(카드): 출발점에서 날아오며 커지고(fly), 쿠지는 뒤집힘(flip)
  const cardTf = [
    { perspective: 1000 },
    { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [src.x, 0] }) },
    { translateY: fly.interpolate({ inputRange: [0, 1], outputRange: [src.y, 0] }) },
    { scale: fly.interpolate({ inputRange: [0, 1], outputRange: [src.s, 1] }) },
    { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: ["-14deg", "0deg"] }) },
    { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ["180deg", "0deg"] }) },
  ];

  return (
    <View style={{ flex: 1, minHeight: 0, alignItems: "center", justifyContent: "flex-end" }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {k > 0 && (
        <View style={{ width: W, height: H }}>
          <Svg width={W} height={H} viewBox={`0 0 ${spec.w} ${spec.h}`} style={{ position: "absolute" }}>{spec.body(c)}</Svg>

          {/* 섞이는 알갱이 (묶음마다 엇갈려 들썩임) */}
          {groups.map((g) => (
            <Animated.View key={g} pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: W, height: H,
              transform: [{ translateX: wave(g, spec.jiggle.x * k) }, { translateY: wave(g + 1, spec.jiggle.y * k) }] }}>
              <Svg width={W} height={H} viewBox={`0 0 ${spec.w} ${spec.h}`}>{spec.items(c, g, torn)}</Svg>
            </Animated.View>
          ))}
          {spec.front && (
            <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: W, height: H }}>
              <Svg width={W} height={H} viewBox={`0 0 ${spec.w} ${spec.h}`}>{spec.front(c)}</Svg>
            </View>
          )}

          {/* 손잡이 */}
          {handle.box && handle.draw && (() => {
            const [hx0, hy0, hx1, hy1] = handle.box;
            return (
              <Animated.View pointerEvents="none" style={{ position: "absolute", left: hx0 * k, top: hy0 * k, width: (hx1 - hx0) * k, height: (hy1 - hy0) * k,
                transform: [{ rotate: knob.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>
                <Svg width="100%" height="100%" viewBox={`${hx0} ${hy0} ${hx1 - hx0} ${hy1 - hy0}`}>{handle.draw(c)}</Svg>
              </Animated.View>
            );
          })()}

          {/* 배출구로 떨어져 앞으로 커지며 올라와 반으로 열리는 알갱이 */}
          {reveal.kind === "open" && prize && (() => {
            const { cx, cy, r } = reveal.chute;
            const dx = ((spec.win[0] + spec.win[2]) / 2 - cx) * k, dy = ((spec.win[1] + spec.win[3]) / 2 - cy) * k;
            const big = (cw * reveal.grow) / (r * 2 * k);
            const vertical = reveal.split === "vertical";
            const halfTf = (side: "a" | "b") => {
              const dir = side === "a" ? -1 : 1;
              return [
                vertical
                  ? { translateY: open.interpolate({ inputRange: [0, 1], outputRange: [0, dir * r * k * (side === "a" ? 1.1 : 0.6)] }) }
                  : { translateX: open.interpolate({ inputRange: [0, 1], outputRange: [0, dir * r * k * 1.1] }) },
                { rotate: open.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${dir * (vertical ? 30 : 24)}deg`] }) },
              ];
            };
            return (
              <Animated.View pointerEvents="none" style={{
                position: "absolute", left: (cx - r) * k, top: (cy - r) * k, width: r * 2 * k, height: r * 2 * k,
                transform: [
                  { translateX: rise.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
                  { translateY: Animated.add(drop.interpolate({ inputRange: [0, 1], outputRange: [-r * 2.6 * k, 0] }), rise.interpolate({ inputRange: [0, 1], outputRange: [0, dy] })) },
                  { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [1, big] }) },
                  { rotate: drop.interpolate({ inputRange: [0, 1], outputRange: ["-90deg", "0deg"] }) },
                ],
                opacity: open.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0] }),
              }}>
                {(["a", "b"] as const).map((side) => (
                  <Animated.View key={side} style={{ position: "absolute", left: 0, top: 0, width: r * 2 * k, height: r * 2 * k, transform: halfTf(side) }}>
                    <Svg width="100%" height="100%" viewBox={`${cx - r} ${cy - r} ${r * 2} ${r * 2}`}>{reveal.half(c, prize, side)}</Svg>
                  </Animated.View>
                ))}
              </Animated.View>
            );
          })()}

          {/* 주제가 적힌 종이 (쉴 때는 제자리, 뽑을 때는 날아와 펼쳐짐) */}
          {!preview && (
            <Animated.View pointerEvents="none" style={{ position: "absolute", left: wx0, top: wy0, width: cw, height: ch, opacity: card, transform: cardTf }}>
              {/* 뒷면 (쿠지 쪽지의 뒷면) */}
              {reveal.kind === "tear" && (
                <Animated.View style={{ position: "absolute", left: 0, top: 0, width: cw, height: ch, opacity: flip.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0] }) }}>
                  <Svg width="100%" height="100%" viewBox={`${spec.win[0]} ${spec.win[1]} ${spec.win[2] - spec.win[0]} ${spec.win[3] - spec.win[1]}`}>{reveal.back(c, src.back)}</Svg>
                </Animated.View>
              )}
              {/* 앞면: 주제 */}
              <Animated.View style={{
                position: "absolute", left: 0, top: 0, width: cw, height: ch, borderRadius: 12 * k, backgroundColor: c.window,
                borderWidth: Math.max(1.5, 3 * k), borderColor: c.windowEdge, justifyContent: "center", alignItems: "center", paddingHorizontal: 10, overflow: "hidden",
                boxShadow: "0px 4px 10px rgba(0, 0, 0, 0.18)",
                opacity: flip.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [0, 0, 1, 1] }),
              }}>
                <ColorPatch.Provider value={WINDOW_PATCH}>{children}</ColorPatch.Provider>
              </Animated.View>
            </Animated.View>
          )}

          {!preview && (
            <Pressable
              onPress={() => { if (!disabled) { tap(); pull(); } }}
              accessibilityRole="button" accessibilityLabel={handle.label} accessibilityState={{ disabled }} hitSlop={8}
              style={{ position: "absolute", left: handle.hit[0] * k, top: handle.hit[1] * k, width: (handle.hit[2] - handle.hit[0]) * k, height: (handle.hit[3] - handle.hit[1]) * k }}
            />
          )}
        </View>
      )}
    </View>
  );
}
