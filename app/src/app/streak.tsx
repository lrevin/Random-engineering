import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { showDialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { MilestoneCard } from "@/components/Milestones";
import { GearCount } from "@/components/TimeUpSheet";
import { Btn, Row, Screen, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { FREEZE_COST, freezeTodayBlock, MAX_FREEZES, planStreakRescue, RESTORE_COST_PER_DAY } from "@/lib/economy";
import { addDays, calcStreak, dateKey, streakRuns, studyDays } from "@/lib/stats";
import { inset, radius, shadow, useColors } from "@/theme";

const md = (k: string) => `${Number(k.slice(5, 7))}월 ${Number(k.slice(8, 10))}일`;
/** 보호권·톱니바퀴로 지킨 날 동그라미 색 (보호권 방패 아이콘과 같은 파랑) */
const KEPT_BLUE = "#3a7bdc";
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 오늘 보호권을 못 쓰는 이유 → 안내 문구 */
const BLOCK_TEXT: Record<string, string> = {
  no_freeze: "보호권이 없어요. 아래에서 톱니바퀴로 살 수 있어요.",
  already_studied: "오늘은 이미 공부해서 기록이 이어졌어요.",
  already_kept: "오늘은 보호권으로 지켜 두었어요.",
  streak_gap: "빠진 날이 있어서, 그날부터 먼저 지켜야 해요.",
};

/**
 * 연속 학습 화면 (홈 오른쪽 위 연속 일수 칸을 누르면 열림)
 * - 달력: 공부한 날(주황) · 보호권/톱니바퀴로 지킨 날(파랑) · 오늘(테두리). 모두 날짜 숫자는 그대로 보임
 * - 보호권: 오늘 미리 쓰기, 빠진 날 지키기/복구, 사기
 */
export default function Streak() {
  const { mode, records, keptDays, freezes, gears, freezeToday, protectStreak, restoreStreak, buyFreeze, walletNotice, walletBusy, refreshWallet } = useApp();
  const c = useColors();
  useFocusEffect(useCallback(() => { if (mode === "user") void refreshWallet().catch(() => {}); }, [mode, refreshWallet]));

  const today = dateKey(new Date());
  const { streak } = calcStreak(records, new Date(), keptDays);
  const days = useMemo(() => studyDays(records, []), [records]);
  const kept = useMemo(() => new Set(keptDays), [keptDays]);
  const runs = useMemo(() => streakRuns(records, keptDays), [records, keptDays]);
  const best = runs.reduce((m, r) => Math.max(m, r.days), 0);
  const block = freezeTodayBlock(records, keptDays, freezes);
  const plan = planStreakRescue(records, keptDays, freezes);
  const gap = plan && !plan.tooLate ? plan : null;
  const [notice, setNotice] = useState("");

  // 달력: 이번 달부터 거꾸로, 첫 기록이 있는 달까지
  const thisMonth = today.slice(0, 7);
  const firstMonth = [...days, ...keptDays].sort()[0]?.slice(0, 7) ?? thisMonth;
  const [month, setMonth] = useState(thisMonth);
  const shiftMonth = (n: number) => {
    const d = new Date(month + "-01T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 7));
  };
  const cells = useMemo(() => {
    const first = new Date(month + "-01T00:00:00Z");
    const lead = first.getUTCDay();
    const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return [...Array<string | null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(month + "-01", i))];
  }, [month]);
  const monthStudied = cells.filter((k) => k && days.has(k)).length;
  const monthKept = cells.filter((k) => k && kept.has(k) && !days.has(k)).length;

  const askToday = () => showDialog({
    icon: "shield",
    title: "오늘 보호권을 쓸까요?",
    message: `오늘 공부를 못 해도 ${streak + 1}일 연속 기록이 이어져요.\n오늘 공부하면 보호권은 돌려받지 못해요.`,
    buttons: [
      { text: "취소", style: "cancel" },
      { text: "보호권 쓰기", onPress: async () => { if (await freezeToday()) setNotice("보호권으로 오늘을 지켰어요"); } },
    ],
  });
  const protect = async () => { if (await protectStreak()) setNotice("보호권으로 빠진 날을 지켰어요"); };
  const restore = async () => { if (await restoreStreak()) setNotice("빠진 날을 지켜서 연속 기록이 이어졌어요"); };
  const buy = async () => { if (await buyFreeze()) setNotice("보호권을 1개 샀어요"); };

  return (
    <Screen scroll>
      <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
        <T size={26} weight="bold">연속 학습</T>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
          <Icon name="close" size={24} color={c.muted} />
        </Pressable>
      </Row>

      {/* 지금 연속 일수 + 최고 기록 */}
      <View style={{ backgroundColor: c.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: 18, flexDirection: "row", alignItems: "center", gap: 14, ...shadow(c, 2) }}>
        <Icon name="flame" size={56} style={{ opacity: streak ? 1 : 0.4 }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={30} weight="bold" color={streak ? "flame" : "muted"}>{streak}일 연속</T>
          <T size={14} color="ink2">
            {days.has(today) ? "오늘 공부 완료! 내일도 이어 가요" : kept.has(today) ? "오늘은 보호권으로 지켰어요" : streak ? `오늘 공부하면 ${streak + 1}일이 돼요` : "오늘 공부하고 연속 기록을 시작해요"}
          </T>
        </View>
      </View>
      <Row gap={10} style={{ flexWrap: "nowrap" }}>
        <Stat icon="trophy" value={`${best}일`} label="최고 기록" />
        <Stat icon="calendar" value={`${monthStudied}일`} label={`${Number(month.slice(5))}월 공부한 날`} />
        <Stat icon="shield" value={`${keptDays.length}일`} label="지킨 날" />
      </Row>

      {/* 달력 */}
      <View style={{ backgroundColor: c.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: 14, gap: 8, ...shadow(c, 1) }}>
        <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <MonthArrow dir="back" disabled={month <= firstMonth} onPress={() => shiftMonth(-1)} />
          <T size={17} weight="bold">{month.slice(0, 4)}년 {Number(month.slice(5))}월</T>
          <MonthArrow dir="forward" disabled={month >= thisMonth} onPress={() => shiftMonth(1)} />
        </Row>
        <View style={{ flexDirection: "row" }}>
          {WEEK.map((w, i) => <T key={w} size={12} color={i === 0 ? "accent" : "muted"} center style={{ flex: 1 }}>{w}</T>)}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {cells.map((k, i) => <DayCell key={k ?? `e${i}`} k={k} studied={!!k && days.has(k)} kept={!!k && kept.has(k) && !days.has(k)} today={k === today} future={!!k && k > today} />)}
        </View>
        <Row gap={14} style={{ justifyContent: "center", marginTop: 2 }}>
          <Legend swatch={<View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.flame }} />} label="공부한 날" />
          <Legend swatch={<View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: KEPT_BLUE }} />} label="보호권 쓴 날" />
          <Legend swatch={<View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: c.navy }} />} label="오늘" />
        </Row>
        {monthKept > 0 && <T size={12} color="muted" center>{Number(month.slice(5))}월에 {monthKept}일을 보호권·톱니바퀴로 지켰어요</T>}
      </View>

      <MilestoneCard />

      {/* 보호권 */}
      <View style={{ backgroundColor: c.paper, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: 16, gap: 12, ...shadow(c, 1) }}>
        <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
          <Row gap={8} style={{ flexWrap: "nowrap" }}>
            <Icon name="shield" size={26} />
            <T size={18} weight="bold">보호권</T>
          </Row>
          <Row gap={4}>
            <Icon name="shield" size={22} style={{ opacity: freezes ? 1 : 0.3 }} />
            <T size={15} weight="semibold" color="ink2">{freezes} / {MAX_FREEZES}</T>
          </Row>
        </Row>
        <T size={13} color="ink2">공부를 하루 이틀 쉬면 다음에 앱을 열 때 보호권을 쓸지 물어봐요. 사흘을 쉬면 연속 기록이 처음부터 시작돼요. 못 할 것 같은 날엔 미리 써 둘 수도 있어요.</T>

        {gap && (
          <View style={{ backgroundColor: c.accentSoft, borderRadius: radius.md, padding: 12, gap: 8 }}>
            <T size={14} weight="semibold" color="accent">{gap.streak}일 연속 기록이 끊기기 직전이에요</T>
            <T size={13} color="ink2">공부하지 않은 날: {[...gap.auto, ...gap.restore].map(md).join(", ")}{"\n"}사흘째가 되면 더는 지킬 수 없어요.</T>
            {gap.restore.length === 0 ? (
              <Btn title={`보호권 ${gap.auto.length}개 쓰기`} variant="primary" icon={<Icon name="shield" size={20} />} onPress={protect} disabled={walletBusy} />
            ) : (
              <Btn
                title={gap.auto.length ? `보호권 ${gap.auto.length}개 + 톱니바퀴 ${gap.restore.length * RESTORE_COST_PER_DAY}개로 지키기` : `톱니바퀴 ${gap.restore.length * RESTORE_COST_PER_DAY}개로 지키기`}
                variant="accent" icon={<Icon name="gear" size={20} />} onPress={restore}
                disabled={walletBusy || gears < gap.restore.length * RESTORE_COST_PER_DAY}
              />
            )}
          </View>
        )}

        <Btn title="오늘 보호권 쓰기" variant="primary" size="lg" icon={<Icon name="shield" size={22} />} onPress={askToday} disabled={!!block || walletBusy} />
        {block && <T size={12} color="muted" center>{BLOCK_TEXT[block] ?? ""}</T>}

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.chip, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, gap: 10, ...inset(c) }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={6} style={{ flexWrap: "nowrap" }}><T size={14} weight="semibold">보호권 사기</T><GearCount n={FREEZE_COST} size={13} target={false} /></Row>
            <T size={12} color="muted" numberOfLines={1}>최대 {MAX_FREEZES}개까지 가질 수 있어요</T>
          </View>
          <Btn title={freezes >= MAX_FREEZES ? "가득 참" : "사기"} size="sm" variant="outline" onPress={buy} disabled={freezes >= MAX_FREEZES || gears < FREEZE_COST || walletBusy} />
        </View>
        {(notice || walletNotice) ? <T size={13} color={walletNotice ? "accent" : "success"} center>{walletNotice || notice}</T> : null}
      </View>
    </Screen>
  );
}

function Stat({ icon, value, label }: { icon: "trophy" | "calendar" | "shield"; value: string; label: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 2, backgroundColor: c.paper, borderRadius: radius.md, borderWidth: 1, borderColor: c.line, paddingVertical: 10, paddingHorizontal: 6 }}>
      <Icon name={icon} size={22} />
      <T size={17} weight="bold" numberOfLines={1}>{value}</T>
      <T size={11} color="muted" numberOfLines={1} adjustsFontSizeToFit>{label}</T>
    </View>
  );
}

function MonthArrow({ dir, disabled, onPress }: { dir: "back" | "forward"; disabled: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={10} accessibilityRole="button" accessibilityLabel={dir === "back" ? "이전 달" : "다음 달"} style={{ padding: 4, opacity: disabled ? 0.25 : 1 }}>
      <Ionicons name={dir === "back" ? "chevron-back" : "chevron-forward"} size={22} color={c.ink} />
    </Pressable>
  );
}

function DayCell({ k, studied, kept, today, future }: { k: string | null; studied: boolean; kept: boolean; today: boolean; future: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: `${100 / 7}%`, aspectRatio: 1, alignItems: "center", justifyContent: "center" }}>
      {k && (
        <View style={{
          width: "84%", aspectRatio: 1, borderRadius: 999, alignItems: "center", justifyContent: "center",
          backgroundColor: studied ? c.flame : kept ? KEPT_BLUE : "transparent",
          borderWidth: today ? 2 : 0, borderColor: c.navy,
        }}>
          <T size={14} weight={studied || kept || today ? "bold" : "regular"} color={studied ? "navyInk" : future ? "muted" : "ink2"} style={kept ? { color: "#ffffff" } : future ? { opacity: 0.5 } : undefined}>{Number(k.slice(8))}</T>
        </View>
      )}
    </View>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return <Row gap={5} style={{ flexWrap: "nowrap" }}>{swatch}<T size={12} color="muted">{label}</T></Row>;
}
