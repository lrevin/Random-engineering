import {useRewardStatus} from "@/lib/useRewardStatus";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useApp } from "@/lib/app-state";
import { sfx } from "@/lib/sfx";
import { readExamStore } from "@/lib/exam";
import { ATTENDANCE, NO_EXTRA, PERIODS, questKey, questsFor, type Period, type Quest, type QuestExtra } from "@/lib/quests";
import { readDone } from "@/lib/review";
import { questDateKey } from "@/lib/quest-time";
import { radius, raised, useColors } from "@/theme";
import { Icon } from "./Icon";
import { T, tap } from "./ui";

/** 한 기간(일일·주간·이달)의 퀘스트 + 받은 상태 */
export function useQuests(period: Period) {
  const { mode, records, questClaims, claimQuest, premium } = useApp();
  // 프리미엄 퀘스트는 모의고사 결과·해결한 오답도 봄 (화면에 돌아올 때마다 다시 읽음)
  const [extra, setExtra] = useState<QuestExtra>(NO_EXTRA);
  useFocusEffect(useCallback(() => {
    if (period !== "premium") return;
    let alive = true;
    Promise.all([readExamStore(), readDone()]).then(([s, d]) => { if (alive) setExtra({ exams: s.results, solvedAt: Object.values(d) }); });
    return () => { alive = false; };
  }, [period]));
  /** 프리미엄 탭인데 무료 회원이면 잠김 (진행은 보이지만 보상은 못 받음) */
  const locked = period === "premium" && !premium;
  // 날짜가 바뀌면 다음 렌더 때 새 기간으로 계산됨
  const day = questDateKey(new Date());
  const {rewards,error}=useRewardStatus();
  const localQuests = useMemo(() => questsFor(period, records, new Date(), extra), [period, records, day, extra]); // eslint-disable-line react-hooks/exhaustive-deps
  const quests=mode==='user'&&period==='premium'?(rewards?.premiumQuests??[]):localQuests;
  const keyFor=(id:string)=>mode==='user'&&period==='premium'?(id==='bonus'?rewards?.premiumBonusKey:rewards?.premiumQuests.find(q=>q.id===id)?.claimKey)??questKey(period,id):questKey(period,id);
  const claimed = (id: string) => questClaims.includes(keyFor(id));
  const doneCount = quests.filter((q) => q.done).length;
  const allDone = quests.length>0 && doneCount === quests.length;
  const bonusClaimed = claimed("bonus");
  // 출석은 일일 탭에만 (3개 모두 끝내기에는 안 셈)
  const attendance = period === "day" ? ATTENDANCE : null;
  const ready = locked ? 0 : quests.filter((q) => q.done && !claimed(q.id)).length + (allDone && !bonusClaimed ? 1 : 0) + (attendance && !claimed(attendance.id) ? 1 : 0);
  const bonus = PERIODS[period].bonus;
  return {
    quests, claimed, doneCount, allDone, bonusClaimed, ready, bonus, attendance, locked,
    /** 서버에서 퀘스트를 아직 못 읽었을 때 목록 대신 보일 글 */
    empty: quests.length ? "" : error || "불러오는 중이에요",
    claim: async (q: Quest) => {
      const ok = !locked && q.done && await claimQuest(keyFor(q.id), q.reward);
      if (ok) sfx("gear");
      return ok;
    },
    claimBonus: async () => {
      const ok = !locked && allDone && await claimQuest(keyFor("bonus"), bonus);
      if (ok) sfx("chest");
      return ok;
    },
  };
}

/** 진행 막대 + 오른쪽에 7 / 10 (다크 모드에서도 잘 보이게 숫자는 막대 밖에) */
export function ProgressBar({ value, goal, color, height = 14, unit = "" }: { value: number; goal: number; color?: string; height?: number; unit?: string }) {
  const c = useColors();
  const p = Math.min(1, goal ? value / goal : 0);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ flex: 1, height, borderRadius: radius.pill, backgroundColor: c.chip, overflow: "hidden" }}>
        <View style={{ width: `${Math.round(p * 100)}%`, height: "100%", backgroundColor: color ?? c.gold, borderRadius: radius.pill }} />
      </View>
      <T size={12} weight="bold" color={p >= 1 ? "success" : "ink2"}>{Math.min(value, goal).toLocaleString()} / {goal.toLocaleString()}{unit}</T>
    </View>
  );
}

/** 퀘스트 한 줄: 그림 + 이름 · 보상 + 얇은 진행 막대 (다 하면 받기 버튼) */
export function QuestRow({ q, claimed, onClaim, first, locked, color }: { q: Quest; claimed: boolean; onClaim: () => void; first?: boolean; locked?: boolean; color: string }) {
  const c = useColors();
  const can = q.done && !claimed && !locked;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <View style={{ width: 44, height: 44, borderRadius: radius.sm, backgroundColor: color + "26", alignItems: "center", justifyContent: "center" }}>
        <Icon name={q.icon} size={26} color={color} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T size={15} weight="bold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} color={claimed ? "muted" : "ink"} style={{ flex: 1 }}>{q.title}</T>
          {claimed ? <Icon name="check" size={18} color={c.success} /> : !can && (
            <>
              {locked && <Icon name="lock" size={14} color={c.muted} />}
              <Icon name="gear" size={17} />
              <T size={14} weight="bold">+{q.reward}</T>
            </>
          )}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.chip, overflow: "hidden" }}>
            <View style={{ width: `${Math.round(Math.min(1, q.value / q.goal) * 100)}%`, height: "100%", borderRadius: 3, backgroundColor: color }} />
          </View>
          <T size={12} color="muted">{Math.min(q.value, q.goal).toLocaleString()} / {q.goal.toLocaleString()}{q.unit}</T>
        </View>
      </View>
      {can && (
        <Pressable onPress={() => { tap(); onClaim(); }} accessibilityRole="button" accessibilityLabel={`${q.title}, 보상 톱니바퀴 ${q.reward}개 받기`}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 9, borderRadius: radius.sm, backgroundColor: c.accent, ...raised(c.accentDeep, pressed, 3) })}>
          <Icon name="gear" size={17} />
          <T size={14} weight="bold" color="accentInk">+{q.reward} 받기</T>
        </Pressable>
      )}
    </View>
  );
}
