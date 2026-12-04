import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { LOCAL_KEYS } from "./local-data";

/**
 * 톱니바퀴로 사서 하나씩 쓰는 아이템. 가격 · 최대 보유 수는 서버(api/mysql/purchase-policy.mjs ITEMS)와 같아야 함.
 * - review_ticket 변형 문제권: 오답을 새 문제로 바꿔 한 번 풀기 (프리미엄은 무제한)
 * - hint 힌트권: 퀴즈 4지선다에서 틀린 보기 2개 지우기 (배틀 · 모의고사에서는 못 씀)
 * - battle_shield 배틀 보험: 배틀에서 지면 서버가 저절로 1개 쓰고 경험치를 지켜 줌 (기권 · 미응시는 제외)
 * 회원은 서버 개수를 그대로 쓰고, 둘러보기는 이 휴대폰에 저장
 */
export const ITEMS = {
  review_ticket: { price: 30, max: 5 },
  hint: { price: 20, max: 10 },
  battle_shield: { price: 40, max: 3 },
} as const;
export type ItemId = keyof typeof ITEMS;
export type ItemCounts = Record<ItemId, number>;

const KEY = LOCAL_KEYS.items.key;
const NONE: ItemCounts = { review_ticket: 0, hint: 0, battle_shield: 0 };
/** null = 서버가 아직 이 아이템을 모름 (준비 중) */
let counts: ItemCounts | null = NONE;
let loaded = false;
const listeners = new Set<() => void>();
const set = (next: ItemCounts | null) => { counts = next; listeners.forEach((f) => f()); };
const amount = (x: unknown) => (typeof x === "number" && Number.isInteger(x) && x > 0 ? x : 0);

const subscribe = (f: () => void) => {
  if (!loaded) {
    loaded = true;
    AsyncStorage.getItem(KEY).then((raw) => {
      const x = raw ? JSON.parse(raw) : null;
      if (x) set({ review_ticket: amount(x.review_ticket), hint: amount(x.hint), battle_shield: amount(x.battle_shield) });
    }).catch(() => {});
  }
  listeners.add(f);
  return () => { listeners.delete(f); };
};
const snapshot = () => counts;
export const useItems = () => useSyncExternalStore(subscribe, snapshot, snapshot);

/** 회원: 서버 지갑의 개수를 그대로 씀 */
export function applyServerItems(s: { reviewTickets?: number; hints?: number; battleShields?: number }) {
  loaded = true;
  set(s.hints === undefined ? null : { review_ticket: amount(s.reviewTickets), hint: amount(s.hints), battle_shield: amount(s.battleShields) });
}

/** 둘러보기: 이 휴대폰에 저장한 개수를 더하거나 뺌 */
export function changeGuestItem(id: ItemId, by: number) {
  const now = counts ?? NONE;
  const next = { ...now, [id]: Math.max(0, now[id] + by) };
  set(next);
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
}

export function resetItems() { loaded = true; set(NONE); }
