import { type ReactNode } from "react";
import { Animated, Platform, Pressable, Text, View, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from "react-native-svg";
import { useProfileLook } from "@/lib/profile-look";
import { screenBg, useColors } from "@/theme";
import { Avatar } from "./ProfileLook";
import { FONT, tap } from "./ui";

/** 배틀 화면 색 (랜덤 매칭 · 배틀 대기 창): 밝은 테마에서는 밝게, 어두운 테마 · 다크 모드에서는 남색 경기장 */
const DARK = {
  bg: { backgroundColor: "#141d30", experimental_backgroundImage: "linear-gradient(180deg, #1d2940, #111a2b)" } as ViewStyle,
  bar: "light" as "light" | "dark", panel: "#202c43", line: "#3b4964", ink: "#fbf4e2", muted: "#b3bdd2",
  gold: "#f0c46c", goldText: "#ffe2a0", blue: "#a9b8f0", vs: "#ffe2a0", vsShadow: "rgba(0,0,0,0.55)",
  me: ["#5a4a46", "#3a3640"], you: ["#3f4f7c", "#2b3a5e"],
  premium: "#30304b", win: ["#234a42", "#a8ecc4"], lose: ["#33425f", "#d5def2"],
};
export function useBattleColors(): typeof DARK {
  const c = useColors();
  if (c.mode === "dark") return DARK;
  return {
    bg: screenBg(c), bar: "dark", panel: c.paper, line: c.line2, ink: c.ink, muted: c.ink2,
    gold: "#eda52b", goldText: "#9a5b00", blue: "#6d86dc", vs: "#e8590c", vsShadow: "rgba(255,255,255,0.95)",
    me: ["#fff0cf", "#ffdca6"], you: ["#dfe8ff", "#bccdfa"],
    premium: c.goldSoft, win: [c.successSoft, c.success], lose: [c.chip, c.ink2],
  };
}

export function Label({ children, size = 16, color, bold, center, lines = 2 }: { children: ReactNode; size?: number; color?: string; bold?: boolean; center?: boolean; lines?: number }) {
  const k = useBattleColors();
  return (
    <Text maxFontSizeMultiplier={1.2} numberOfLines={lines} style={{ fontFamily: bold ? FONT.bold : FONT.medium, fontSize: size, lineHeight: Math.round(size * 1.35), color: color ?? k.ink, textAlign: center ? "center" : "left" }}>
      {children}
    </Text>
  );
}

/** 위쪽 네모 버튼 (닫기 · 도움말) */
export function TopButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const k = useBattleColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: k.line, backgroundColor: pressed ? k.line : k.panel, alignItems: "center", justifyContent: "center" })}>
      {children}
    </Pressable>
  );
}

/** 선수 한 명: 동그란 그림 + 이름 + 설명 */
function Player({ name, sub, color, ring, children }: { name: string; sub: string; color: string; ring?: Animated.Value; children: ReactNode }) {
  const k = useBattleColors();
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 6 }}>
      <View style={{ width: 88, height: 88, marginBottom: 8, alignItems: "center", justifyContent: "center" }}>
        {/* 기다리는 동안 퍼지는 원 */}
        {ring && (
          <Animated.View style={{
            position: "absolute", width: 88, height: 88, borderRadius: 44, borderWidth: 2, borderColor: color,
            opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.3] }) }],
          }} />
        )}
        <View style={{ width: 86, height: 86, borderRadius: 43, borderWidth: 3, borderColor: color, backgroundColor: k.panel, alignItems: "center", justifyContent: "center" }}>{children}</View>
      </View>
      <Label size={18} bold center>{name}</Label>
      <Label size={13} color={k.muted} center>{sub}</Label>
    </View>
  );
}

/** 나 VS 상대 칸. 내 그림은 프로필에서 고른 캐릭터를 그대로 따라감 (바꾸면 바로 바뀜) */
export function VsStage({ me, level, other, otherSub, ring, pop }: {
  me: string; level: number;
  /** 상대 이름 (모르면 null → 물음표) */
  other: string | null; otherSub: string;
  /** 상대 둘레로 퍼지는 원 · VS가 튀어나오는 정도 */
  ring?: Animated.Value; pop?: Animated.Value;
}) {
  const look = useProfileLook();
  const k = useBattleColors();
  return (
    <View style={{ paddingTop: 30, paddingBottom: 24 }}>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="vsMe" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={k.me[0]} /><Stop offset="1" stopColor={k.me[1]} /></LinearGradient>
            <LinearGradient id="vsYou" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={k.you[0]} /><Stop offset="1" stopColor={k.you[1]} /></LinearGradient>
          </Defs>
          <Rect width="100" height="100" fill="url(#vsMe)" />
          <Polygon points="62,0 100,0 100,100 38,100" fill="url(#vsYou)" />
          <Rect width="50" height="1.6" fill={k.gold} />
          <Rect x="50" width="50" height="1.6" fill={k.blue} />
        </Svg>
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <Player name={me} sub={`나 · ${level}레벨`} color={k.gold}><Avatar id={look.avatar} name={me} size={76} /></Player>
        <Player name={other ?? "랜덤 상대"} sub={otherSub} color={k.blue} ring={ring}>
          <Label size={36} bold center>{other ? other.slice(0, 1) : "?"}</Label>
        </Player>
      </View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 51, alignItems: "center", transform: pop ? [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] : [] }}>
        <Text allowFontScaling={false} style={{
          fontFamily: Platform.select({ ios: "Georgia", default: "serif" }), fontWeight: "bold", fontStyle: "italic", fontSize: 34, lineHeight: 46, paddingHorizontal: 6,
          color: k.vs, textShadowColor: k.vsShadow, textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 2,
        }}>VS</Text>
      </Animated.View>
    </View>
  );
}
