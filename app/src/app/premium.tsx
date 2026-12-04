import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Animated, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { PremiumCheckout } from "@/components/PremiumCheckout";
import { T, tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import {
  BATTLE_TICKET_COST, EXAM_TICKET_COST, FREE_BATTLE_TICKETS, FREE_EXAMS_PER_DAY, FREE_MAX_STUDY_MIN, PREMIUM_BONUS_GEARS, PREMIUM_MAX_STUDY_MIN,
} from "@/lib/economy";
import { radius, shadow, useColors } from "@/theme";
import { paletteFor } from "@/themes";

/** 비교 표: [아이콘, 혜택, 무료, 프리미엄]. 배틀 · 모의고사 아이콘은 아이템 상점의 이용권과 같음 */
const ROWS: [IconName, string, string | null, string][] = [
  ["hourglass", "공부 시간", `최대 ${FREE_MAX_STUDY_MIN}분`, `최대 ${PREMIUM_MAX_STUDY_MIN}분`],
  ["ticket", "랜덤 매칭 배틀", `매월 ${FREE_BATTLE_TICKETS}회`, "무제한"],
  ["medal", "자격증 모의고사", `하루 ${FREE_EXAMS_PER_DAY}회`, "무제한"],
  ["target", "오답 다시 풀기", null, "변형 문제 제공"],
  ["book", "로드맵 주제 선택", null, "바로 공부"],
];

/** 요금제 비교 + 프리미엄 결제: 보던 화면 위로 아래에서 올라오는 창 */
export default function Premium() {
  const { mode, premium, refreshWallet } = useApp();
  const c = useColors();
  const { height } = useWindowDimensions();
  const [more, setMore] = useState(false);
  const [slide] = useState(() => new Animated.Value(1));
  useFocusEffect(useCallback(() => { if (mode === "user") void refreshWallet().catch(() => {}); }, [mode, refreshWallet]));
  useEffect(() => { Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: true }).start(); }, [slide]);
  const close = () => { tap(); router.back(); };
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.6] });

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10,14,26,0.45)" }}>
      <Pressable style={{ flex: 1, minHeight: 48 }} onPress={close} accessibilityLabel="닫기" />
      <Animated.View style={{ maxHeight: height * 0.9, width: "100%", maxWidth: 640, alignSelf: "center", transform: [{ translateY }] }}>
        <SafeAreaView edges={["bottom"]} style={{ flexShrink: 1, backgroundColor: c.bg, borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, ...shadow(c, 3) }}>
          <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 8 }}>
            <View style={{ alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: c.line2 }} />
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <T size={22} weight="bold" style={{ flex: 1 }}>요금제 비교</T>
              <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기"
                style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper }}>
                <Icon name="close" size={16} color={c.ink} />
              </Pressable>
            </View>
          </View>

          <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 2, gap: 14 }}>
            <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper, overflow: "hidden" }}>
              <TableRow head first={<T size={13} weight="bold">혜택</T>} free={premium ? "무료" : "무료 · 이용 중"} paid={premium ? "뽑공 Plus · 이용 중" : "뽑공 Plus"} />
              {ROWS.map(([icon, name, free, paid]) => (
                <TableRow key={name} free={free} paid={paid} first={
                  <>
                    <Icon name={icon} size={24} />
                    <T size={13} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{name}</T>
                  </>
                } />
              ))}
            </View>

            {/* 무료 횟수를 다 쓴 뒤: 아이템 상점 이용권 */}
            <View style={{ gap: 8 }}>
              <T size={13} color="ink2">무료 횟수를 다 쓰면 톱니바퀴로 더 할 수 있어요</T>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TicketPrice icon="ticket" name="배틀권" cost={BATTLE_TICKET_COST} />
                <TicketPrice icon="medal" name="모의고사권" cost={EXAM_TICKET_COST} />
              </View>
            </View>

            <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line2 }}>
              <Pressable onPress={() => { tap(); setMore(!more); }} accessibilityRole="button" accessibilityState={{ expanded: more }}
                style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 12 }}>
                <T size={14} weight="bold" style={{ flex: 1 }}>구독 보상과 공통 혜택</T>
                <Ionicons name={more ? "chevron-up" : "chevron-down"} size={18} color={c.muted} />
              </Pressable>
              {more && (
                <View style={{ gap: 10, paddingBottom: 14 }}>
                  <Perk art={<Icon name="gear" size={24} />} tag="뽑공 Plus">결제하면 톱니바퀴 {PREMIUM_BONUS_GEARS}개</Perk>
                  <Perk art={<PrismSwatch />} tag="뽑공 Plus">전용 테마 &apos;프리즘 오팔&apos;</Perk>
                  <Perk art={<Icon name="user-plus" size={24} />} tag="공통">친구 추가 · 친구 목록</Perk>
                  <Perk art={<Icon name="trophy" size={24} />} tag="공통">공부 기록 · 업적</Perk>
                </View>
              )}
            </View>
          </ScrollView>

          {/* 결제 버튼은 아래에 고정 */}
          <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 }}><PremiumCheckout /></View>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

/** 표 한 줄: 혜택 | 무료 | 프리미엄(초록 칸) */
function TableRow({ first, free, paid, head }: { first: ReactNode; free: string | null; paid: string; head?: boolean }) {
  const c = useColors();
  const cell = { justifyContent: "center", paddingHorizontal: 6 } as const;
  return (
    <View style={{ flexDirection: "row", minHeight: 46, ...(head ? { backgroundColor: c.chip } : { borderTopWidth: 1, borderColor: c.line }) }}>
      <View style={{ flex: 1.4, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 12, paddingRight: 4 }}>{first}</View>
      <View style={{ ...cell, flex: 1 }}>
        <T size={13} weight={head ? "bold" : "regular"} color={head ? "ink" : "ink2"} center numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={free ?? "없음"}>{free ?? "—"}</T>
      </View>
      <View style={{ ...cell, flex: 1.1, backgroundColor: c.successSoft }}>
        <T size={13} weight="bold" color="success" center numberOfLines={1} adjustsFontSizeToFit>{paid}</T>
      </View>
    </View>
  );
}

/** 이용권 한 장 값 */
function TicketPrice({ icon, name, cost }: { icon: IconName; name: string; cost: number }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper }}>
      <Icon name={icon} size={24} />
      <T size={13} weight="semibold" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{name}</T>
      <Icon name="gear" size={16} />
      <T size={13} weight="bold">{cost}</T>
    </View>
  );
}

function Perk({ art, tag, children }: { art: ReactNode; tag: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {art}
      <T size={14} style={{ flex: 1 }}>{children}</T>
      <T size={12} color="muted">{tag}</T>
    </View>
  );
}

/** 프리즘 오팔 테마 색 */
function PrismSwatch() {
  const p = paletteFor("prism", null);
  return <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: p.accent, ...(p.grad.accent ? { experimental_backgroundImage: p.grad.accent } : null) }} />;
}
