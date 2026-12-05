import { useMemo } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";
import { T } from "@/components/ui";
import { art } from "./art";
import { ink, space } from "./Chrome";

export function LiftCabin({ width, pose }: { width: number; pose: "lift" | "cheer" | "sad" }) {
  if (pose === "lift") return <Image accessible={false} source={art.lift} fadeDuration={0}
    resizeMode="contain" style={{ width, height: width * 1.23 }} />;
  return <View style={{ width, height: width * 1.23 }}>
    <Image accessible={false} source={art[pose]} fadeDuration={0} resizeMode="contain"
      style={{ position: "absolute", left: -width * 0.02, bottom: width * 0.22, width: width * 0.94, height: width * 0.96 }} />
    <Image accessible={false} source={art.deck} fadeDuration={0} resizeMode="stretch"
      style={{ position: "absolute", bottom: 0, width: width * 277 / 320, height: width * 98 / 320 }} />
  </View>;
}

// 원화의 아래 35%에만 지형이 있다. 8층에서는 창 아래쪽까지 구름으로, 25층에서는 별로 채운다.
export function AltitudeSky({ width, height, floor }: {
  width: number; height: number; floor: number | Animated.AnimatedInterpolation<number>;
}) {
  const altitude = useMemo(() => typeof floor === "number" ? new Animated.Value(floor) : floor, [floor]);
  const skyH = Math.max(width * 3, height / 0.62);
  const translateY = altitude.interpolate({
    inputRange: [1, 8, 18, 25], outputRange: [height - skyH, Math.min(0, height - skyH * 0.63), Math.min(0, height - skyH * 0.43), 0],
    extrapolate: "clamp",
  });
  const stars = altitude.interpolate({ inputRange: [17, 25], outputRange: [0, 1], extrapolate: "clamp" });
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
    <Animated.Image accessible={false} source={art.sky} fadeDuration={0} resizeMode="cover"
      style={{ width, height: skyH, transform: [{ translateY }] }} />
    <Animated.Image accessible={false} source={art.stars} fadeDuration={0} resizeMode="cover"
      style={{ position: "absolute", width, height, opacity: stars }} />
  </View>;
}

/** 층 번호 명판 */
export function FloorPlate({ n, active, ...at }: { n: number; active: boolean; top?: number; bottom?: number }) {
  return <View style={[styles.plate, at, active && styles.selectedPlate]}>
    <T size={14} weight="bold" center style={{ color: active ? ink.print : ink.cream, fontVariant: ["tabular-nums"] }}>{String(n).padStart(2, "0")}</T>
  </View>;
}

const styles = StyleSheet.create({
  plate: { position: "absolute", minWidth: 40, paddingHorizontal: space.sm, alignItems: "center", backgroundColor: "#16333a",
    borderColor: ink.brass, borderWidth: 1, borderBottomWidth: 2, borderRadius: 5 },
  selectedPlate: { backgroundColor: "#ffdb94", borderColor: "#976f3a" },
});
