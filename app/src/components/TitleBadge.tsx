import { useEffect, useState } from "react";
import { Animated, Easing, Image, View, type ImageSourcePropType } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, RadialGradient, Stop } from "react-native-svg";
import type { TitleDef, TitleRarity } from "@/lib/skins";
import type { Colors } from "@/theme";

/**
 * 칭호 엠블럼 (글자 없음): 칭호마다 그림 한 장 + 등급별 움직이는 빛.
 *  - 희귀: 빛 번짐 / 영웅: + 반짝이 / 전설 · 신화: + 도는 빛살 · 빛줄기
 * dim이면 아직 못 받은 칭호(회색 그림, 효과 없음). 엠블럼 높이 ≈ size × 4.2.
 */
export const RARITY_LABEL: Record<TitleRarity, string> = { rare: "희귀", epic: "영웅", legendary: "전설", mythic: "신화" };

interface Look {
  /** 등급 꼬리표 색 [바탕, 아래 두께] */
  tag: [string, string];
  glow: string;
  /** 그림 속 육각판 가운데 높이 (160 × 140 칸): 전설은 위에 왕관이 있어 조금 아래 */
  cy: number;
  /** 도는 빛살 · 지나가는 빛줄기 */
  shine: boolean;
  sparkle: boolean;
}

const LOOKS: Record<TitleRarity, Look> = {
  rare: { tag: ["#2b8ee6", "#123f8c"], glow: "#4fb0ff", cy: 70, shine: false, sparkle: false },
  epic: { tag: ["#9b4ff0", "#4c1793"], glow: "#b56dff", cy: 70, shine: false, sparkle: true },
  legendary: { tag: ["#e23f2c", "#7d140e"], glow: "#ffb23a", cy: 83, shine: true, sparkle: true },
  mythic: { tag: ["#4b23b8", "#14093d"], glow: "#c98cff", cy: 70, shine: true, sparkle: true },
};

/** 칭호별 엠블럼 그림 [받은 것, 아직 못 받은 것(회색)] (1024 × 896 원본과 같은 비율) */
const ART: Record<string, [ImageSourcePropType, ImageSourcePropType]> = {
  "t-streak7": [require("../../assets/titles/streak7.webp"), require("../../assets/titles/streak7-dim.webp")],
  "t-streak30": [require("../../assets/titles/streak30.webp"), require("../../assets/titles/streak30-dim.webp")],
  "t-streak100": [require("../../assets/titles/streak100.webp"), require("../../assets/titles/streak100-dim.webp")],
  "t-perfect": [require("../../assets/titles/perfect.webp"), require("../../assets/titles/perfect-dim.webp")],
  "t-explorer": [require("../../assets/titles/explorer.webp"), require("../../assets/titles/explorer-dim.webp")],
  "t-battle": [require("../../assets/titles/battle.webp"), require("../../assets/titles/battle-dim.webp")],
  "t-engineer": [require("../../assets/titles/engineer.webp"), require("../../assets/titles/engineer-dim.webp")],
  "t-year": [require("../../assets/titles/year.webp"), require("../../assets/titles/year-dim.webp")],
  "t-max": [require("../../assets/titles/max.webp"), require("../../assets/titles/max-dim.webp")],
  "t-flawless": [require("../../assets/titles/flawless.webp"), require("../../assets/titles/flawless-dim.webp")],
  "t-grand": [require("../../assets/titles/grand.webp"), require("../../assets/titles/grand-dim.webp")],
  "t-ten": [require("../../assets/titles/ten.webp"), require("../../assets/titles/ten-dim.webp")],
  "t-pass": [require("../../assets/titles/pass.webp"), require("../../assets/titles/pass-dim.webp")],
};

/** 칭호 화면 위쪽 등급 꼬리표 색 */
export function rarityColors(_c: Colors, rarity: TitleRarity) {
  const l = LOOKS[rarity];
  return { bg: l.tag[0], edge: l.tag[1], ink: "#ffffff" };
}

// 그림 좌표: 160 × 140 칸, 육각판 가로 가운데 · 안쪽 판 반지름
const CX = 80, RI = 38;

function Twinkle({ x, y, s, delay, color }: { x: number; y: number; s: number; delay: number; color: string }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(v, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay(1600 - delay),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v, delay]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: x - s, top: y - s, opacity: v, transform: [{ scale }] }}>
      <Svg width={s * 2} height={s * 2} viewBox="-10 -10 20 20">
        <Path d="M0 -10 Q1.5 -1.5 10 0 Q1.5 1.5 0 10 Q-1.5 1.5 -10 0 Q-1.5 -1.5 0 -10Z" fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function TitleBadge({ t, size = 13, dim }: { t: TitleDef; size?: number; dim?: boolean }) {
  const look = LOOKS[t.rarity];
  const CY = look.cy;
  const shine = look.shine && !dim;
  const H = Math.round(size * 4.2);
  const W = Math.round((H * 160) / 140);
  const k = H / 140; // 그림 좌표 → 화면 px
  const uid = `${t.id}-${dim ? "d" : "a"}`;

  // 뒤쪽 빛 번짐 숨쉬기 · 빛살 회전 · 빛줄기
  const [pulse] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const [sweep] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (dim) return;
    const loops = [
      Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])),
      ...(shine ? [Animated.loop(Animated.timing(spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true }))] : []),
      ...(shine ? [Animated.loop(Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(2600),
        Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]))] : []),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dim, shine, pulse, spin, sweep]);

  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const faceW = RI * 2 * k;
  const tx = sweep.interpolate({ inputRange: [0, 1], outputRange: [-faceW, faceW * 1.3] });

  return (
    <View style={{ width: W, height: H, alignSelf: "center" }} accessibilityLabel={`${RARITY_LABEL[t.rarity]} 칭호 ${t.name}`}>
      {/* 뒤쪽 빛 번짐 */}
      {!dim && <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: W, height: H, opacity: glowOpacity, transform: [{ scale: glowScale }] }}>
        <Svg width={W} height={H} viewBox="0 0 160 140">
          <Defs>
            <RadialGradient id={`aura-${uid}`} cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor={look.glow} stopOpacity={0.75} /><Stop offset="0.55" stopColor={look.glow} stopOpacity={0.28} /><Stop offset="1" stopColor={look.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={CX} cy={70} r={68} fill={`url(#aura-${uid})`} />
        </Svg>
      </Animated.View>}

      {/* 전설 · 신화: 천천히 도는 빛살 */}
      {shine && (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: (CX - 70) * k, top: (CY - 70) * k, width: 140 * k, height: 140 * k, transform: [{ rotate }] }}>
          <Svg width={140 * k} height={140 * k} viewBox="-70 -70 140 140">
            <Defs>
              <RadialGradient id={`ray-${uid}`} cx="0.5" cy="0.5" r="0.5">
                <Stop offset="0.3" stopColor="#ffffff" stopOpacity={0.55} /><Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {Array.from({ length: 12 }, (_, i) => (
              <Polygon key={i} points="0,0 -5,-68 5,-68" fill={`url(#ray-${uid})`} transform={`rotate(${i * 30})`} />
            ))}
          </Svg>
        </Animated.View>
      )}

      {ART[t.id] && <Image source={ART[t.id][dim ? 1 : 0]} style={{ position: "absolute", width: W, height: H }} resizeMode="contain" fadeDuration={0} />}

      {/* 빛줄기: 보석 판 위를 지나감 */}
      {shine && (
        <View pointerEvents="none" style={{ position: "absolute", left: (CX - RI * 0.86) * k, top: (CY - RI * 0.86) * k, width: RI * 1.72 * k, height: RI * 1.72 * k, overflow: "hidden", borderRadius: RI * k }}>
          <Animated.View style={{ position: "absolute", top: -faceW * 0.4, width: faceW * 0.32, height: faceW * 1.8, transform: [{ translateX: tx }, { rotate: "24deg" }] }}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id={`sh-${uid}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#ffffff" stopOpacity={0} /><Stop offset="0.5" stopColor="#ffffff" stopOpacity={0.55} /><Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path d={`M0 0 H${faceW * 0.32} V${faceW * 1.8} H0 Z`} fill={`url(#sh-${uid})`} />
            </Svg>
          </Animated.View>
        </View>
      )}

      {/* 반짝이 */}
      {look.sparkle && !dim && (
        <>
          <Twinkle x={W * 0.18} y={H * 0.2} s={H * 0.075} delay={0} color="#fffbe0" />
          <Twinkle x={W * 0.84} y={H * 0.28} s={H * 0.06} delay={520} color="#ffffff" />
          <Twinkle x={W * 0.74} y={H * 0.86} s={H * 0.065} delay={1000} color="#fffbe0" />
        </>
      )}
    </View>
  );
}
