import { router, useFocusEffect, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BattleIntro, useBattleIntroFirstTime } from "@/components/BattleIntro";
import { Label, TopButton, useBattleColors, VsStage } from "@/components/BattleStage";
import { Icon, type IconName } from "@/components/Icon";
import { MatchOverlay } from "@/components/MatchOverlay";
import { T, tap } from "@/components/ui";
import { interestName } from "@/data";
import { useApp } from "@/lib/app-state";
import { BATTLE_TICKET_COST, BATTLE_XP_MAX, FREE_BATTLE_TICKETS } from "@/lib/economy";
import { userLevel } from "@/lib/rank";
import { sfx } from "@/lib/sfx";
import { getMatch, joinMatch, leaveMatch, serverNow, socialMessage, type MatchState } from "@/lib/social";
import { radius, raised } from "@/theme";

/** 매칭 대기 최대 시간 · 공부 시간 · 본 문제 수 (서버 규칙과 같음: docs/BATTLE_SYSTEM.md) */
const MATCH_WAIT_SEC = 180;
const MATCH_STUDY_MIN = 10;
const MATCH_QUESTIONS = 5;

/** 금색 큰 버튼: 할 일 | 드는 것 */
function GoldAction({ title, cost, icon, loading, disabled, onPress }: { title: string; cost?: string; icon?: IconName; loading?: boolean; disabled?: boolean; onPress: () => void }) {
  const ink = { color: "#33260c" };
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={loading || disabled} accessibilityRole="button" accessibilityLabel={cost ? `${title}, ${cost}` : title}
      style={({ pressed }) => ({
        minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md,
        backgroundColor: "#f6cd7c", experimental_backgroundImage: "linear-gradient(100deg, #ffdc95, #ecbb62)", opacity: disabled ? 0.45 : 1, ...raised("#b98a35", pressed, 4),
      })}>
      {loading ? <ActivityIndicator color="#33260c" /> : icon ? <Icon name={icon} size={24} /> : null}
      <T size={18} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ ...ink, flexShrink: 1 }}>{title}</T>
      {cost ? <View style={{ width: 1, height: 18, backgroundColor: "rgba(51,38,12,0.35)" }} /> : null}
      {cost ? <T size={14} weight="semibold" numberOfLines={1} style={ink}>{cost}</T> : null}
    </Pressable>
  );
}

/** 카드 아래 규칙 한 칸 */
function Rule({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name={icon} size={18} />
      <Label size={13} lines={1}>{label}</Label>
    </View>
  );
}

/**
 * 랜덤 매칭 배틀 대기 화면 (콘텐츠 탭에서 들어옴).
 * 처음 들어오면 배틀 안내를 한 번 보여 주고, ? 버튼으로 다시 볼 수 있음.
 * 매칭·배틀권·승패는 모두 서버가 처리하고, 이 화면은 상태를 2.5초마다 읽어 보여 줌.
 */
export default function Match() {
  const { mode, uid, prefs, xp, premium, freeTickets, boughtTickets, gears, buyBattleTicket, refreshWallet, walletNotice } = useApp();
  const k = useBattleColors();
  const panel: ViewStyle = { borderRadius: radius.lg, borderWidth: 1, borderColor: k.line, backgroundColor: k.panel, overflow: "hidden" };
  const focused = useIsFocused();
  const [match, setMatch] = useState<MatchState>({ status: "none" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(serverNow());
  // 이 화면에 처음 들어오면 설명을 한 번 보여 줌. ? 버튼으로 다시 볼 수 있음
  const firstTime = useBattleIntroFirstTime();
  const [intro, setIntro] = useState(false);
  const [introSeen, setIntroSeen] = useState(false);
  /** 기다리다 매칭되면 잠깐 상대를 보여 준 뒤 배틀 화면으로 */
  const [found, setFound] = useState<string | null>(null);
  const prevStatus = useRef("");
  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (mode !== "user" || running.current) return;
    running.current = true;
    try {
      const m = await getMatch();
      // 기다리던 매칭이 잡힘 → 상대 공개 + 효과음 → 배틀 화면 (처음 열 때 이미 잡혀 있던 건 이어하기 카드로)
      if (prevStatus.current === "waiting" && m.status === "matched") {
        const b = m.battle;
        sfx("match");
        setFound((b.from.uid === uid ? b.to : b.from).nickname);
        setTimeout(() => { setFound(null); router.push({ pathname: "/battle", params: { id: b.id } }); }, 1800);
      }
      prevStatus.current = m.status;
      setMatch(m);
      await refreshWallet();
      setNotice("");
    } catch (e) {
      setNotice(socialMessage(e));
    } finally {
      running.current = false;
    }
  }, [mode, uid, refreshWallet]);

  useFocusEffect(useCallback(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 2500);
    return () => clearInterval(t);
  }, [refresh]));

  const waiting = match.status === "waiting";
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(t);
  }, [waiting]);

  const join = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const m = await joinMatch();
      // 바로 잡혀도 다음 확인 때 상대 공개 연출이 나오게 "기다리는 중"으로 둠
      prevStatus.current = "waiting";
      setMatch(m.status === "matched" ? { status: "waiting", id: "", joinedAt: new Date(serverNow()).toISOString(), expiresAt: "" } : m);
      await refreshWallet();
      setNotice("");
      void refresh();
    } catch (e) {
      setNotice(socialMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (match.status !== "waiting" || !match.id || busy) return;
    setBusy(true);
    try {
      setMatch(await leaveMatch(match.id));
      prevStatus.current = "none";
      await refreshWallet();
      setNotice("매칭을 취소했어요. 배틀권은 돌려받았어요.");
    } catch (e) {
      setNotice(socialMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const buyTicket = async () => {
    setBusy(true);
    try { if (!await buyBattleTicket()) setNotice("톱니바퀴 또는 구매 한도를 확인해 주세요."); }
    finally { setBusy(false); }
  };

  const tickets = freeTickets + boughtTickets;
  const noTicket = !premium && tickets <= 0;
  const waitedSec = waiting ? Math.max(0, (now - Date.parse(match.joinedAt)) / 1000) : 0;

  const interests = prefs.interests.map(interestName);
  const opponent = match.status === "matched" ? (match.battle.from.uid === uid ? match.battle.to : match.battle.from) : null;

  /** 배틀권 칸의 큰 버튼: 상태에 따라 하나만 */
  const action = mode !== "user" ? (
    <GoldAction title="로그인하고 배틀하기" onPress={() => router.push("/signup")} />
  ) : opponent && match.status === "matched" ? (
    <GoldAction title={`${opponent.nickname}님과 배틀 이어하기`} icon="swords" onPress={() => router.push({ pathname: "/battle", params: { id: match.battle.id } })} />
  ) : noTicket ? (
    <GoldAction title="배틀권 사기" cost={`톱니바퀴 ${BATTLE_TICKET_COST}개`} icon="gear" loading={busy} disabled={gears < BATTLE_TICKET_COST} onPress={buyTicket} />
  ) : (
    <GoldAction title={busy ? "매칭 준비하는 중" : "랜덤 매칭 시작"} cost={premium ? undefined : "배틀권 1개 사용"} loading={busy} onPress={join} />
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, ...k.bg }}>
      {focused && <StatusBar style={k.bar} />}
      <BattleIntro open={intro || (firstTime && !introSeen)} onClose={() => { setIntro(false); setIntroSeen(true); }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 12, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <TopButton label="뒤로" onPress={() => router.back()}><Icon name="close" size={17} color={k.ink} /></TopButton>
        <View style={{ flex: 1 }}><Label size={22} bold lines={1}>랜덤 매칭 배틀</Label></View>
        <TopButton label="배틀 설명 보기" onPress={() => setIntro(true)}><Label size={19} bold>?</Label></TopButton>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 28, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {/* 나 VS 상대 · 규칙 */}
        <View style={panel}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 11 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: k.gold }} />
            <View style={{ flex: 1 }}><Label size={14} bold color={k.goldText}>{opponent ? "배틀 진행 중" : "매칭 준비"}</Label></View>
            <Label size={13} color={k.muted}>1 대 1 지식 배틀</Label>
          </View>
          <VsStage me={prefs.nickname || "나"} level={userLevel(xp).level} other={opponent?.nickname ?? null} otherSub={opponent ? "배틀 중" : "매칭되면 공개"} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-evenly", gap: 8, paddingHorizontal: 12, paddingVertical: 13 }}>
            <Rule icon="hourglass" label={`공부 ${MATCH_STUDY_MIN}분`} />
            <Rule icon="target" label={`${MATCH_QUESTIONS}문제`} />
            <Rule icon="trophy" label={`최대 ${BATTLE_XP_MAX} XP`} />
          </View>
        </View>

        {/* 배틀권 + 시작 */}
        <View style={{ ...panel, padding: 16, gap: 12 }}>
          {mode === "user" && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon name="ticket" size={30} />
              <View style={{ flex: 1 }}>
                <Label bold color={k.goldText}>배틀권 {premium ? "무제한" : `${tickets}개`}</Label>
                {!premium && <Label size={12} color={k.muted}>무료 {freeTickets} / {FREE_BATTLE_TICKETS} · 구매 {boughtTickets}개</Label>}
              </View>
              {!premium && !noTicket && (
                <Pressable onPress={() => { tap(); router.push("/items"); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="배틀권 더 사기">
                  <Label size={14} color={k.muted}>더 사기 ›</Label>
                </Pressable>
              )}
            </View>
          )}
          {action}
          {mode === "user" && noTicket && gears < BATTLE_TICKET_COST ? <Label size={13} color={k.goldText} center>톱니바퀴가 {BATTLE_TICKET_COST - gears}개 부족해요</Label> : null}
          {notice || walletNotice ? <Label size={13} color={k.goldText} center lines={3}>{notice || walletNotice}</Label> : null}
        </View>

        {/* 관심 분야 설정 (이 분야에서 상대와 주제를 찾음) */}
        <Pressable onPress={() => { tap(); router.push("/interests"); }} accessibilityRole="button" accessibilityLabel="관심 분야 설정"
          style={({ pressed }) => ({ ...panel, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13, ...(pressed ? { backgroundColor: k.line } : null) })}>
          <Icon name="globe" size={28} />
          <View style={{ flex: 1 }}>
            <Label size={15} bold>관심 분야 설정</Label>
            {interests.length ? <Label size={12} color={k.muted} lines={1}>{interests.slice(0, 3).join(" · ")}{interests.length > 3 ? ` 외 ${interests.length - 3}개` : ""}</Label> : null}
          </View>
          <Label color={k.muted}>›</Label>
        </Pressable>

        {mode === "user" && (
          <Pressable onPress={() => { tap(); router.push("/recent-battles"); }} accessibilityRole="button" accessibilityLabel="최근 배틀"
            style={({ pressed }) => ({ ...panel, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13, ...(pressed ? { backgroundColor: k.line } : null) })}>
            <Icon name="swords" size={28} />
            <View style={{ flex: 1 }}><Label size={15} bold>최근 배틀</Label></View>
            <Label color={k.muted}>›</Label>
          </Pressable>
        )}

        {!premium && (
          <Pressable onPress={() => { tap(); router.push("/premium"); }} accessibilityRole="button" accessibilityLabel="뽑공 Plus는 배틀 무제한"
            style={({ pressed }) => ({ ...panel, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13, backgroundColor: pressed ? k.line : k.premium })}>
            <Icon name="crown" size={26} />
            <View style={{ flex: 1 }}><Label size={15}>뽑공 Plus는 배틀 무제한</Label></View>
            <Label color={k.muted}>›</Label>
          </Pressable>
        )}
      </ScrollView>

      <MatchOverlay
        visible={focused && (waiting || !!found)}
        me={prefs.nickname || "나"}
        myLevel={userLevel(xp).level}
        setting={`겹치는 관심 분야 · 공부 ${MATCH_STUDY_MIN}분 · 본 문제 ${MATCH_QUESTIONS}개`}
        waitedSec={waitedSec}
        maxSec={MATCH_WAIT_SEC}
        opponent={found}
        onCancel={cancel}
        cancelling={busy}
      />
    </SafeAreaView>
  );
}
