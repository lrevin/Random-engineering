import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Image, PanResponder, Text, View } from "react-native";
import { useThemes } from "@/lib/skins";
import { sfx } from "@/lib/sfx";
import { ColorPatch, radius, shadow, useColors } from "@/theme";
import { paletteFor } from "@/themes";
import { FONT, tap } from "./ui";

const ROD = 70;
/** 레버를 끝까지 당겼을 때 막대 길이 / 이만큼 넘게 당기고 놓으면 뽑기 */
const ROD_MIN = 12;
const PULL_AT = 0.6;
const LEVER_W = 36;

/**
 * 테마별 슬롯머신 그림 (그림 파일 한 장에 몸통 · 불빛 · 창틀 · 레버가 다 그려져 있음).
 * win = 그림 속 릴 창 자리, lever = 그림 속 레버 자리 (그림 픽셀 기준 [왼, 위, 오른, 아래]).
 * 여기에 없는 테마는 기존처럼 코드로 그린 슬롯머신.
 */
/** bodyCx = 레버를 뺀 몸통의 가로 가운데 (기계는 이 점이 칸 가운데에 오게 놓임) */
type Piece = { img: number; x: number; y: number; w: number; h: number };
/** img = 레버 손잡이 · 막대를 지운 몸통 그림, parts = 원본에서 잘라 낸 손잡이 · 막대 조각, pullTravel = 레버를 끝까지 내리는 거리 */
type SlotSkin = { img: number; w: number; h: number; bodyCx: number; win: [number, number, number, number]; lever: [number, number, number, number];
  parts: { knob: Piece; shaft: Piece }; pullTravel: number;
  /** 릴 창 앞에 덮는 유리 그림이 놓일 자리 (창틀 안쪽 크림색 판 전체, [왼, 위, 오른, 아래]) */
  glass: [number, number, number, number] };
/** 릴 창을 덮는 유리 (가장자리 반사 · 빛 번짐만 있고 가운데는 투명). 모든 테마 슬롯머신에 같이 씀 */
const GLASS_IMG = require("../../assets/slot/glass.webp");
/** 모든 테마가 같은 기계 그림을 쓰고 몸통 색만 다름 (scripts/slot_recolor.py 로 노을 피치 그림을 테마 색으로 칠함). 손잡이 · 막대는 공용 */
const LEVER_PARTS = {
  knob: { img: require("../../assets/slot/sunset-knob.png"), x: 880, y: 285, w: 126, h: 138 },
  shaft: { img: require("../../assets/slot/sunset-shaft.png"), x: 918, y: 420, w: 46, h: 166 },
};
const BODY_IMG: Record<string, number> = {
  sunset: require("../../assets/slot/sunset-body.webp"), classic: require("../../assets/slot/classic-body.webp"),
  aurora: require("../../assets/slot/aurora-body.webp"), honey: require("../../assets/slot/honey-body.webp"),
  midnight: require("../../assets/slot/midnight-body.webp"), matcha: require("../../assets/slot/matcha-body.webp"),
  obsidian: require("../../assets/slot/obsidian-body.webp"), prism: require("../../assets/slot/prism-body.webp"),
  eclipse: require("../../assets/slot/eclipse-body.webp"), ocean: require("../../assets/slot/ocean-body.webp"),
  mocha: require("../../assets/slot/mocha-body.webp"), vermilion: require("../../assets/slot/vermilion-body.webp"),
};
const SLOT_SKINS: Record<string, SlotSkin> = Object.fromEntries(Object.entries(BODY_IMG).map(([id, img]) => [id, {
  img, w: 1010, h: 1114, bodyCx: 445, win: [100, 168, 785, 885], lever: [845, 289, 1005, 659], parts: LEVER_PARTS, pullTravel: 120, glass: [70, 150, 815, 903],
} satisfies SlotSkin]));
/** 창은 늘 크림색이라, 어두운 테마에서도 창 안 글자 · 배지는 밝은 테마 색으로 */
const LIGHT = paletteFor("classic", "light");
export const WINDOW_PATCH = { ink: LIGHT.ink, ink2: LIGHT.ink2, muted: LIGHT.muted, chip: LIGHT.chip, line: LIGHT.line, line2: LIGHT.line2, paper: LIGHT.paper, slotWindow: LIGHT.slotWindow };

/** 로고와 같은 슬롯머신 틀: 불빛 3개 + 릴 창 + 당첨선 + 레버(당기면 onPull) */
export function Slot({ children, spinning, onPull, disabled, fill, compact, onWindowHeight, pullRef }: {
  children: ReactNode; spinning?: boolean; onPull?: () => void; disabled?: boolean;
  /** 화면의 '주제 뽑기' 같은 버튼이 레버를 대신 당길 때 부르는 함수를 여기에 넣어 줌 (레버를 톡 누른 것과 같은 동작) */
  pullRef?: { current: (() => void) | null };
  /** 세로가 짧은 폰: 레버를 작게 그려 슬롯머신 높이를 넘지 않게 */
  compact?: boolean;
  /** true면 부모의 남는 높이를 모두 채우고, 좁으면 릴 창이 줄어듦 (홈 한 화면 맞춤용) */
  fill?: boolean;
  /** 릴 창의 실제 높이를 알려 줌 (창 안에 몇 줄까지 넣을지 정할 때) */
  onWindowHeight?: (h: number) => void;
}) {
  const c = useColors();
  // 색은 앱 테마를 따름 (테마에 그라데이션이 있으면 몸통에 깔림)
  const body = c.slot;
  const edge = c.slotEdge;
  const leverColor = c.lever;
  const knob = c.accent;
  const knobDeep = c.accentDeep;
  const pointer = c.gold;
  const [blink] = useState(() => new Animated.Value(0));
  const [rod] = useState(() => new Animated.Value(ROD));

  useEffect(() => {
    if (!spinning) {
      blink.stopAnimation();
      blink.setValue(0);
      return;
    }
    blink.setValue(1);
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(blink, { toValue: 2, duration: 160, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(blink, { toValue: 1, duration: 160, easing: Easing.linear, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [spinning, blink]);

  // 끝까지 내렸다가 튕기듯 올라오며 뽑기 (버튼처럼 톡 눌렀을 때 · 손을 놓았을 때)
  const release = (from?: number) => {
    const travel = ROD - ROD_MIN;
    Animated.sequence([
      Animated.timing(rod, { toValue: ROD_MIN, duration: from === undefined ? 150 : 70, easing: Easing.in(Easing.quad), useNativeDriver: false }),
      Animated.spring(rod, { toValue: ROD, friction: 3.5, tension: 120, useNativeDriver: false }),
    ]).start();
    sfx("lever");
    setTimeout(() => onPull?.(), from === undefined ? 150 : Math.max(0, 70 * (1 - from / travel)));
  };
  const pull = () => {
    if (disabled) return;
    tap();
    release();
  };

  const { active } = useThemes();
  const skin = SLOT_SKINS[active.id];
  // 버튼으로 뽑을 때도 그려진 레버가 내려갔다 올라오게 (그림 슬롯머신은 SkinnedSlot이 따로 연결)
  useEffect(() => {
    if (!pullRef || skin) return;
    pullRef.current = () => { if (!disabled) release(); };
    return () => { pullRef.current = null; };
  });

  // 손가락을 따라 레버가 내려옴
  const pan = leverPan(rod, { disabled, pull, release });

  if (skin) return <Shaker spinning={spinning} fill><SkinnedSlot skin={skin} disabled={disabled} onPull={onPull} onWindowHeight={onWindowHeight} pullRef={pullRef}>{children}</SkinnedSlot></Shaker>;

  const lights = [c.gold, c.accent, c.gold];
  const triangle = (side: "left" | "right") => (
    <View style={{
      position: "absolute", top: "50%", marginTop: -8, [side]: 0, width: 0, height: 0,
      borderTopWidth: 8, borderBottomWidth: 8, borderTopColor: "transparent", borderBottomColor: "transparent",
      [side === "left" ? "borderLeftWidth" : "borderRightWidth"]: 11,
      [side === "left" ? "borderLeftColor" : "borderRightColor"]: pointer,
    }} />
  );

  return (
    <Shaker spinning={spinning} fill={fill}>
    <View style={{ flexDirection: "row", alignItems: fill ? "stretch" : "center", ...(fill ? { flex: 1, minHeight: 0 } : null) }}>
      {/* 레버와 같은 폭의 빈칸: 몸체(글자)가 화면 가운데에 오게 */}
      <View style={{ width: LEVER_W }} />
      <View style={{
        flex: 1, minHeight: 0, backgroundColor: body, ...(c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null), borderRadius: radius.lg + 4, padding: 10, paddingTop: 9, gap: 8,
        borderBottomWidth: 6, borderBottomColor: edge, ...shadow(c, 3),
      }}>
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 10 }}>
          {lights.map((col, i) => (
            <Animated.View
              key={i}
              style={{
                width: 11, height: 11, borderRadius: 6, backgroundColor: col,
                // 0 = 멈춤(모두 켜짐), 1↔2 = 번갈아 깜빡임
                opacity: blink.interpolate({ inputRange: [0, 1, 2], outputRange: i === 1 ? [1, 1, 0.25] : [1, 0.25, 1] }),
              }}
            />
          ))}
        </View>
        <View onLayout={onWindowHeight ? (e) => onWindowHeight(e.nativeEvent.layout.height) : undefined} style={{ backgroundColor: c.slotWindow, borderRadius: radius.lg - 4, ...(fill ? { flex: 1, minHeight: 0 } : { minHeight: 270 }), justifyContent: "center", alignItems: "center", paddingVertical: compact ? 6 : 14, paddingHorizontal: 20, overflow: "hidden", boxShadow: "inset 0px 6px 10px rgba(0, 0, 0, 0.18)" }}>
          {children}
          {triangle("left")}
          {triangle("right")}
        </View>
        <View style={{ alignSelf: "center", width: 64, height: 6, borderRadius: 3, backgroundColor: edge }} />
      </View>

      <View
        {...pan.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel="레버 당겨서 주제 뽑기"
        accessibilityHint="아래로 끌어내리거나 눌러서 뽑아요"
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: "activate" }]}
        onAccessibilityAction={pull}
        hitSlop={10}
        style={{ width: LEVER_W, height: 140, alignSelf: "center", justifyContent: "flex-end", paddingBottom: 26, opacity: disabled ? 0.5 : 1, transform: [{ scale: compact ? 0.72 : 1 }], marginVertical: compact ? -20 : 0 }}
      >
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: knob, marginLeft: 6, borderBottomWidth: 3, borderBottomColor: knobDeep, ...shadow(c, 1) }} />
        <Animated.View style={{ width: 7, height: rod, backgroundColor: leverColor, marginLeft: 17 }} />
        <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
          <View style={{ width: 10, height: 28, borderRadius: 5, backgroundColor: leverColor, marginTop: -11 }} />
          <View style={{ width: 14, height: 7, backgroundColor: leverColor }} />
        </View>
      </View>
    </View>
    </Shaker>
  );
}

/**
 * 그림 파일 슬롯머신: 주어진 칸 안에 그림을 비율 그대로 꽉 맞추고, 그림 속 릴 창 자리에 내용을 올림.
 * 그림 속 레버를 누르면 기계가 살짝 흔들리며 뽑기.
 */
function SkinnedSlot({ skin, children, disabled, onPull, onWindowHeight, pullRef }: {
  skin: SlotSkin; children: ReactNode; disabled?: boolean; onPull?: () => void; onWindowHeight?: (h: number) => void;
  pullRef?: { current: (() => void) | null };
}) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  /** 레버를 끌어내린 거리 (그림 픽셀 단위, 0 ~ skin.pullTravel) */
  const [down] = useState(() => new Animated.Value(0));
  // 몸통 가운데를 칸 가운데에 두므로, 가운데에서 더 먼 쪽(레버 쪽) 폭의 두 배가 칸에 들어가야 함
  const half = Math.max(skin.bodyCx, skin.w - skin.bodyCx);
  const k = box.w ? Math.min(box.w / (half * 2), box.h / skin.h) : 0;
  const W = skin.w * k, H = skin.h * k;
  const [wx0, wy0, wx1, wy1] = skin.win.map((v) => v * k);
  const [lx0, ly0, lx1, ly1] = skin.lever.map((v) => v * k);
  const winH = wy1 - wy0;
  useEffect(() => { if (winH > 0) onWindowHeight?.(winH); }, [winH, onWindowHeight]);
  const travel = skin.pullTravel;

  // 레버 끌어내리기: 손가락을 따라 손잡이가 내려오고, 60% 넘게 내린 채 놓으면 뽑기. 톡 누르면 끝까지 당겼다 튕겨 올라옴
  const { pan, pullNow } = useMemo(() => {
    const back = () => Animated.spring(down, { toValue: 0, friction: 3.5, tension: 120, useNativeDriver: false }).start();
    const fire = (delay: number) => { sfx("lever"); setTimeout(() => onPull?.(), delay); };
    /** 끝까지 당겼다 튕겨 올라오며 뽑기 (레버를 톡 눌렀을 때 · 버튼으로 뽑을 때) */
    const pullNow = () => {
      down.stopAnimation();
      Animated.timing(down, { toValue: travel, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(back);
      fire(150);
    };
    const st = { passed: false };
    const pan = PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => { down.stopAnimation(); st.passed = false; },
      onPanResponderMove: (_, g) => {
        const d = Math.min(travel, Math.max(0, g.dy / (k || 1)));
        down.setValue(d);
        if (!st.passed && d >= travel * PULL_AT) { st.passed = true; tap(); }
        else if (st.passed && d < travel * PULL_AT) st.passed = false;
      },
      onPanResponderRelease: (_, g) => {
        const d = Math.min(travel, Math.max(0, g.dy / (k || 1)));
        if (Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6) { tap(); pullNow(); } else if (d >= travel * PULL_AT) { back(); fire(60); }
        else back();
      },
      onPanResponderTerminate: back,
    });
    return { pan, pullNow };
  }, [down, disabled, k, travel, onPull]);

  useEffect(() => {
    if (!pullRef) return;
    pullRef.current = () => { if (!disabled) pullNow(); };
    return () => { pullRef.current = null; };
  }, [pullRef, pullNow, disabled]);

  const { knob, shaft } = skin.parts;
  return (
    <View style={{ flex: 1, minHeight: 0, alignItems: "center", justifyContent: "flex-end" }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {k > 0 && (
        <View style={{ width: W, height: H, transform: [{ translateX: W / 2 - skin.bodyCx * k }] }}>
          {/* 몸통 (레버 손잡이 · 막대를 지운 그림) */}
          <Image source={skin.img} style={{ position: "absolute", left: 0, top: 0, width: W, height: H }} resizeMode="stretch" accessibilityIgnoresInvertColors />
          {/* 레버 막대: 위쪽 끝이 손잡이를 따라 내려오며 짧아짐 */}
          <Animated.Image source={shaft.img} resizeMode="stretch" style={{ position: "absolute", left: shaft.x * k, width: shaft.w * k,
            top: Animated.multiply(Animated.add(down, shaft.y), k), height: Animated.multiply(Animated.subtract(shaft.h, down), k) }} />
          {/* 레버 손잡이 */}
          <Animated.Image source={knob.img} resizeMode="stretch" style={{ position: "absolute", left: knob.x * k, top: knob.y * k, width: knob.w * k, height: knob.h * k,
            transform: [{ translateY: Animated.multiply(down, k) }] }} />
          <View style={{ position: "absolute", left: wx0, top: wy0, width: wx1 - wx0, height: winH, justifyContent: "center", alignItems: "center", paddingHorizontal: 14, overflow: "hidden" }}>
            <ColorPatch.Provider value={WINDOW_PATCH}>{children}</ColorPatch.Provider>
          </View>
          {/* 유리: 뽑히는 주제 위를 늘 덮고 있는 기계의 일부 (손가락 입력은 그대로 통과) */}
          <View pointerEvents="none" style={{ position: "absolute", left: skin.glass[0] * k, top: skin.glass[1] * k, width: (skin.glass[2] - skin.glass[0]) * k, height: (skin.glass[3] - skin.glass[1]) * k }}>
            <Image source={GLASS_IMG} resizeMode="stretch" accessibilityIgnoresInvertColors style={{ width: "100%", height: "100%" }} />
          </View>
          <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel="레버 당겨서 주제 뽑기" accessibilityHint="아래로 끌어내리거나 눌러서 뽑아요"
            accessibilityState={{ disabled }} hitSlop={10}
            style={{ position: "absolute", left: lx0, top: ly0, width: lx1 - lx0, height: ly1 - ly0, opacity: disabled ? 0.6 : 1 }} />
        </View>
      )}
    </View>
  );
}

/**
 * 만화식 덜컹 연출: 도는 동안 기계가 좌우로 두구두구 떨며 살짝 들썩이고,
 * 멈추는 순간 바닥에 쿵 내려앉으며 납작해졌다가(찌그러짐) 튕겨 제 모양으로 돌아옴.
 */
export function Shaker({ spinning, fill, children }: { spinning?: boolean; fill?: boolean; children: ReactNode }) {
  const [shake] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [squash] = useState(() => new Animated.Value(0));
  // 한 번이라도 돌았는지 (처음 화면이 뜰 때는 착지 연출을 하지 않음)
  const was = useRef(false);
  useEffect(() => {
    if (spinning) {
      was.current = true;
      lift.stopAnimation();
      Animated.timing(lift, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      const loop = Animated.loop(Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 45, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 90, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 45, easing: Easing.linear, useNativeDriver: true }),
      ]));
      loop.start();
      return () => loop.stop();
    }
    if (!was.current) return;
    // 딱! 착지: 들썩임을 순식간에 내리고, 납작 → 튕김
    shake.stopAnimation();
    shake.setValue(0);
    squash.setValue(0);
    Animated.sequence([
      Animated.timing(lift, { toValue: 0, duration: 70, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(squash, { toValue: 1, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(squash, { toValue: 0, friction: 3.2, tension: 220, useNativeDriver: true }),
    ]).start();
  }, [spinning, shake, lift, squash]);
  return (
    <View style={fill ? { flex: 1, minHeight: 0 } : undefined}>
      <Animated.View style={{
        flex: 1, minHeight: 0,
        transformOrigin: "bottom",
        transform: [
          { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-5, 5] }) },
          { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
          { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ["-1.6deg", "1.6deg"] }) },
          { scaleX: squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.96, 1, 1.07] }) },
          { scaleY: squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.05, 1, 0.9] }) },
        ],
      }}>
        {children}
      </Animated.View>
      {/* 먼지바람: 기계와 함께 흔들리지 않게 바닥에 따로 */}
      <Dust spinning={spinning} />
    </View>
  );
}

/** 먼지 구름 그림 (먼지 에셋에서 잘라 만든 2가지 모양): 뭉게 머리 · 둥근 덩이 */
const DUST_IMG = {
  puff: { src: require("../../assets/slot/dust-puff.webp"), ratio: 389 / 640 },
  lump: { src: require("../../assets/slot/dust-lump.webp"), ratio: 336 / 533 },
} as const;

/** 먼지 구름의 가장 진한 불투명도 (반투명한 회색 먼지로 은은하게) */
const DUST_ALPHA = 0.6;

/** x = 기계 칸 가운데에서 떨어진 정도(칸 폭 비율), y = 바닥에서 띄운 높이, s = 폭(칸 폭 비율), flip = 좌우 뒤집기, d = 일렁임 시작 지연 */
const PUFFS: { img: keyof typeof DUST_IMG; x: number; y: number; s: number; flip?: boolean; d: number }[] = [
  // 슬롯머신 바로 밑에서만: 뒷줄 조금 위로 크게, 앞줄 바닥에 작게 (양옆으로 길게 빠지는 먼지는 없음)
  { img: "puff", x: -0.18, y: 10, s: 0.3, d: 320 },
  { img: "lump", x: 0.16, y: 8, s: 0.32, flip: true, d: 140 },
  { img: "lump", x: -0.26, y: -6, s: 0.24, d: 0 },
  { img: "puff", x: -0.04, y: -4, s: 0.3, d: 260 },
  { img: "lump", x: 0.12, y: -8, s: 0.26, flip: true, d: 120 },
  { img: "puff", x: 0.27, y: -6, s: 0.22, flip: true, d: 380 },
];

/**
 * 만화식 먼지바람: 기계가 도는 동안 발밑에서 뭉게뭉게 피어오르고(구름이 부풀었다 줄며 좌우로 일렁임),
 * 주제가 뽑혀 멈추면 바깥쪽으로 사아악 퍼지며 걷힘.
 */
function Dust({ spinning }: { spinning?: boolean }) {
  const [on] = useState(() => new Animated.Value(0));
  const [clear] = useState(() => new Animated.Value(0));
  const [waves] = useState(() => PUFFS.map(() => new Animated.Value(0)));
  const [w, setW] = useState(0);
  useEffect(() => {
    if (spinning) {
      clear.setValue(0);
      Animated.timing(on, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      const loops = waves.map((v, i) => Animated.loop(Animated.sequence([
        Animated.delay(PUFFS[i].d),
        Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])));
      loops.forEach((l) => l.start());
      return () => loops.forEach((l) => l.stop());
    }
    // 걷힘: 옆으로 쓸려 나가며 흐려짐
    Animated.parallel([
      Animated.timing(clear, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(on, { toValue: 0, duration: 650, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [spinning, on, clear, waves]);
  return (
    <View pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{ position: "absolute", left: 0, right: 0, bottom: -14, height: 130 }}>
      {w > 0 && PUFFS.map((p, i) => {
        const v = waves[i];
        const out = p.x < 0 ? -1 : 1;
        const pw = p.s * w, ph = pw * DUST_IMG[p.img].ratio;
        return (
          <Animated.View key={i} style={{
            position: "absolute", bottom: p.y, left: w / 2 + p.x * w - pw / 2, width: pw, height: ph,
            opacity: on.interpolate({ inputRange: [0, 1], outputRange: [0, DUST_ALPHA] }), transformOrigin: "bottom",
            transform: [
              { translateX: Animated.add(v.interpolate({ inputRange: [0, 1], outputRange: [0, out * 6] }), clear.interpolate({ inputRange: [0, 1], outputRange: [0, out * (40 + Math.abs(p.x) * 80)] })) },
              { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
              { scale: Animated.add(v.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1.06] }), clear.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] })) },
              { scaleX: p.flip ? -1 : 1 },
            ],
          }}>
            <Image source={DUST_IMG[p.img].src} style={{ width: "100%", height: "100%" }} resizeMode="stretch" accessibilityIgnoresInvertColors />
          </Animated.View>
        );
      })}
    </View>
  );
}

/** 레버 끌어내리기: 막대 길이 = ROD - 끌어내린 거리. 뽑히는 지점을 넘으면 딸깍, 넘긴 채 놓으면 뽑기 */
function leverPan(rod: Animated.Value, h: { disabled?: boolean; pull: () => void; release: (from: number) => void }) {
  const travel = ROD - ROD_MIN;
  const springBack = () => Animated.spring(rod, { toValue: ROD, friction: 5, useNativeDriver: false }).start();
  let passed = false;
  return PanResponder.create({
    onStartShouldSetPanResponder: () => !h.disabled,
    onMoveShouldSetPanResponder: () => !h.disabled,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { rod.stopAnimation(); passed = false; },
    onPanResponderMove: (_, g) => {
      const d = Math.min(travel, Math.max(0, g.dy));
      rod.setValue(ROD - d);
      if (!passed && d >= travel * PULL_AT) { passed = true; tap(); }
      else if (passed && d < travel * PULL_AT) passed = false;
    },
    onPanResponderRelease: (_, g) => {
      const d = Math.min(travel, Math.max(0, g.dy));
      if (Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6) return h.pull(); // 그냥 톡 누름
      if (d >= travel * PULL_AT) h.release(d);
      else springBack();
    },
    onPanResponderTerminate: springBack,
  });
}

const ITEM_H = 76;

/**
 * 진짜 슬롯머신처럼 주제 이름들이 위에서 아래로 굴러가다 마지막 하나(names[0])가 당첨선에 멈춤.
 * 릴 창 안에 꽉 차게 겹쳐 그리며, 돌 때마다 key를 바꿔 새로 만듦.
 */
export function SlotReel({ names, duration = 2300, onDone }: { names: string[]; duration?: number; onDone: () => void }) {
  const c = useColors();
  const [h, setH] = useState(0);
  const [y] = useState(() => new Animated.Value(0));

  // 창의 위아래가 비어 보이지 않게 앞뒤로 채움 이름을 붙임 (당첨 이름은 위아래로 다른 이름에 둘러싸여 가운데에 멈춤)
  const pad = Math.ceil(h / ITEM_H / 2) + 1;
  const [items] = useState(() => {
    const fill = (n: number, from: number) => Array.from({ length: n }, (_, i) => names[1 + ((from + i) % Math.max(1, names.length - 1))] ?? names[0]);
    return { before: fill(8, 5), after: fill(8, 11) };
  });
  const list = [...items.before.slice(0, pad), ...names, ...items.after.slice(0, pad)];
  // 맨 아래(names 끝)에서 시작해 당첨 이름(names[0])이 가운데 오도록 아래로 내려옴
  const center = (h - ITEM_H) / 2 - pad * ITEM_H;
  const startY = center - (names.length - 1) * ITEM_H;

  useEffect(() => {
    if (!h) return;
    y.setValue(startY);
    const ease = Easing.bezier(0.12, 0.7, 0.3, 1);
    // 진짜 슬롯머신처럼 릴이 드르르르 돌다가 철컥 멈추는 소리 (애니메이션과 같은 2.3초 감속 곡선으로 만든 파일)
    sfx("slot_spin");
    const anim = Animated.sequence([
      Animated.timing(y, { toValue: center + 16, duration, easing: ease, useNativeDriver: true }),
      Animated.spring(y, { toValue: center, friction: 5, tension: 160, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => {
      if (!finished) return;
      sfx("slot_win");
      onDone();
    });
    return () => { anim.stop(); };
    // 한 번만 돌림 (돌 때마다 부모가 key를 바꿔 새로 만듦)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h]);

  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      {h > 0 && (
        <Animated.View style={{ position: "absolute", left: 0, right: 0, top: 0, transform: [{ translateY: y }] }}>
          {list.map((n, i) => (
            <View key={i} style={{ height: ITEM_H, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 }}>
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontFamily: FONT.bold, fontSize: 30, color: c.ink, letterSpacing: -0.8 }}>{n}</Text>
            </View>
          ))}
        </Animated.View>
      )}
      {/* 원통처럼 보이게 위아래를 어둡게 */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: "34%", backgroundColor: c.slot, opacity: 0.22 }} />
      <View pointerEvents="none" style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "34%", backgroundColor: c.slot, opacity: 0.22 }} />
      {/* 당첨선 */}
      <View pointerEvents="none" style={{ position: "absolute", left: 14, right: 14, top: "50%", marginTop: -ITEM_H / 2, height: ITEM_H, borderTopWidth: 2, borderBottomWidth: 2, borderColor: c.gold, opacity: 0.7 }} />
    </View>
  );
}

/** 상점 미리 보기용: 지금 테마의 그림 슬롯머신을 누를 수 없게, 창은 비운 채로 */
export function SlotPreview() {
  const { active } = useThemes();
  const skin = SLOT_SKINS[active.id] ?? SLOT_SKINS.classic;
  return <SkinnedSlot skin={skin} disabled>{null}</SkinnedSlot>;
}
