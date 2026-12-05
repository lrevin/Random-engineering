import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { ContentArt, type ContentArtName } from "@/components/ContentArt";
import { Screen, T, tap } from "@/components/ui";
import { radius, raised, shadow, useColors } from "@/theme";

type Item = { art: ContentArtName; title: string; label: string; go: () => void };

/** 랭킹: 맨 위에 고정된 가로 버튼 (그림 + 이름) */
function RankingButton() {
  const c = useColors();
  return (
    <Pressable
      onPress={() => { tap(); router.push("/ranking"); }}
      accessibilityRole="button"
      accessibilityLabel="랭킹 보러 가기"
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 14, paddingHorizontal: 14,
        borderRadius: radius.lg, borderWidth: 2, borderColor: c.line, backgroundColor: c.paper,
        ...raised(c.paperEdge, pressed, 5), ...(!pressed ? shadow(c, 2) : null),
      })}
    >
      <ContentArt name="ranking" />
      <T size={22} weight="bold" style={{ flex: 1 }}>랭킹</T>
      <T size={24} color="muted">›</T>
    </Pressable>
  );
}

/** 나머지 콘텐츠: 한 줄에 두 개씩 들어가는 정사각형 버튼 (그림 + 이름) */
function ContentTile({ item, size }: { item: Item; size: number }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => { tap(); item.go(); }}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      style={({ pressed }) => ({
        width: size, height: size, alignItems: "center", justifyContent: "center", gap: size * 0.06, padding: 6,
        borderRadius: radius.lg, borderWidth: 2, borderColor: c.line, backgroundColor: c.paper,
        ...raised(c.paperEdge, pressed, 5), ...(!pressed ? shadow(c, 2) : null),
      })}
    >
      <ContentArt name={item.art} size={Math.round(size * 0.52)} />
      <T size={size < 140 ? 14 : 17} weight="bold" center numberOfLines={1} adjustsFontSizeToFit>{item.title}</T>
    </Pressable>
  );
}

const ITEMS: Item[] = [
  { art: "battle", title: "랜덤 매칭 배틀", label: "랜덤 매칭 배틀 대기실로 가기", go: () => router.push("/match") },
  { art: "team", title: "스터디 팀", label: "스터디 팀으로 가기", go: () => router.push("/team") },
  { art: "boss", title: "오답 보스전", label: "오답 보스전 하러 가기", go: () => router.push("/boss") },
  { art: "speed", title: "스피드 퀴즈", label: "스피드 퀴즈 하러 가기", go: () => router.push("/speed") },
  { art: "league", title: "주간 리그", label: "주간 리그 보러 가기", go: () => router.push("/league") },
  { art: "tower", title: "지식의 탑", label: "지식의 탑 오르러 가기", go: () => router.push("/tower") },
  { art: "cards", title: "카드 도감", label: "카드 도감 보러 가기", go: () => router.push("/cards") },
  { art: "exam", title: "자격증 모의고사", label: "자격증 모의고사 보러 가기", go: () => router.push("/exam") },
  { art: "atlas", title: "분야 지도", label: "분야 지도 보러 가기", go: () => router.push("/atlas") },
];

/** 콘텐츠 탭: 맨 위 랭킹(고정) + 아래 콘텐츠 정사각형 버튼 2열 (넘치면 스크롤) */
export default function Arena() {
  const c = useColors();
  const [w, setW] = useState(0);
  const GAP = 12;
  const tile = Math.floor((w - GAP) / 2);
  return (
    <Screen edges={["top"]}>
      {/* 고정 머리: 제목 + 구분선 (상점과 같은 모양) */}
      <View style={{ gap: 12 }}>
        <T size={26} weight="bold">콘텐츠</T>
        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />
      </View>
      <RankingButton />
      {/* 한 줄에 두 칸: 칸 크기는 화면 너비에 맞추고, 넘치는 줄은 스크롤 */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: GAP }}>
          {w > 0 && ITEMS.map((it) => <ContentTile key={it.art} item={it} size={tile} />)}
        </View>
      </ScrollView>
    </Screen>
  );
}
