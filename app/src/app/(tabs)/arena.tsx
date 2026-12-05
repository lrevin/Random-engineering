import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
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

/** 나머지 콘텐츠: 한 줄에 세 개씩 들어가는 정사각형 버튼 (그림 + 이름) */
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

/** 콘텐츠 탭: 맨 위 랭킹(고정) + 아래 콘텐츠 정사각형 버튼 3열 */
export default function Arena() {
  const c = useColors();
  const [area, setArea] = useState({ w: 0, h: 0 });
  const GAP = 12;
  // 칸 아래 입체 두께(5)까지 넣어 계산
  const tile = Math.floor(Math.min((area.w - GAP * 2) / 3, (area.h - GAP * 2 - 18) / 3));
  return (
    <Screen edges={["top"]}>
      {/* 고정 머리: 제목 + 구분선 (상점과 같은 모양) */}
      <View style={{ gap: 12 }}>
        <T size={26} weight="bold">콘텐츠</T>
        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />
      </View>
      <RankingButton />
      {/* 남은 자리에 3줄 × 3칸이 스크롤 없이 다 들어가도록 칸 크기를 맞춤 */}
      <View style={{ flex: 1, alignItems: "center" }} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {area.w > 0 && (
          <View style={{ width: tile * 3 + GAP * 2, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: GAP }}>
            {ITEMS.map((it) => <ContentTile key={it.art} item={it} size={tile} />)}
          </View>
        )}
      </View>
    </Screen>
  );
}
