import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";
import { Icon } from "@/components/Icon";
import { Btn, Row, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { sfx } from "@/lib/sfx";
import { localTower, serverTower, TOWER_FLOORS, TOWER_LIVES, TOWER_REWARDS, towerMessage, type Tower, type TowerAnswer } from "@/lib/tower";
import { radius } from "@/theme";

// 탑 화면은 테마와 상관없이 달밤 색
const BG = "linear-gradient(180deg, #0d1233 0%, #232a63 55%, #4a4380 100%)";
const INK = "#f4f2ff";
const SUB = "#b9b8e0";
const PANEL = "rgba(255,255,255,0.09)";
const LINE = "rgba(255,255,255,0.18)";
const GOLD = "#ffd25e";
const HEART = "#ff5d73";
const FLOOR_H = 58;

/** 새 탑까지 남은 날 */
const daysLeft = (endsAt: string) => Math.max(1, Math.ceil((Date.parse(endsAt) - Date.now()) / 864e5));

const Lives = ({ n }: { n: number }) => (
  <Row gap={4} style={{ flexWrap: "nowrap" }}>
    {Array.from({ length: TOWER_LIVES }, (_, i) => <Icon key={i} name={i < n ? "heart" : "heart-off"} size={24} color={i < n ? HEART : SUB} />)}
  </Row>
);

/** 탑 한 층: 통과한 층은 창문에 불이 켜짐 */
function Floor({ n, state }: { n: number; state: "done" | "now" | "locked" }) {
  const width = 208 - n * 1.6, reward = TOWER_REWARDS[n];
  const stone = state === "done" ? "#7f78b8" : state === "now" ? "#a49be0" : "#3b3d72";
  return (
    <View style={{ height: FLOOR_H, flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
      <View style={{ width, height: FLOOR_H, backgroundColor: stone, borderBottomWidth: 5, borderBottomColor: "rgba(0,0,0,0.28)", borderLeftWidth: 5, borderLeftColor: "rgba(255,255,255,0.14)",
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 62, ...(state === "now" ? { borderWidth: 3, borderLeftWidth: 3, borderBottomWidth: 3, borderColor: GOLD, borderLeftColor: GOLD, borderBottomColor: GOLD, borderRadius: 6 } : null) }}>
        {[0, 1].map((i) => (
          <View key={i} style={{ width: 17, height: 25, borderTopLeftRadius: 9, borderTopRightRadius: 9, backgroundColor: state === "done" ? GOLD : "#171a45", borderWidth: 2, borderColor: "rgba(0,0,0,0.3)" }} />
        ))}
        <View style={{ position: "absolute", left: 0, right: 0, alignItems: "center" }}>
          <T size={state === "now" ? 19 : 15} weight="bold" style={{ color: state === "locked" ? SUB : "#ffffff", width: 46, textAlign: "center" }}>{n}</T>
        </View>
      </View>
      {reward ? (
        <View style={{ position: "absolute", right: 0, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.pill,
          backgroundColor: state === "done" ? "rgba(255,210,94,0.2)" : PANEL, borderWidth: 1, borderColor: state === "done" ? GOLD : LINE }}>
          <Icon name={state === "done" ? "check" : "gear"} size={16} color={GOLD} />
          <T size={13} weight="bold" style={{ color: INK }}>{reward}</T>
        </View>
      ) : null}
    </View>
  );
}

const Roof = () => (
  <View style={{ alignItems: "center", marginBottom: -2 }}>
    <Svg width={190} height={92} viewBox="0 0 190 92">
      <Rect x={93} y={2} width={4} height={30} fill="#d8d4ff" />
      <Path d="M97 4l26 8-26 9z" fill={HEART} />
      <Path d="M95 26L176 84H14z" fill="#5a3f9e" />
      <Path d="M95 26L176 84H95z" fill="#472f86" />
      <Rect x={8} y={82} width={174} height={10} rx={3} fill="#8f87cb" />
    </Svg>
  </View>
);

/** 지식의 탑: 한 달 동안 목숨 3개로 30층까지 */
export default function TowerScreen() {
  const focused = useIsFocused();
  const { mode, prefs, claimQuest, refreshWallet } = useApp();
  const member = mode === "user";
  const engine = useMemo(() => (member ? serverTower() : localTower(prefs.interests)), [member]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tower, setTower] = useState<Tower | null>(null);
  /** 문제를 푸는 중인지 (탑 그림 ↔ 문제) */
  const [solving, setSolving] = useState(false);
  const [last, setLast] = useState<TowerAnswer | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const scroll = useRef<ScrollView>(null);
  const [viewH, setViewH] = useState(0);

  const load = useCallback(() => {
    engine.status().then(setTower).catch((e) => setNotice(towerMessage(e)));
  }, [engine]);
  useEffect(load, [load]);

  const begin = async () => {
    setBusy(true); setNotice("");
    try { setTower(await engine.start()); setLast(null); setPicked(null); setSolving(true); }
    catch (e) { setNotice(towerMessage(e)); } finally { setBusy(false); }
  };
  const answer = async (i: number) => {
    if (!tower?.question || busy || last) return;
    setBusy(true); setPicked(i); setNotice("");
    try {
      const r = await engine.answer(tower.seq, i);
      setLast(r);
      sfx(r.status === "cleared" ? "victory" : r.result === "passed" ? "levelup" : r.status === "over" ? "defeat" : r.ok ? "correct" : "wrong");
      if (r.reward) { if (member) void refreshWallet().catch(() => {}); else void claimQuest(`tower:${r.month}:${r.floor}`, r.reward); }
      // 맞히면 잠깐 보여 주고 다음 문제, 틀리면 해설을 보고 넘어감
      if (r.ok && !r.result) setTimeout(() => { setTower(r); setLast(null); setPicked(null); }, 700);
    } catch (e) { setNotice(towerMessage(e)); setPicked(null); } finally { setBusy(false); }
  };
  const next = () => {
    if (!last) return;
    setTower(last); setPicked(null);
    if (last.result) setSolving(false);
    setLast(null);
  };

  const header = (title: string, lives?: number) => (
    <Row style={{ justifyContent: "space-between", flexWrap: "nowrap", paddingHorizontal: 18, paddingVertical: 10 }}>
      <T size={24} weight="bold" style={{ color: INK }}>{title}</T>
      <Row gap={14} style={{ flexWrap: "nowrap" }}>
        {lives === undefined ? null : <Lives n={lives} />}
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="나가기"><Icon name="close" size={24} color={SUB} /></Pressable>
      </Row>
    </Row>
  );
  const page = { flex: 1, backgroundColor: "#232a63", experimental_backgroundImage: BG } as const;

  // ───────── 문제 ─────────
  if (solving && tower?.question) {
    const q = tower.question, wrong = tower.position - tower.correct;
    const marks = [...Array<string>(tower.correct).fill("#46d08a"), ...Array<string>(wrong).fill(HEART)];
    if (last) marks.push(last.ok ? "#46d08a" : HEART);
    const done = last?.result;
    return (
      <SafeAreaView style={page} edges={["top", "bottom"]}>
        {focused && <StatusBar style="light" />}
        {header(`${tower.floor + 1}층`, last?.lives ?? tower.lives)}
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 14, gap: 12 }}>
          <Row gap={6} style={{ flexWrap: "nowrap" }}>
            {Array.from({ length: tower.total }, (_, i) => <View key={i} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: marks[i] ?? PANEL }} />)}
          </Row>
          <View style={{ gap: 8, padding: 16, borderRadius: radius.lg, backgroundColor: "#f6f3ff", borderBottomWidth: 5, borderBottomColor: "#c9c2ee" }}>
            {q.topic ? <T size={12} weight="bold" style={{ color: "#5a3f9e" }}>{q.topic}</T> : null}
            <T size={18} weight="bold" style={{ color: "#1a1d45", lineHeight: 26 }}>{q.q}</T>
          </View>
          <View style={{ gap: 9 }}>
            {q.choices.map((ch, i) => {
              const right = !!last && i === last.answer, miss = !!last && !last.ok && i === picked;
              return (
                <Pressable key={i} onPress={() => answer(i)} disabled={!!last || busy} accessibilityRole="button" accessibilityLabel={`${i + 1}번 ${ch}`}
                  style={({ pressed }) => ({
                    flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 13, borderRadius: radius.md, borderWidth: 2, borderBottomWidth: 4,
                    borderColor: right ? "#46d08a" : miss ? HEART : LINE, backgroundColor: right ? "rgba(70,208,138,0.25)" : miss ? "rgba(255,93,115,0.25)" : PANEL, opacity: pressed ? 0.8 : 1,
                  })}>
                  <View style={{ width: 27, height: 27, borderRadius: 8, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center" }}>
                    <T size={13} weight="bold" style={{ color: INK }}>{i + 1}</T>
                  </View>
                  <T size={16} style={{ flex: 1, color: INK, lineHeight: 22 }}>{ch}</T>
                </Pressable>
              );
            })}
          </View>
          {last && !last.ok && last.explain ? (
            <View style={{ padding: 13, borderRadius: radius.md, backgroundColor: PANEL, borderWidth: 1, borderColor: LINE }}>
              <T size={14} style={{ color: INK, lineHeight: 21 }}>{last.explain}</T>
            </View>
          ) : null}
          {done ? (
            <View style={{ alignItems: "center", gap: 8, padding: 16, borderRadius: radius.lg, backgroundColor: done === "passed" ? "rgba(255,210,94,0.18)" : "rgba(255,93,115,0.18)", borderWidth: 2, borderColor: done === "passed" ? GOLD : HEART }}>
              <T size={22} weight="bold" style={{ color: INK }}>{done === "passed" ? `${last.floor}층 통과!` : last.status === "over" ? "목숨을 다 썼어요" : "목숨 -1"}</T>
              {last.reward ? <Row gap={6}><Icon name="gear" size={24} /><T size={20} weight="bold" style={{ color: GOLD }}>+{last.reward}</T></Row> : null}
            </View>
          ) : null}
          {notice ? <T size={14} center style={{ color: "#ffb3be" }}>{notice}</T> : null}
        </ScrollView>
        {last && (done || !last.ok) ? (
          <View style={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 10 }}>
            <Btn title={done ? "탑으로" : "다음 문제"} variant="accent" onPress={next} />
          </View>
        ) : null}
      </SafeAreaView>
    );
  }

  // ───────── 탑 ─────────
  const days = tower ? daysLeft(tower.endsAt) : 0;
  const finished = tower?.status === "cleared" || tower?.status === "over";
  const here = tower ? Math.min(TOWER_FLOORS, tower.floor + 1) : 1;
  return (
    <SafeAreaView style={page} edges={["top", "bottom"]}>
      {focused && <StatusBar style="light" />}
      {header("지식의 탑", tower?.lives)}
      {!tower ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 }}>
          {notice ? <><T center style={{ color: INK }}>{notice}</T><Btn title="다시 시도" onPress={() => { setNotice(""); load(); }} /></> : <ActivityIndicator color={GOLD} />}
        </View>
      ) : (
        <>
          <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8 }} showsVerticalScrollIndicator={false}
            onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
            // 지금 오를 층이 화면 가운데에 오게
            onContentSizeChange={() => scroll.current?.scrollTo({ y: Math.max(0, 100 + (TOWER_FLOORS - here) * FLOOR_H - viewH / 2), animated: false })}>
            <Roof />
            {Array.from({ length: TOWER_FLOORS }, (_, i) => TOWER_FLOORS - i).map((n) => (
              <Floor key={n} n={n} state={n <= tower.floor ? "done" : n === here && !finished ? "now" : "locked"} />
            ))}
            <View style={{ height: 16, marginHorizontal: 20, borderTopLeftRadius: 12, borderTopRightRadius: 12, backgroundColor: "#2e7d62" }} />
          </ScrollView>
          <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 8, gap: 6 }}>
            {notice ? <T size={14} center style={{ color: "#ffb3be" }}>{notice}</T> : null}
            <Btn title={tower.status === "cleared" ? "정상 도착!" : tower.status === "over" ? `${tower.floor}층에서 끝났어요` : tower.status === "playing" ? `${here}층 이어서 도전` : `${here}층 도전`}
              variant="accent" size="lg" disabled={finished} loading={busy} onPress={() => { void begin(); }} />
            <T size={13} center style={{ color: SUB }}>{finished ? `${days}일 뒤 새 탑` : `${days}일 남음`}</T>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
