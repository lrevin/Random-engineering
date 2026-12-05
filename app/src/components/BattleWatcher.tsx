import { router, usePathname } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { askChallenge } from "@/components/challenge";
import { showDialog } from "@/components/Dialog";
import { MatchOverlay } from "@/components/MatchOverlay";
import { useApp } from "@/lib/app-state";
import { CHALLENGE_WAIT_SEC, challengeLeftMs, endChallengeWait, getChallengeWait, startChallengeWait, useChallengeWait, type ChallengeWait } from "@/lib/challenge-wait";
import { readNotifyOff } from "@/lib/notify-prefs";
import { getPushToken, notifyNow, onNotificationTap } from "@/lib/notify";
import { userLevel } from "@/lib/rank";
import { getInbox, registerPush, respondChallenge, setMe, SocialError, socialEnabled, socialMessage } from "@/lib/social";

const POLL_MS = 5000;
/** 보낸 신청의 답을 기다리는 동안 */
const WAIT_POLL_MS = 2000;

/**
 * 앱 어디에 있든 배틀 시작을 챙기는 부분. 내가 친구에게 배틀을 신청했으면 3분 타이머가 있는 기다리는 화면을 띄웁니다.
 * 5초마다 서버에 물어서 랜덤 매칭이 잡히면 배틀 화면으로 데려가고, 앱이 뒤에 있으면 알림을 띄웁니다.
 * 친구가 보낸 1:1 배틀 신청은 수락 · 거절 창을 띄우고, 앱이 꺼져 있을 때는 서버가 휴대폰 푸시 알림을 보냅니다.
 */
export function BattleWatcher() {
  const { uid, prefs, xp, refreshWallet } = useApp();
  const wait = useChallengeWait();
  const waiting = !!wait;
  const path = usePathname();
  const pathRef = useRef(path);
  const notified = useRef(new Set<string>());
  // 받은 배틀 신청: 창을 띄운 것 · 알림을 띄운 것
  const asked = useRef(new Set<string>());
  // 확인이 겹치거나 배틀 화면이 두 번 열리지 않게
  const running = useRef(false);
  const movedAt = useRef(0);
  const walletRef = useRef(refreshWallet);
  useEffect(() => { walletRef.current = refreshWallet; }, [refreshWallet]);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  // 서버에 보낼 내 정보
  useEffect(() => {
    setMe({ uid, nickname: prefs.nickname, level: userLevel(xp).level, xp });
  }, [uid, prefs.nickname, xp]);

  // 이 기기의 푸시 토큰을 서버에 등록 (접속 안 했을 때 배틀 신청 알림을 받으려고) · 알림을 누르면 친구 탭으로
  useEffect(() => {
    if (!socialEnabled || !uid) return;
    getPushToken().then((t) => (t ? registerPush(t, Platform.OS) : undefined)).catch(() => {});
    return onNotificationTap((data) => {
      if (data.type === "battle_challenge") router.push("/(tabs)/friends");
    });
  }, [uid]);

  useEffect(() => {
    if (!socialEnabled || !uid) return;
    const tick = async () => {
      if (running.current) return;
      running.current = true;
      const sent = getChallengeWait();
      try {
        const { current, incoming, outgoing } = await getInbox();
        const mine = outgoing?.[0];
        // 앱을 껐다 켜도 기다리던 신청이 있으면 이어서 기다림
        if (mine && !getChallengeWait()) startChallengeWait(mine, challengeLeftMs(mine));
        // 보낸 신청: 시간이 다 되면 취소, 서버에서 사라졌으면 수락되었거나 거절된 것
        if (sent && getChallengeWait()?.id === sent.id) {
          const late = Date.now() >= sent.endsAt - 1000;
          if (mine?.id === sent.id) {
            if (late) { await respondChallenge(sent.id, "cancel"); finish(sent, "late"); }
          } else if (current?.status === "accepted") {
            endChallengeWait(sent.id);
            // 배틀 결과 화면에서 다시 신청했으면 그 자리를 새 배틀로 바꿈
            if (pathRef.current.startsWith("/battle")) { movedAt.current = Date.now(); router.replace({ pathname: "/battle", params: { id: current.id } }); return; }
          } else finish(sent, late ? "late" : "declined");
        }
        // 친구가 보낸 1:1 배틀 신청
        for (const c of incoming ?? []) {
          if (AppState.currentState === "active") {
            if (!asked.current.has(c.id) && !getChallengeWait() && !pathRef.current.startsWith("/battle")) { asked.current.add(c.id); askChallenge(c); }
          } else if (!notified.current.has(c.id)) {
            notified.current.add(c.id);
            if (!(await readNotifyOff()).includes("battle")) notifyNow("1:1 배틀 신청", `${c.friend.nickname}님에게 1:1 배틀 신청이 왔어요.`, { type: "battle_challenge", challengeId: c.id }).catch(() => {});
          }
        }
        if (current?.status !== "accepted") return;
        if (AppState.currentState !== "active" && !notified.current.has(current.id)) {
          notified.current.add(current.id);
          const opp = current.from.uid === uid ? current.to : current.from;
          notifyNow("배틀 상대를 찾았어요", `${opp.nickname}님과 배틀이 곧 시작돼요.`).catch(() => {});
        }
        if (!pathRef.current.startsWith("/battle") && pathRef.current !== "/match" && Date.now() - movedAt.current > 3000) {
          movedAt.current = Date.now();
          router.push({ pathname: "/battle", params: { id: current.id } });
        }
      } catch {
        // 서버에 못 닿으면 다음에 다시
      } finally {
        running.current = false;
      }
    };
    const finish = (w: ChallengeWait, why: "late" | "declined") => {
      endChallengeWait(w.id);
      void walletRef.current().catch(() => {});
      showDialog({ icon: why === "late" ? "clock" : "swords", title: why === "late" ? `${w.name}님이 수락하지 않아\n신청이 취소됐어요` : `${w.name}님이\n배틀을 거절했어요` });
    };
    tick();
    const t = setInterval(tick, waiting ? WAIT_POLL_MS : POLL_MS);
    return () => clearInterval(t);
  }, [uid, waiting]);

  return wait ? <ChallengeWaiting key={wait.id} wait={wait} me={prefs.nickname || "나"} level={userLevel(xp).level} onCanceled={() => void refreshWallet().catch(() => {})} /> : null;
}

/** 친구가 배틀을 수락할 때까지 3분을 거꾸로 세며 기다리는 화면 */
function ChallengeWaiting({ wait, me, level, onCanceled }: { wait: ChallengeWait; me: string; level: number; onCanceled: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const cancel = async () => {
    setBusy(true);
    try {
      await respondChallenge(wait.id, "cancel");
      endChallengeWait(wait.id);
      onCanceled();
    } catch (e) {
      // 그 사이 수락 · 거절되었으면 곧 결과가 나옴
      if (!(e instanceof SocialError && e.code === "not_pending")) showDialog({ icon: "warning", title: "신청을 취소하지 못했어요", message: socialMessage(e) });
      setBusy(false);
    }
  };
  return (
    <MatchOverlay
      visible me={me} myLevel={level} setting="" waitedSec={0} maxSec={CHALLENGE_WAIT_SEC} opponent={null} onCancel={cancel} cancelling={busy}
      friend={{ name: wait.name, leftSec: Math.min(CHALLENGE_WAIT_SEC, Math.max(0, Math.ceil((wait.endsAt - now) / 1000))) }}
    />
  );
}
