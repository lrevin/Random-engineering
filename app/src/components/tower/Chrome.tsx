import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Icon, type IconName } from "@/components/Icon";
import { T, tap } from "@/components/ui";
import { TOWER_LIVES } from "@/lib/tower";
import { radius } from "@/theme";

export const ink = {
  night: "#10272e", deep: "#0b2028", teal: "#21454b", mint: "#e4f0dd", cream: "#fff3d8",
  muted: "#c1d1c9", brass: "#a78956", gold: "#ffda90", paper: "#fff1d5", print: "#232b29",
  heart: "#ff978e", good: "#a4f1ca", bad: "#ffb1a1",
};
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 22 };

export const frame = StyleSheet.create({
  trim: {
    backgroundColor: ink.night, borderColor: ink.brass, borderWidth: 1, borderRadius: radius.md,
    experimental_backgroundImage: "linear-gradient(155deg, #315259 0%, #19353d 45%, #10282f 100%)",
  },
  dock: {
    paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm, gap: space.sm,
    backgroundColor: ink.night, borderTopWidth: 2, borderTopColor: ink.brass,
    experimental_backgroundImage: "linear-gradient(155deg, #24434b 0%, #10282f 75%)",
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  hint: { color: ink.muted }, title: { color: ink.cream }, gold: { color: ink.gold },
  notice: { color: ink.bad },
});

export function Compass({ size = 36 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" accessible={false}>
      <Circle cx={22} cy={22} r={19} fill={ink.deep} stroke={ink.brass} strokeWidth={1.3} />
      <Circle cx={22} cy={22} r={15.7} fill="none" stroke="#607571" strokeWidth={0.7} />
      <Path d="M22 3v5m0 28v5M3 22h5m28 0h5M10 10l3 3m18 18 3 3m0-24-3 3m-18 18-3 3" stroke={ink.brass} />
      <Path d="m22 6 3.3 12.7L36 22l-10.7 3.3L22 38l-3.3-12.7L8 22l10.7-3.3Z" fill={ink.gold} />
      <Path d="m22 6 0 16 3.3-3.3ZM36 22H22l3.3 3.3ZM22 38V22l-3.3 3.3ZM8 22h14l-3.3-3.3Z" fill="#ab7950" />
      <Circle cx={22} cy={22} r={2.3} fill={ink.cream} />
    </Svg>
  );
}

export function Hearts({ lives }: { lives: number }) {
  return <View accessible accessibilityLabel={`남은 목숨 ${lives}개`} style={styles.hearts}>
    {Array.from({ length: TOWER_LIVES }, (_, index) => (
      <Icon key={index} name={index < lives ? "heart" : "heart-off"} size={19} color={index < lives ? ink.heart : "#98aaa7"} />
    ))}
  </View>;
}

export function TowerHeader({ title, days, finished, lives, onExit }: { title: string; days?: number; finished?: boolean; lives?: number; onExit: () => void }) {
  return <View style={styles.header}>
    <Compass />
    <View style={{ flex: 1 }}>
      <T size={22} weight="bold" style={frame.title}>{title}</T>
      {days !== undefined && <View style={[frame.row, { gap: space.xs }]}>
        <Icon name="clock" size={13} color={ink.muted} />
        <T size={12} weight="medium" style={frame.hint}>{finished ? `${days}일 뒤 새 탑` : `${days}일 남음`}</T>
      </View>}
    </View>
    {lives !== undefined && <Hearts lives={lives} />}
    <Pressable accessibilityRole="button" accessibilityLabel="나가기" onPress={onExit}
      style={({ pressed }) => [styles.exit, { opacity: pressed ? 0.7 : 1 }]}>
      <Icon name="close" size={21} color={ink.cream} />
    </Pressable>
  </View>;
}

export function TowerButton({ title, icon = "play", onPress, loading = false }: {
  title: string; icon?: IconName; onPress: () => void; loading?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy: loading, disabled: loading }}
    onPress={() => { tap(); onPress(); }} disabled={loading}
    style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
    <View pointerEvents="none" style={styles.innerRim} />
    <View style={styles.rivet} />
    <View style={[frame.row, { flex: 1, justifyContent: "center" }]}>
      {loading ? <ActivityIndicator color={ink.print} size="small" /> : <Icon name={icon} size={18} color={ink.print} />}
      <T size={18} weight="bold" center style={{ color: ink.print, flexShrink: 1 }}>{title}</T>
    </View>
    <View style={styles.rivet} />
  </Pressable>;
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm,
    borderBottomColor: ink.brass, borderBottomWidth: 1.5, backgroundColor: ink.night,
    experimental_backgroundImage: "linear-gradient(115deg, #23464d 0%, #132d35 65%, #0b2028 100%)",
  },
  hearts: { flexDirection: "row", alignItems: "center", gap: 2, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 6,
    backgroundColor: ink.deep, borderColor: "#49615f", borderWidth: 1 },
  exit: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  button: {
    alignSelf: "stretch", minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: 9, paddingHorizontal: space.lg,
    borderWidth: 1, borderBottomWidth: 4, borderColor: "#ffe6a6", borderBottomColor: "#885e37", borderRadius: radius.md,
    backgroundColor: "#e9bd77", experimental_backgroundImage: "linear-gradient(180deg, #ffe8ae 0%, #f4cd87 52%, #deb16a 100%)",
  },
  pressed: { transform: [{ translateY: 2 }], opacity: 0.92 },
  innerRim: { position: "absolute", top: 3, left: 3, right: 3, bottom: 3, borderWidth: 1, borderRadius: radius.sm, borderColor: "#b48c50" },
  rivet: { width: 4, height: 4, borderRadius: 2, backgroundColor: "#8e683f", borderTopWidth: 1, borderColor: "#fff0bd" },
});

