import {useRewardStatus} from "@/lib/useRewardStatus";
import { router } from "expo-router";
import { HomeIntro, useHomeIntroFirstTime } from "@/components/HomeIntro";
import { domainById } from "@/data";
import { dailyTopic } from "@/lib/daily";
import { TodayRow } from "@/components/TodayRow";
import { useMemo, useRef, useState } from "react";
import { Animated, Pressable, useWindowDimensions, View, type ViewStyle } from "react-native";
import { TierBadge } from "@/components/Rank";
import { SlotReel } from "@/components/Slot";
import { DrawMachine, usesOwnReveal } from "@/components/machines/DrawMachine";
import { useMachines } from "@/lib/machines";
import { MachineStage } from "@/components/machines/Stage";
import { useMilestones } from "@/components/Milestones";
import { DrawOptionsButton } from "@/components/DrawOptions";
import { Badge, Btn, Card, levelTone, Row, Screen, T } from "@/components/ui";
import { inInterests, levelText, TOPICS, type Topic } from "@/data";
import { useApp } from "@/lib/app-state";
import { studyMinutesFor } from "@/lib/economy";
import { prefetchQuiz } from "@/lib/quiz";
import { domainMastery, MAX_LEVEL, maxRpFor, TIERS, topicMastery, userLevel } from "@/lib/rank";
import { calcStreak } from "@/lib/stats";
import { useColors } from "@/theme";
import { DomainIcon, Icon } from "@/components/Icon";
import { Avatar } from "@/components/ProfileLook";
import { useProfileLook } from "@/lib/profile-look";
import { compactNumber } from "@/lib/responsive";

type LevelFilter = "0" | "1" | "2" | "3"; // 0 = 전체

export default function Home() {
  const { mode, catalogVersion, prefs, records, active, setActive, updatePrefs, xp, keptDays, freezes, premium, uid } = useApp();
  const look = useProfileLook();
  const lv = userLevel(xp);
  // 처음 설정을 마치고 홈에 처음 오면 사용법 안내
  const [introFirst, doneIntro] = useHomeIntroFirstTime();
  const studyMin = studyMinutesFor(prefs.studyMinutes, premium);
  const c = useColors();
  const milestones = useMilestones();
  // 세로가 짧은 폰(약 760dp 미만)은 칸 사이 간격을 줄여 슬롯머신 자리를 더 줌
  const winH = useWindowDimensions().height;
  const short = winH < 760;
  // 아주 짧은 폰(약 700dp 미만, 16:9 구형 등): 오늘 칸 그림 · 레버 · 버튼을 줄이고 주제 설명 줄을 숨김
  const tiny = winH < 700;
  const padBottom = short ? 10 : 16;
  // 뽑기 배경 자리: 오늘의 주제 · 퀘스트 · 복습 버튼 뒤에서 탭 바 바로 위까지
  const { stage } = useMachines();
  const [cards, setCards] = useState(0);
  const [drawBox, setDrawBox] = useState({ y: 0, h: 0 });
  const above = drawBox.y - cards + 6;
  // 슬롯머신 릴 창의 실제 높이: 뽑은 주제를 보여 줄 때 창 높이에 맞춰 넣을 줄만 고름 (넘치면 잘리므로)
  const [slotH, setWinH] = useState(300);
  const fit = {
    badges: slotH >= 120,
    en: slotH >= 200,
    hint: slotH >= 250,
    tier: slotH >= 290,
    titleSize: slotH >= 200 ? 34 : slotH >= 140 ? 30 : 26,
  };
  const [level, setLevel] = useState<LevelFilter>(String(prefs.level) as LevelFilter);
  // 설정에서 기본 난이도를 바꾸면 필터도 따라가게 함
  const [prefLevel, setPrefLevel] = useState(prefs.level);
  if (prefLevel !== prefs.level) {
    setPrefLevel(prefs.level);
    setLevel(String(prefs.level) as LevelFilter);
  }
  const [includeMastered, setIncludeMastered] = useState(false);
  const [shown, setShown] = useState<Topic | null>(null);
  const [drawn, setDrawn] = useState<Topic | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [pop] = useState(() => new Animated.Value(1));
  const [reel, setReel] = useState<{ key: number; names: string[]; pick: Topic } | null>(null);

  const { streak } = calcStreak(records, new Date(), keptDays);
  // 많이 푼 주제 = 그 주제에서 누적 정답 50개 + 만점 1번 이상. 같은 개념이 여러 분야에 있을 수 있어서(예: 레이놀즈 수) 이름으로도 확인
  const mastered = useMemo(() => {
    const set = new Set<string>();
    for (const id of new Set(records.map((r) => r.topicId))) {
      if (topicMastery(id, records).index !== TIERS.length - 1) continue;
      set.add(id);
      const ko = records.find((r) => r.topicId === id)?.topicKo;
      if (ko) set.add(ko);
    }
    return set;
  }, [records]);

  // 오늘의 주제는 홈 위 칸에서 따로 보여 주므로 슬롯머신 후보에서 뺌
  const today = new Date().toDateString();
  const {rewards}=useRewardStatus();
  const localDaily = useMemo(() => dailyTopic(uid, prefs.interests), [catalogVersion, uid, prefs.interests, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const daily=mode==='user'?TOPICS.find(t=>t.id===rewards?.daily.topicId):localDaily;
  const inScope = useMemo(() => {
    void catalogVersion; // Invalidate selections when the shared catalog changes.
    const seen = new Set<string>();
    return TOPICS.filter((t) => {
      if (daily && (t.id === daily.id || t.ko === daily.ko)) return false;
      if (!inInterests(t, prefs.interests) || (level !== "0" && t.lv !== Number(level))) return false;
      if (seen.has(t.ko)) return false; // 여러 분야에 겹치는 개념은 한 번만
      seen.add(t.ko);
      return true;
    });
  }, [catalogVersion, prefs.interests, level, daily]);
  const pool = useMemo(
    () => (includeMastered ? inScope : inScope.filter((t) => !mastered.has(t.id) && !mastered.has(t.ko))),
    [inScope, includeMastered, mastered],
  );

  /** 버튼으로 뽑을 때도 슬롯머신 레버가 내려갔다 올라오며 뽑힘 (레버가 없으면 바로 뽑기) */
  const pullLever = useRef<(() => void) | null>(null);
  /** 슬롯머신이 아닌 기계(쿠지 · 캡슐 · 사탕)는 릴 대신 기계가 직접 뽑는 연출을 하고, 종이가 펼쳐질 때 주제를 정함 */
  const ownReveal = usesOwnReveal(useMachines().active);
  const drawByButton = () => (pullLever.current ? pullLever.current() : draw());
  const draw = () => {
    if (spinning) return;
    if (!pool.length) {
      setDrawn(null);
      setShown(null);
      return;
    }
    let candidates = pool;
    if (drawn && pool.length > 1) candidates = pool.filter((t) => t.id !== drawn.id);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    // 릴에 올릴 이름들: 맨 앞이 당첨(마지막에 멈출 주제), 뒤는 굴러가며 지나갈 주제들
    const reelPool = pool.length >= 8 ? pool : TOPICS;
    const names = [pick.ko, ...Array.from({ length: 28 }, () => reelPool[Math.floor(Math.random() * reelPool.length)].ko)];
    setReel({ key: Date.now(), names, pick });
    setSpinning(true);
    setDrawn(null);
  };

  const landed = (pick: Topic) => {
    setShown(pick);
    setDrawn(pick);
    setSpinning(false);
    setReel(null);
    pop.setValue(0.9);
    Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  };

  const start = () => {
    if (!drawn || active) return;
    prefetchQuiz(drawn); // 공부 시작을 누른 즉시 이 주제의 AI 문제 만들기 + 검수 시작
    setActive({
      topicId: drawn.id, stage: "study", memo: "",
      studyTotal: studyMin * 60, studyLeft: studyMin * 60, studyUsed: 0,
      quizOnly: false, quiz: null, result: null, startedAt: new Date().toISOString(), endAt: null,
    });
    router.push("/study");
  };

  const emptyText = !prefs.interests.length
    ? "관심 분야를 먼저 골라 주세요."
    : !pool.length
      ? includeMastered ? "조건에 맞는 주제가 없어요." : "이 조건의 주제를 모두 충분히 풀었어요!\n'많이 푼 주제 포함'을 눌러 보세요."
      : "레버를 당기거나 버튼을 눌러\n오늘의 주제를 뽑아 보세요";

  return (
    // 스크롤 없이 한 화면: 위 칸들은 제 크기, 슬롯머신이 남는 높이를 채우며 줄어듦
    <Screen edges={["top"]} contentStyle={{ gap: short ? 10 : 14, paddingTop: short ? 10 : 14, paddingBottom: padBottom }}>
      <HomeIntro open={introFirst && !active} onClose={doneIntro} />
      {/* 맨 위 한 줄: 프로필(캐릭터 · 닉네임 · 레벨 · 남은 XP) | 연속 일수 · 보호권 */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Pressable onPress={() => router.push("/profile")} accessibilityRole="button" accessibilityLabel={`내 프로필, ${prefs.nickname || "나"}, ${lv.level}레벨`}
          style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ borderRadius: 24, borderWidth: 2, borderColor: c.gold }}>
            <Avatar id={look.avatar} name={prefs.nickname || "나"} size={40} />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <T size={16} weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>{prefs.nickname || "나"}</T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingLeft: 5, paddingRight: 8, paddingVertical: 1, borderRadius: 10, backgroundColor: c.goldSoft }}>
                <Icon name="star" size={14} />
                <T size={12} weight="bold" numberOfLines={1}>{lv.level >= MAX_LEVEL ? "MAX" : `${lv.level}레벨`}</T>
              </View>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1, maxWidth: 90, height: 7, borderRadius: 4, backgroundColor: c.chip, overflow: "hidden" }}>
                <View style={{ width: `${Math.round(lv.progress * 100)}%`, height: "100%", backgroundColor: c.gold }} />
              </View>
              <T size={12} color="muted" numberOfLines={1}>{lv.need ? `${compactNumber(lv.toNext)} XP 남음` : "최고 레벨"}</T>
            </View>
          </View>
        </Pressable>
        <Pressable onPress={() => router.push("/streak")} hitSlop={8} accessibilityRole="button" accessibilityLabel={`연속 ${streak}일, 보호권 ${freezes}개. 연속 학습 달력 보기`}
          style={{ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44 }}>
          <View>
            <Icon name="flame" size={24} style={{ opacity: streak ? 1 : 0.4 }} />
            {/* 받을 연속 기록 보상이 있으면 점 */}
            {milestones.ready > 0 && <View style={{ position: "absolute", right: -2, top: -1, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent }} />}
          </View>
          <T size={13} color="ink2">연속 <T size={16} weight="bold" color={streak ? "flame" : "muted"}>{streak}일</T></T>
          {freezes > 0 && <><Icon name="shield" size={20} style={{ marginLeft: 4 }} /><T size={15} weight="bold" color="ink2">{freezes}</T></>}
        </Pressable>
      </View>

      {/* 배경 그림보다 위에 보이게 (배경은 아래 뽑기 칸에서 위로 넘쳐 그려짐) */}
      <View style={{ zIndex: 1, gap: short ? 10 : 14 }} onLayout={(e) => setCards(e.nativeEvent.layout.y)}>
      <TodayRow compact={short} />

      {active && (
        <Pressable onPress={() => router.push(`/${active.stage}`)}>
          <Card style={{ backgroundColor: c.accentSoft, borderColor: c.accent, paddingVertical: 12 }}>
            <T weight="semibold" color="accent">{active.stage === "result" ? "끝낸 공부가 있어요 → 결과 보기" : "진행 중인 주제가 있어요 → 이어서 하기"}</T>
          </Card>
        </Pressable>
      )}
      </View>

      {/* 주제 카드 ~ 버튼: 남는 세로 공간을 모두 쓰고, 슬롯머신이 그 안에서 늘고 줄어듦 */}
      <View style={{ flex: 1, minHeight: 0, gap: short ? 8 : 14 }} onLayout={(e) => setDrawBox({ y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}>
        {/* 뽑기 기계 자리: 기계는 늘 이 칸 안에서만 그려짐 (나중에 기계 외형을 바꿔도 다른 화면 요소를 밀어내지 않게) */}
        <MachineStage area={{ above, height: above + drawBox.h + padBottom, front: (short ? 8 : 14) - padBottom }}>
        <DrawMachine fill compact={tiny} revealed={!!shown} onWindowHeight={setWinH} spinning={spinning} onPull={draw} pullRef={pullLever} onLand={() => { if (reel) landed(reel.pick); }} disabled={spinning || !pool.length || !!active}>
          {spinning && reel && !ownReveal ? (
            <SlotReel key={reel.key} names={reel.names} onDone={() => landed(reel.pick)} />
          ) : shown ? (
            <Animated.View style={{ alignItems: "center", gap: 8, transform: [{ scale: pop }] }}>
              {fit.badges && (
                <Row gap={6} style={{ justifyContent: "center" }}>
                  <Badge label={shown.categoryName} icon={<DomainIcon id={shown.domain} size={20} />} />
                  <Badge label={levelText(shown.lv)} tone={levelTone(shown.level)} />
                </Row>
              )}
              <T size={fit.titleSize} weight="bold" center color={spinning ? "ink2" : "ink"} numberOfLines={fit.en ? 2 : 1} adjustsFontSizeToFit style={{ letterSpacing: -0.8, lineHeight: Math.round(fit.titleSize * 1.3) }}>
                {shown.ko}
              </T>
              {!spinning && (
                <>
                  {fit.en && <T size={14} color="muted" center numberOfLines={1}>{shown.en}</T>}
                  {fit.hint && <T size={16} color="ink2" center numberOfLines={2} style={{ marginTop: 4 }}>{shown.hint}</T>}
                  {fit.tier && (
                    <Row gap={8} style={{ justifyContent: "center", marginTop: 4 }}>
                      <TierBadge index={domainMastery(shown.domain, records).index} prefix={domainById(shown.domain)?.name} size="sm" />
                      <T size={12} color="muted">퀴즈 최대 +{maxRpFor(shown)} XP</T>
                    </Row>
                  )}
                </>
              )}
            </Animated.View>
          ) : (
            // 줄을 정해 둔 안내 문구: 좁은 폰에서 단어 중간이 끊기지 않게 글자를 줄여서 맞춤
            <T size={tiny ? 15 : 17} color="muted" center numberOfLines={emptyText.split("\n").length} adjustsFontSizeToFit minimumFontScale={0.8}>{emptyText}</T>
          )}
        </DrawMachine>
        </MachineStage>

        <View style={{ gap: short ? 8 : 10 }}>
          {/* 맨 아래 줄: 왼쪽 네모 '조건' 버튼(난이도 · 많이 푼 주제 포함 · 관심 분야) + 주제 뽑기 / 공부 시작 · 다시 뽑기 */}
          {/* 버튼 줄 높이를 고정: 뽑기 전 · 도는 중 · 뽑은 뒤 버튼이 바뀌어도 위의 슬롯머신 칸 크기가 그대로 */}
          <View style={{ flexDirection: "row", alignItems: "stretch", gap: 8, height: short ? 58 : 72 }}>
            <DrawOptionsButton
              large={!short}
              level={Number(level) as typeof prefs.level}
              onLevel={(v) => { setLevel(String(v) as LevelFilter); updatePrefs({ level: v }).catch(() => {}); }}
              includeMastered={includeMastered}
              onIncludeMastered={setIncludeMastered}
              interests={prefs.interests}
              candidates={pool.length}
            />
            {drawn && !spinning && !active ? (
              // 뽑은 뒤: '공부 시작'과 '다시 뽑기'를 한 줄에 나란히 (세로로 쌓으면 슬롯머신 창이 너무 작아짐)
              // 조건 버튼까지 세 개라 글자는 한 단계 작게, 좌우 여백은 좁게 (높이는 옆 버튼에 맞춰 늘어남)
              <>
                <Btn title={`${studyMin}분 공부 시작`} variant="accent" size="md" onPress={start} style={{ flex: 3, ...DRAWN_BTN }} />
                <Btn title="다시 뽑기" variant="outline" size="md" onPress={drawByButton} style={{ flex: 2, ...DRAWN_BTN }} />
              </>
            ) : (
              <Btn
                title={spinning ? "뽑는 중…" : "주제 뽑기"}
                icon={spinning ? undefined : <Icon name="dice" size={24} />}
                variant="primary"
                size={short ? "md" : "lg"}
                onPress={drawByButton}
                disabled={spinning || !pool.length || !!active}
                style={{ flex: 1, ...(stage !== "none" && (spinning || !pool.length || active) ? { opacity: 0.8 } : null) }}
              />
            )}
          </View>
          {active && <T size={13} color={stage === "none" ? "muted" : "ink2"} center style={stage === "none" ? undefined : { backgroundColor: c.paper, borderRadius: 10, overflow: "hidden", paddingVertical: 3 }}>{active.stage === "result" ? "결과를 확인한 뒤 새로 뽑을 수 있어요." : "진행 중인 주제를 끝내거나 그만둔 뒤 새로 뽑을 수 있어요."}</T>}
        </View>
      </View>
    </Screen>
  );
}

/** 뽑은 뒤 두 버튼: 좁은 폭에서도 글자가 한 줄에 들어가게 */
const DRAWN_BTN: ViewStyle = { paddingHorizontal: 8 };
