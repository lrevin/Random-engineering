import { useSyncExternalStore } from "react";
import { serverNow, type Challenge } from "./social";

/** 친구 배틀 신청을 기다리는 시간(초). 서버 api/mysql/battle-service.mjs CHALLENGE_SEC와 같아야 함 */
export const CHALLENGE_WAIT_SEC = 180;

/** 신청이 끝나는 때까지 남은 시간(ms) */
export const challengeLeftMs = (ch: Challenge, now = serverNow()) =>
  Math.min(Date.parse(ch.expiresAt), Date.parse(ch.createdAt) + CHALLENGE_WAIT_SEC * 1000) - now;

/** 내가 보내고 수락을 기다리는 신청 (있으면 앱 전체에 기다리는 화면이 뜸: components/BattleWatcher) */
export interface ChallengeWait { id: string; name: string; endsAt: number }

let state: ChallengeWait | null = null;
/** 이미 끝낸 신청: 늦게 도착한 서버 응답 때문에 화면이 다시 뜨지 않게 */
const closed = new Set<string>();
const listeners = new Set<() => void>();
const set = (next: ChallengeWait | null) => { state = next; listeners.forEach((f) => f()); };

export const getChallengeWait = () => state;
export function startChallengeWait(ch: Challenge, leftMs = CHALLENGE_WAIT_SEC * 1000) {
  if (!closed.has(ch.id)) set({ id: ch.id, name: ch.friend.nickname, endsAt: Date.now() + leftMs });
}
export function endChallengeWait(id: string) {
  closed.add(id);
  if (state?.id === id) set(null);
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useChallengeWait = () => useSyncExternalStore(subscribe, getChallengeWait, getChallengeWait);
