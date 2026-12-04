import { router } from "expo-router";
import { useEffect } from "react";
import { BackHandler, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";
import { domainById, topicById } from "@/data";
import { RECALL_PER_TOPIC, recallRewards } from "@/lib/recall";
import { radius, raised, screenBg, shadow, useColors } from "@/theme";
import { DomainIcon, Icon } from "./Icon";
import { Btn, Card, T, tap } from "./ui";

/** 카드 안 그림: 책갈피 꽂힌 복습 카드 두 장 + 체크 */
function CardsArt({ size }: { size: number }) {
  const c = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <G transform="rotate(13 62 50)"><Rect x={36} y={10} width={52} height={74} rx={9} fill="#ffffff" opacity={0.28} /></G>
      <G transform="rotate(-13 44 52)">
        <Rect x={17} y={14} width={54} height={76} rx={9} fill="#000000" opacity={0.16} />
        <Rect x={17} y={11} width={54} height={76} rx={9} fill="#fdeecb" />
        <Path d="M50 11h12v21l-6-5-6 5z" fill={c.accent} />
        <Path d="M26 28h17M26 38h26M26 48h21" stroke="#cdae7d" strokeWidth={3.4} strokeLinecap="round" />
      </G>
      <Circle cx={72} cy={74} r={15} fill="#4fa565" stroke="#fffaf0" strokeWidth={3} />
      <Path d="M65 74.5l5 5 9-10" stroke="#fffaf0" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/**
 * 오늘의 복습 첫 화면 (둘러보기 · 회원 공용): 오늘 분량 카드 + 분야 탭. 분야를 누르면 그 분야 주제만 모아 보여 줌.
 */
export function RecallHome({ topicIds, field, onField, unsent, day, claims, busy, notice, onRetry, onStart }: {
  /** 복습할 주제 (오래된 순, null = 아직 읽는 중) */
  topicIds: string[] | null;
  /** 들어가 있는 분야 (null = 분야 고르는 첫 화면) */
  field: string | null;
  onField: (domain: string | null) => void;
  /** 다 풀었는데 결과를 아직 서버로 못 보낸 상태 */
  unsent?: boolean;
  /** 오늘 날짜와 받은 보상 */
  day: string;
  claims: string[];
  busy?: boolean;
  notice?: string;
  onRetry?: () => void;
  /** null = 못 보낸 결과 보내기 */
  onStart: (topicId: string | null) => void;
}) {
  const c = useColors();
  const ids = topicIds ?? [];
  const n = ids.length;
  // 분야별로 묶음 (가장 오래된 주제가 있는 분야부터)
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const d = topicById(id)?.domain ?? "";
    groups.set(d, [...(groups.get(d) ?? []), id]);
  }
  const inField = field === null ? undefined : groups.get(field);
  const open = inField ? field : null;
  const first = (inField ?? ids)[0];
  const reward = recallRewards(day).find((r) => !claims.includes(r.key));

  // 휴대폰 뒤로 가기: 분야 안에서는 분야 목록으로
  useEffect(() => {
    if (open === null) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onField(null); return true; });
    return () => sub.remove();
  }, [open, onField]);

  const row = (key: string, domain: string, name: string, i: number, count: number | null, onPress: () => void) => (
    <Pressable key={key} disabled={busy || (unsent && count === null)} onPress={() => { tap(); onPress(); }}
      accessibilityRole="button" accessibilityLabel={count === null ? `${name} 복습하기` : `${name} 주제 ${count}개`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, backgroundColor: pressed ? c.chip : "transparent" })}>
      <DomainIcon id={domain} size={36} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 60, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
        <T size={16} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{name}</T>
        {count !== null && <T size={14} weight="semibold" color="muted">{count}개</T>}
        <T size={20} color="muted">›</T>
      </View>
    </Pressable>
  );
  const light = { color: "#fffaf0" }, soft = { color: "rgba(255,250,240,0.78)" };
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, ...screenBg(c) }}>
      {/* 상점처럼 위쪽(제목 · 닫기 · 구분선)은 고정, 아래 내용만 스크롤 */}
      <View style={{ paddingHorizontal: 20, paddingTop: 16, gap: 12, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T size={26} weight="bold" numberOfLines={1} style={{ flex: 1 }}>{open === null ? "오늘의 복습" : domainById(open)?.name ?? "기타"}</T>
          <Pressable onPress={() => { tap(); if (open === null) router.back(); else onField(null); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기"
            style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper }}>
            <Icon name="close" size={18} color={c.ink} />
          </Pressable>
        </View>
        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />
      </View>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {/* 오늘 분량: 홈의 오늘의 주제 칸과 같은 짙은 테마색 */}
        {open === null && (
          <View style={{
            borderRadius: radius.lg, padding: 20, gap: 14, backgroundColor: c.slot,
            ...(c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null),
            ...(c.mode === "dark" ? { borderWidth: 1, borderColor: c.line2 } : null), ...shadow(c, 2),
          }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14} weight="semibold" style={soft}>오늘의 복습 분량</T>
                <T size={32} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={light}>{!topicIds ? "확인 중" : unsent ? "다 풀었어요" : n ? `${n}개 주제` : "다 했어요"}</T>
                <T size={14} weight="semibold" numberOfLines={1} adjustsFontSizeToFit style={soft}>
                  {n ? `총 ${n * RECALL_PER_TOPIC}문제` : unsent ? "결과를 저장하면 끝나요" : topicIds ? "내일 또 만나요" : "잠시만요"}
                </T>
              </View>
              <CardsArt size={104} />
            </View>
            <View style={{ height: 1, backgroundColor: "rgba(255,250,240,0.22)" }} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="gear" size={20} />
              <T size={14} style={{ ...soft, flex: 1 }}>{reward?.label ?? "오늘 복습 보상"}</T>
              <T size={14} weight="bold" style={{ color: "#ffd97a" }}>{reward ? `톱니바퀴 +${reward.gears}` : "모두 받았어요"}</T>
            </View>
          </View>
        )}

        {!!notice && (
          <Card style={{ gap: 10 }}>
            <T size={14} color="accent">{notice}</T>
            {onRetry && <Btn title="다시 확인" size="sm" onPress={onRetry} disabled={busy} />}
          </Card>
        )}

        {n > 0 && (
          <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, overflow: "hidden", ...raised(c.paperEdge, false, 3) }}>
            {inField
              ? inField.map((id, i) => row(id, field!, topicById(id)?.ko ?? id, i, null, () => onStart(id)))
              : [...groups].map(([d, list], i) => row(d, d, domainById(d)?.name ?? "기타", i, list.length, () => onField(d)))}
          </View>
        )}
      </ScrollView>

      <SafeAreaView edges={["bottom"]} style={{ borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.paper, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 }}>
        <Btn title={busy ? "문제 준비 중…" : unsent ? "결과 저장하기" : first ? `${topicById(first)?.ko ?? ""} 복습 시작 ›` : "오늘 복습 완료"} variant="accent" size="lg"
          disabled={busy || (!first && !unsent)} onPress={() => onStart(unsent ? null : first)} style={{ maxWidth: 600, width: "100%", alignSelf: "center" }} />
      </SafeAreaView>
    </SafeAreaView>
  );
}
