import { Image, View } from "react-native";
import { radius } from "@/theme";
import { BOSS_IMG } from "./BossArt";

/**
 * 콘텐츠 탭 버튼 그림 (그림 파일).
 * 보스를 뺀 나머지는 둥근 바탕까지 그려진 정사각형 그림을 그대로 씀.
 * 보스는 배경을 지운 보스 그림을 어두운 칸 위에 올림.
 */
export type ContentArtName = "ranking" | "battle" | "team" | "boss" | "speed" | "exam" | "atlas" | "league" | "tower" | "cards";

// 리그 · 탑 · 도감 그림의 원본: scripts/content-art/*.html (크롬으로 1024×1024 캡처 → webp)
const ART_IMG: Record<Exclude<ContentArtName, "boss">, number> = {
  ranking: require("../../assets/content/ranking.webp"),
  battle: require("../../assets/content/battle.webp"),
  team: require("../../assets/content/team.webp"),
  speed: require("../../assets/content/speed.webp"),
  exam: require("../../assets/content/exam.webp"),
  atlas: require("../../assets/content/atlas.webp"),
  league: require("../../assets/content/league.webp"),
  tower: require("../../assets/content/tower.webp"),
  cards: require("../../assets/content/cards.webp"),
};

/** 버튼 그림 칸 */
export function ContentArt({ name, size = 76 }: { name: ContentArtName; size?: number }) {
  if (name !== "boss") {
    return (
      <View style={{ width: size, height: size, borderRadius: radius.md + 2, overflow: "hidden" }}>
        <Image source={ART_IMG[name]} style={{ width: size, height: size }} resizeMode="cover" accessibilityIgnoresInvertColors />
      </View>
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md + 2, backgroundColor: "#14040a", experimental_backgroundImage: "linear-gradient(160deg, #4a0d18 0%, #14040a 100%)",
      alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Image source={BOSS_IMG.idle} style={{ width: size - 8, height: size - 8 }} resizeMode="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}
