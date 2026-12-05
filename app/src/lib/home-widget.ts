/**
 * 휴대폰 홈 화면 위젯 (안드로이드, modules/home-widget): 연속 공부 일수 + 오늘의 주제.
 * 네이티브 모듈이 없는 빌드(웹 · 예전 APK · 아이폰)에서는 아무것도 하지 않음.
 */
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

interface HomeWidgetNative {
  set(streak: number, aliveUntil: string, day: string, topic: string, done: boolean): void;
  count(): number;
  pin(): boolean;
}

const native = Platform.OS === "android" ? requireOptionalNativeModule<HomeWidgetNative>("HomeWidget") : null;
export const homeWidgetSupported = !!native;

let last = "";
/** 위젯 값 바꾸기 (같은 값이면 건너뜀). aliveUntil: 이 날까지 공부하지 않아도 연속 기록이 이어짐 */
export function updateHomeWidget(v: { streak: number; aliveUntil: string; day: string; topic: string; done: boolean }) {
  const key = JSON.stringify(v);
  if (!native || key === last) return;
  last = key;
  try { native.set(v.streak, v.aliveUntil, v.day, v.topic, v.done); } catch { /* 위젯을 못 바꿔도 앱 동작에는 영향 없음 */ }
}

/** 로그아웃 · 둘러보기 끝: 위젯을 비움 */
export const clearHomeWidget = () => updateHomeWidget({ streak: 0, aliveUntil: "", day: "", topic: "", done: false });

/** 런처에 위젯 추가 창 띄우기 (안 되면 false) */
export function pinHomeWidget() {
  try { return native?.pin() ?? false; } catch { return false; }
}
