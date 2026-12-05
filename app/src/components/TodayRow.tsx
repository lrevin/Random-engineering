import {useRewardStatus} from "@/lib/useRewardStatus";
import {topicById} from "@/data";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";
import { domainById, levelText, type Topic } from "@/data";
import { finishedTopics, readCachedActivity } from "@/lib/activity-cache";
import { useApp } from "@/lib/app-state";
import { domainMastery, maxRpFor, TIERS } from "@/lib/rank";
import { DAILY_MIN_CORRECT, DAILY_TOPIC_GEARS, dailyDone, dailyKey, dailyTopic } from "@/lib/daily";
import { studyMinutesFor } from "@/lib/economy";
import { updateHomeWidget } from "@/lib/home-widget";
import { prefetchQuiz } from "@/lib/quiz";
import { addDays, calcStreak, dateKey } from "@/lib/stats";
import { dueTopics, readRecallLog, type RecallLog } from "@/lib/recall";
import { radius, raised, shadow, useColors } from "@/theme";
import { useQuests } from "./Quests";
import { DomainIcon, Icon, TierIcon } from "./Icon";
import { Btn, T, tap } from "./ui";

/** 홈의 세 칸: 왼쪽 큰 칸 오늘의 주제 | 오른쪽 위아래로 퀘스트 · 오늘의 복습 */
export function TodayRow({ compact }: { compact?: boolean } = {}) {
  const { mode, catalogVersion, records, active, setActive, prefs, premium, questClaims, claimQuest, uid, keptDays, freezes } = useApp();
  const c = useColors();
  const day = new Date().toDateString();
  const {rewards}=useRewardStatus();
  const localTopic = useMemo(() => dailyTopic(uid, prefs.interests), [catalogVersion, uid, prefs.interests, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const topic=mode==='user'?topicById(rewards?.daily.topicId??''):localTopic;
  const done = mode==='user'?!!rewards?.daily.done:dailyDone(topic??null, records);
  const rewardKey=mode==='user'&&rewards?`daily-topic:${rewards.day}`:dailyKey();
  const claimed = questClaims.includes(rewardKey);
  // 홈 화면 위젯: 연속 일수는 오늘 공부했으면 내일까지, 아니면 오늘까지(보호권 수만큼 더) 이어짐
  useEffect(() => {
    const today = dateKey(new Date()), s = calcStreak(records, new Date(), keptDays);
    updateHomeWidget({ streak: s.streak, aliveUntil: addDays(today, (s.today ? 1 : 0) + freezes), day: today, topic: topic?.ko ?? "", done });
  }, [records, keptDays, freezes, topic, done, day]);
  const [log, setLog] = useState<RecallLog>({});
  const [open, setOpen] = useState(false);
  /** 회원: 끝냈지만 아직 서버로 보내기 전인 복습 주제 */
  const [finished, setFinished] = useState<string[]>([]);
  useFocusEffect(useCallback(() => {
    readRecallLog().then(setLog);
    if (mode === "user") readCachedActivity("recall").then((x) => setFinished(finishedTopics(x))).catch(() => {});
  }, [mode]));
  const localDue = useMemo(() => dueTopics(records, log).length, [records, log]);
  const due=mode==='user'?(rewards?.recall.filter(t=>!finished.includes(t.topicId)).length??0):localDue;
  // 퀘스트 칸: 오늘 진행 + 일일·주간·이달·프리미엄 보상 중 받을 것
  const q = useQuests("day");
  const w = useQuests("week");
  const m = useQuests("month");
  const p = useQuests("premium");
  const ready = q.ready + w.ready + m.ready + p.ready;

  const onDaily = () => {
    tap();
    if (!topic) return router.push("/interests");
    if (done && !claimed) {
      claimQuest(rewardKey, DAILY_TOPIC_GEARS);
      return;
    }
    if (done || active) return;
    setOpen(true);
  };

  const startDaily = () => {
    if (!topic) return;
    setOpen(false);
    const min = studyMinutesFor(prefs.studyMinutes, premium);
    prefetchQuiz(topic);
    setActive({
      topicId: topic.id, stage: "study", memo: "",
      studyTotal: min * 60, studyLeft: min * 60, studyUsed: 0,
      quizOnly: false, quiz: null, result: null, startedAt: new Date().toISOString(), endAt: null,
    });
    router.push("/study");
  };

  /** 오른쪽 작은 칸: 왼쪽 그림 + 오른쪽 이름 · 값 · 아래 한 줄 */
  const side = (to: "/quests" | "/recall", a11y: string, hot: boolean, icon: ReactNode, label: string, value: string, sub: string, subColor: "accent" | "success" | "muted" | "ink2") => (
    <Pressable onPress={() => { tap(); router.push(to); }} accessibilityRole="button" accessibilityLabel={a11y}
      style={({ pressed }) => ({
        flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: compact ? 4 : 7,
        borderRadius: radius.md, borderWidth: 1, borderColor: hot ? c.accent : c.line, backgroundColor: c.paper,
        ...raised(hot ? c.accentDeep : c.paperEdge, pressed, 3), ...(!pressed ? shadow(c, 1) : null),
      })}>
      {icon}
      <View style={{ flex: 1, minWidth: 0 }}>
        {!compact && <T size={11} color="muted" numberOfLines={1} style={{ lineHeight: 15 }}>{label}</T>}
        <T size={15} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: 20 }}>{value}</T>
        <T size={11} weight="semibold" color={subColor} numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: 15 }}>{sub}</T>
      </View>
    </Pressable>
  );

  // 큰 칸은 슬롯머신 몸통과 같은 짙은 테마색이라 글자는 늘 밝은색
  const light = { color: "#fffaf0" }, soft = { color: "rgba(255,250,240,0.78)" };
  const title = topic?.ko ?? "관심 분야를 골라 주세요";
  // 이름이 길어 두 줄이 되면 글자와 그림을 줄여 서로 겹치지 않게
  const long = title.length > 8;
  const titleSize = compact ? (long ? 15 : 18) : long ? 18 : 23;
  const art = compact ? (long ? 28 : 38) : long ? 44 : 54;
  const claimable = !!topic && done && !claimed;

  return (
    <View style={{ flexDirection: "row", gap: 10, height: compact ? 108 : 142 }}>
      {topic && <DailySheet open={open} topic={topic} minutes={studyMinutesFor(prefs.studyMinutes, premium)} onClose={() => setOpen(false)} onStart={startDaily} />}
      {/* 왼쪽 큰 칸: 오늘의 주제 */}
      <Pressable onPress={onDaily} accessibilityRole="button" accessibilityLabel={topic ? `오늘의 주제 ${topic.ko}` : "관심 분야 고르기"}
        style={({ pressed }) => ({
          flex: 1.3, minWidth: 0, padding: compact ? 10 : 14, borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.slot,
          ...(c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null),
          ...(c.mode === "dark" ? { borderWidth: 1, borderColor: c.line2 } : null),
          ...raised(claimable ? c.accent : c.slotEdge, pressed, 4), ...(!pressed ? shadow(c, 2) : null),
        })}>
        {topic && <DomainIcon id={topic.domain} size={art} style={{ position: "absolute", right: 12, bottom: compact ? 8 : 12 }} />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name="star" size={16} />
          <T size={12} weight="semibold" numberOfLines={1} style={soft}>오늘의 주제</T>
        </View>
        {/* 한글이 글자 단위로 끊기지 않게 단어마다 따로 놓음 (최대 두 줄) */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 5, marginTop: 2, maxHeight: Math.round(titleSize * 1.3) * 2, overflow: "hidden" }}>
          {title.split(" ").map((x, i) => (
            <T key={i} size={titleSize} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ ...light, lineHeight: Math.round(titleSize * 1.3), maxWidth: "100%" }}>{x}</T>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        {topic ? (
          <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, ...(claimable ? { backgroundColor: c.accent, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2 } : null) }}>
            <Icon name={claimed ? "check" : "gear"} size={16} color={claimed ? "#fffaf0" : undefined} />
            <T size={13} weight="bold" style={claimable ? { color: c.accentInk } : light}>{claimed ? "완료" : claimable ? `받기 +${DAILY_TOPIC_GEARS}` : `+${DAILY_TOPIC_GEARS}`}</T>
          </View>
        ) : <T size={13} weight="semibold" style={light}>고르러 가기 ›</T>}
      </Pressable>
      {/* 오른쪽: 퀘스트 · 복습 */}
      <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
        {side("/quests", `퀘스트 ${q.doneCount}/${q.quests.length} 완료${ready ? `, 받을 보상 ${ready}개` : ""}`, ready > 0,
          <Icon name={q.allDone && q.bonusClaimed ? "chest-open" : "chest"} size={compact ? 26 : 32} />, "퀘스트",
          compact ? `퀘스트 ${q.doneCount}/${q.quests.length}` : `오늘 ${q.doneCount} / ${q.quests.length}`,
          ready ? `받을 보상 ${ready}개 ›` : q.allDone ? "오늘 완료!" : "보러 가기 ›",
          ready ? "accent" : q.allDone ? "success" : "ink2")}
        {side("/recall", `오늘 복습할 주제 ${due}개`, due > 0,
          <Icon name={due ? "book" : "check"} size={compact ? 26 : 32} color={due ? undefined : c.success} />, "오늘의 복습",
          compact ? (due ? `복습 ${due}개` : "복습 완료") : due ? `${due}개 주제` : "다 했어요",
          due ? "복습하기 ›" : "내일 또 만나요", due ? "accent" : "muted")}
      </View>
    </View>
  );
}

/** 오늘의 주제 카드: 주제(가운데) → 분야 · 난이도 → 설명 → 보상 표 → 내 숙련도 → 공부 시작 */
function DailySheet({ open, topic, minutes, onClose, onStart }: { open: boolean; topic: Topic; minutes: number; onClose: () => void; onStart: () => void }) {
  const c = useColors();
  const { records } = useApp();
  const tier = domainMastery(topic.domain, records).index;
  /** 한글이 글자 단위로 끊기지 않게 단어마다 따로 놓음 */
  const words = (text: string, render: (word: string, i: number) => ReactNode, center?: boolean) => (
    <View accessible accessibilityLabel={text} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 5, justifyContent: center ? "center" : "flex-start" }}>
      {text.split(" ").map(render)}
    </View>
  );
  const reward = (icon: "star" | "gear", label: string, value: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 }}>
      <Icon name={icon} size={20} />
      <T size={14} style={{ flex: 1 }}>{label}</T>
      <T size={14} weight="bold">{value}</T>
    </View>
  );
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(10,14,26,0.55)", justifyContent: "center", padding: 20 }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: c.paper, borderRadius: radius.lg, padding: 22, paddingBottom: 10, gap: 14, borderTopWidth: 5, borderTopColor: c.gold, maxWidth: 400, width: "100%", alignSelf: "center", ...shadow(c, 3) }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name="star" size={20} />
            <T size={14} weight="semibold" color="ink2">오늘의 주제</T>
          </View>
          <View style={{ gap: 2 }}>
            {words(topic.ko, (w, i) => <T key={i} size={28} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: 38, maxWidth: "100%" }}>{w}</T>, true)}
            <T size={13} color="muted" center>{topic.en}</T>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <DomainIcon id={topic.domain} size={22} />
            <T size={13} color="ink2" style={{ flexShrink: 1 }}>{topic.categoryName}  ·  {levelText(topic.lv)}</T>
          </View>
          {words(topic.hint, (w, i) => <T key={i} size={17} style={{ lineHeight: 27 }}>{w}</T>)}
          <View style={{ backgroundColor: c.goldSoft, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 2 }}>
            {reward("star", "퀴즈 보상", `최대 ${maxRpFor(topic)} XP`)}
            <View style={{ height: 1, backgroundColor: c.line2 }} />
            {reward("gear", `${DAILY_MIN_CORRECT}문제 이상 정답`, `톱니바퀴 ${DAILY_TOPIC_GEARS}개`)}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T size={12} color="muted">내 숙련도  ·</T>
            {tier >= 0 && <TierIcon index={tier} size={18} />}
            <T size={12} color="muted" style={{ flexShrink: 1 }}>{domainById(topic.domain)?.name} {tier >= 0 ? TIERS[tier].name : "랭크 없음"}</T>
          </View>
          <View style={{ gap: 4 }}>
            <Btn title={`${minutes}분 공부 시작`} variant="primary" onPress={onStart} style={{ paddingVertical: 15 }} />
            <Btn title="나중에" variant="ghost" size="sm" onPress={onClose} style={{ minHeight: 44 }} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
