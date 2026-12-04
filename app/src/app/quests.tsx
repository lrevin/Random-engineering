import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GoldButton } from "@/components/GoldButton";
import { Icon } from "@/components/Icon";
import { QuestRow, useQuests } from "@/components/Quests";
import { GearCount } from "@/components/TimeUpSheet";
import { T, tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { PERIODS, untilEnd, type Period } from "@/lib/quests";
import { radius, raised, screenBg, shadow, useColors } from "@/theme";

const ORDER: Period[] = ["day", "week", "month", "premium"];
const BOX: Record<Period, string> = { day: "오늘의 보너스 상자", week: "이번 주 보너스 상자", month: "이번 달 보너스 상자", premium: "뽑공 Plus 보너스 상자" };
/** 탭마다 다른 상자 카드 색 [시작, 끝, 아래 테두리]. 일일은 테마의 짙은 색 (홈의 오늘의 주제 칸과 같음) */
const TONE: Record<Exclude<Period, "day">, [string, string, string]> = {
  week: ["#234d7a", "#3f7ca9", "#183757"], month: ["#4b3573", "#7f5fa3", "#352452"], premium: ["#5c4018", "#9a6d2f", "#402b0e"],
};

/** 퀘스트: 일일 · 주간 · 이달 · 프리미엄 탭. 탭마다 보너스 상자 카드 + 퀘스트 목록 */
export default function Quests() {
  const c = useColors();
  const { gears } = useApp();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Period>(ORDER.includes(params.tab as Period) ? (params.tab as Period) : "day");
  const all = { day: useQuests("day"), week: useQuests("week"), month: useQuests("month"), premium: useQuests("premium") };
  const q = all[tab];
  const [now, setNow] = useState(() => new Date());
  const [got, setGot] = useState<number | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (got === null) return;
    const t = setTimeout(() => setGot(null), 1800);
    return () => clearTimeout(t);
  }, [got]);

  const tone = tab === "day" ? null : TONE[tab];
  const light = { color: "#fffaf0" }, soft = { color: "rgba(255,250,240,0.8)" }, gold = { color: "#ffd97a" };
  const canOpen = q.allDone && !q.bonusClaimed && !q.locked;
  const doing = q.quests.filter((x) => !x.done).length;
  const attend = q.attendance && !q.claimed(q.attendance.id) ? q.attendance : null;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, ...screenBg(c) }}>
      {/* 위쪽(제목 · 톱니바퀴 · 닫기 · 탭)은 고정 */}
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6, gap: 14, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T size={26} weight="bold" style={{ flex: 1 }}>퀘스트</T>
          <View style={{ height: 42, justifyContent: "center", paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper }}>
            <GearCount n={gears} size={15} />
          </View>
          <Pressable onPress={() => { tap(); router.back(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기"
            style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper }}>
            <Icon name="close" size={18} color={c.ink} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", backgroundColor: c.chip, borderRadius: radius.md, padding: 4 }}>
          {ORDER.map((p) => {
            const on = p === tab, ready = all[p].ready;
            return (
              <Pressable key={p} onPress={() => { tap(); setTab(p); }}
                accessibilityRole="tab" accessibilityState={{ selected: on }}
                accessibilityLabel={`${PERIODS[p].tab} 퀘스트${ready ? `, 받을 보상 ${ready}개` : ""}`}
                style={{ flex: 1, height: 40, flexDirection: "row", gap: 4, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", ...(on ? { backgroundColor: c.paper, ...shadow(c, 1) } : null) }}>
                <T size={14} weight={on ? "bold" : "semibold"} color={on ? "ink" : "ink2"} numberOfLines={1}>{PERIODS[p].tab}</T>
                {ready > 0 && (
                  <View style={{ minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#f7c04a", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
                    <T size={11} weight="bold" style={{ color: "#3a2a08", lineHeight: 14 }}>{ready}</T>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28, gap: 14, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {/* 출석 (일일 탭, 받기 전에만) */}
        {attend && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.gold, backgroundColor: c.goldSoft }}>
            <Icon name="calendar" size={30} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} weight="bold" numberOfLines={1}>오늘 출석 완료</T>
              <T size={13} color="ink2" numberOfLines={1}>톱니바퀴 +{attend.reward}</T>
            </View>
            <GoldButton title="보상 받기" onPress={async () => { if (await q.claim(attend)) setGot(attend.reward); }} />
          </View>
        )}

        {/* 모두 완료 보너스 상자 */}
        <View style={{
          borderRadius: radius.lg, padding: 18, gap: 14, overflow: "hidden", backgroundColor: tone?.[0] ?? c.slot,
          ...(tone ? { experimental_backgroundImage: `linear-gradient(120deg, ${tone[0]}, ${tone[1]})` } : c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null),
          ...(c.mode === "dark" ? { borderWidth: 1, borderColor: c.line2 } : null), ...raised(tone?.[2] ?? c.slotEdge, false, 4),
        }}>
          {/* 상자 뒤 동그란 빛 */}
          {[210, 150].map((d) => (
            <View key={d} style={{ position: "absolute", right: 64 - d / 2, top: 58 - d / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: "rgba(255,255,255,0.07)" }} />
          ))}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <T size={20} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={light}>{BOX[tab]}</T>
              <T size={13} numberOfLines={1} adjustsFontSizeToFit style={soft}>{q.bonusClaimed ? "보너스를 받았어요" : `퀘스트 ${q.quests.length || 3}개를 모두 완료하면 열려요`}</T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 }}>
                <Icon name="gear" size={18} />
                <T size={15} weight="bold" style={gold}>톱니바퀴 +{q.bonus}</T>
              </View>
            </View>
            <Icon name={q.bonusClaimed ? "chest-open" : "chest"} size={82} />
          </View>
          {canOpen ? (
            <GoldButton title="상자 열기" big onPress={async () => { if (await q.claimBonus()) setGot(q.bonus); }} />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {q.quests.map((x, i) => (
                <View key={x.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < q.doneCount ? "#ffd97a" : "rgba(255,250,240,0.3)" }} />
              ))}
              <T size={14} weight="bold" style={{ ...light, marginLeft: q.empty ? 0 : 6 }}>{q.doneCount} / {q.quests.length || 3}</T>
            </View>
          )}
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 }}>
          <Icon name="clock" size={16} />
          <T size={13} color="ink2" numberOfLines={1} style={{ flexShrink: 1 }}>{untilEnd(tab, now)} 남음</T>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          <T size={19} weight="bold">{PERIODS[tab].title}</T>
          <T size={13} color="muted">{q.empty ? "" : q.locked ? `회원 전용 ${q.quests.length}개` : doing ? `진행 중 ${doing}개` : "모두 완료"}</T>
        </View>

        {/* 프리미엄 탭: 무료 회원에게는 잠금 안내 */}
        {q.locked && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line2, backgroundColor: c.goldSoft }}>
            <Icon name="lock" size={26} color={c.ink} />
            <T size={16} weight="bold" numberOfLines={1} style={{ flex: 1 }}>뽑공 Plus 회원 전용</T>
            <Pressable onPress={() => { tap(); router.push("/premium"); }} accessibilityRole="button" accessibilityLabel="뽑공 Plus 알아보기"
              style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: "#54386f", ...raised("#3a2450", pressed, 3) })}>
              <T size={14} weight="bold" style={{ color: "#ffffff" }}>알아보기</T>
            </Pressable>
          </View>
        )}

        <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper, paddingHorizontal: 14, ...raised(c.paperEdge, false, 3) }}>
          {q.empty ? <T size={15} color="ink2" center style={{ paddingVertical: 24 }}>{q.empty}</T> : null}
          {q.quests.map((x, i) => (
            <QuestRow key={x.id} q={x} claimed={q.claimed(x.id)} first={!i} locked={q.locked} color={tone?.[1] ?? c.success}
              onClaim={async () => { if (await q.claim(x)) setGot(x.reward); }} />
          ))}
        </View>
      </ScrollView>

      {got !== null && (
        <View pointerEvents="none" style={{ position: "absolute", top: "42%", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#1d2742", borderRadius: radius.pill, paddingHorizontal: 22, paddingVertical: 12 }}>
          <Icon name="gear" size={28} />
          <T size={20} weight="bold" style={{ color: "#fffaf0" }}>+{got}</T>
        </View>
      )}
    </SafeAreaView>
  );
}
