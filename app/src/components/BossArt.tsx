import { Image, View } from "react-native";

/**
 * 오답 보스: 악마가 된 슬롯머신 (배경을 지운 그림 파일).
 * mood: idle(기본) · laugh(보스가 내 체력을 깎을 때) · hit(내가 보스 체력을 깎을 때) · down(쓰러짐)
 */
export type BossMood = "idle" | "hit" | "laugh" | "down";

export const BOSS_IMG = {
  idle: require("../../assets/boss/idle.webp"),
  laugh: require("../../assets/boss/laugh.webp"),
  hit: require("../../assets/boss/hit.webp"),
} as const;

/** 그림 비율 (가로 900 : 세로 843) */
export const BOSS_RATIO = 843 / 900;

export function bossImage(mood: BossMood) {
  return mood === "laugh" ? BOSS_IMG.laugh : mood === "hit" || mood === "down" ? BOSS_IMG.hit : BOSS_IMG.idle;
}

export function BossArt({ size = 180, mood = "idle" }: { size?: number; mood?: BossMood }) {
  const down = mood === "down";
  return (
    <View style={{
      width: size, height: size * BOSS_RATIO,
      opacity: down ? 0.75 : 1,
      transform: down ? [{ rotate: "-8deg" }] : undefined,
      filter: down ? [{ grayscale: 1 }] : undefined,
    }}>
      <Image source={bossImage(mood)} style={{ width: "100%", height: "100%" }} resizeMode="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}
