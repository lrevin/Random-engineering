import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { art } from "@/components/tower/art";
import { frame, ink, space, TowerButton, TowerHeader } from "@/components/tower/Chrome";
import { FloorResult } from "@/components/tower/FloorResult";
import { useTowerMotion } from "@/components/tower/motion";
import { QuestionRoom } from "@/components/tower/QuestionRoom";
import { TowerMap } from "@/components/tower/TowerMap";
import { useApp } from "@/lib/app-state";
import { sfx } from "@/lib/sfx";
import { localTower, serverTower, towerMessage, type Tower, type TowerAnswer } from "@/lib/tower";

const daysLeft = (endsAt: string) => Math.max(1, Math.ceil((Date.parse(endsAt) - Date.now()) / 864e5));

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
  const motion = useTowerMotion(focused);
  /** 마지막 답의 정답·오답을 잠깐 보여 준 뒤 결과 장면으로 */
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!last?.result) return;
    const timer = setTimeout(() => setRevealed(true), 650);
    return () => { clearTimeout(timer); setRevealed(false); };
  }, [last]);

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

  const inRoom = solving && !!tower?.question;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: ink.deep }} edges={["top", "bottom"]}>
      {focused && <StatusBar style="light" />}
      <TowerHeader title={inRoom && tower ? `${tower.floor + 1}층` : "지식의 탑"} lives={last?.lives ?? tower?.lives}
        finished={tower?.status === "over" || tower?.status === "cleared"}
        days={!inRoom && tower ? daysLeft(tower.endsAt) : undefined} onExit={() => router.back()} />
      {!tower ? (
        <View style={styles.loading}>
          <Image accessible={false} source={art.room} resizeMode="cover" style={styles.background} />
          <View style={[frame.trim, styles.loadingPanel]}>
            {notice ? <>
              <Icon name="offline" size={34} />
              <T center style={frame.title} accessibilityLiveRegion="polite">{notice}</T>
              <TowerButton title="다시 시도" icon="remix" onPress={() => { setNotice(""); load(); }} />
            </> : <ActivityIndicator accessibilityLabel="탑 불러오는 중" color={ink.gold} size="large" />}
          </View>
        </View>
      ) : inRoom && tower.question ? (
        last?.result && revealed ? <FloorResult last={last} picked={picked} question={tower.question} moving={motion.enabled} next={next} /> :
          <QuestionRoom tower={tower} last={last} picked={picked} busy={busy} notice={notice}
            moving={motion.enabled} onAnswer={answer} onNext={next} />
      ) : (
        <TowerMap tower={tower} notice={notice} busy={busy} moving={motion.enabled} motionReady={motion.ready} begin={begin} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  background: { position: "absolute", width: "115%", height: "100%" },
  loadingPanel: { alignItems: "center", gap: space.lg, padding: space.xl, maxWidth: 360 },
});
