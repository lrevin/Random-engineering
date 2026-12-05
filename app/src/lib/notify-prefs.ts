/**
 * 알림 골라 받기. 공부 알림은 프로필(reminderEnabled)에, 나머지는 끈 종류만 여기에 저장.
 * 복습 알림은 이 휴대폰이 예약하고, 배틀 신청 · 콕 찌르기 · 스터디 팀 알림은 서버가 보내므로 계정에도 저장 (GET/PUT /me/notifications)
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { mysqlAuth } from "./auth";
import { LOCAL_KEYS } from "./local-data";

export type NotifyKind = "review" | "battle" | "poke" | "team";
/** member: 회원만 받는 알림 */
export const NOTIFY_KINDS: { id: NotifyKind; label: string; member: boolean }[] = [
  { id: "review", label: "복습", member: false },
  { id: "battle", label: "배틀 신청", member: true },
  { id: "poke", label: "콕 찌르기", member: true },
  { id: "team", label: "스터디 팀", member: true },
];
const KEY = LOCAL_KEYS.notifyOff.key;
const clean = (v: unknown): NotifyKind[] => NOTIFY_KINDS.map((k) => k.id).filter((id) => Array.isArray(v) && v.includes(id));

export async function readNotifyOff(): Promise<NotifyKind[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw != null) return clean(JSON.parse(raw));
    // 아직 고른 적이 없으면: 공부 알림을 꺼 둔 사람에게는 복습 알림도 보내지 않음
    const prefs = JSON.parse((await AsyncStorage.getItem(LOCAL_KEYS.prefs.key)) ?? "{}") as { reminderEnabled?: boolean } | null;
    return prefs?.reminderEnabled === false ? ["review"] : [];
  } catch { return []; }
}
/** 계정에 저장된 값을 이 휴대폰에 맞춤 */
export async function loadNotifyOff(): Promise<NotifyKind[]> {
  const { off } = (await mysqlAuth.apiRequest("/me/notifications", undefined, "GET")) as { off: unknown };
  const next = clean([...(await readNotifyOff()).filter((k) => k === "review"), ...(Array.isArray(off) ? off : [])]);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
/** 알림 하나를 끄거나 켬 (서버가 보내는 알림은 서버에 먼저 저장) */
export async function setNotifyOff(kind: NotifyKind, off: boolean, member: boolean): Promise<void> {
  const cur = (await readNotifyOff()).filter((k) => k !== kind);
  const next = off ? [...cur, kind] : cur;
  if (member && kind !== "review") await mysqlAuth.apiRequest("/me/notifications", { off: next.filter((k) => k !== "review") }, "PUT");
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}
