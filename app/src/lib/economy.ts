import { dateKey, studyDays } from "./stats";
import type { StudyRecord } from "./types";

/** 학습 시간 추가: 2분에 10톱니바퀴. 서버·화면 공통 규칙. */
export const STUDY_EXTEND_SECONDS=120;
export const STUDY_EXTEND_COST=10;

// ───────── 톱니바퀴(유료 재화) 쓰는 곳 ─────────
// 물가 기준 (2026-11): 부지런한 무료 사용자가 하루 약 30~35개를 벌어
// (출석 2 + 일일 퀘스트 약 8 + 주간·이달 퀘스트 하루치 약 6 + 광고 3번 30)
// 배틀권(50)은 하루 반에 한 판, 보호권(30)은 하루치 정도. 전부 다 하면 하루 최대 약 60개.
/** 연속 기록 보호권 1개 가격 · 최대 보유 수 */
export const FREEZE_COST = 30;
export const MAX_FREEZES = 2;
/** 보호권이 모자라 끊긴 날을 톱니바퀴로 복구: 하루당 가격 · 최대 복구 일수 */
export const RESTORE_COST_PER_DAY = 30;
export const MAX_RESTORE_DAYS = 2;
/**
 * 연속 기록을 지킬 수 있는 최대 빠진 날 (듀오링고 방식).
 * 마지막 공부 다음 날부터 이틀까지 비었으면 3일째 날 보호권을 쓸지 묻고, 사흘 이상 비면(4일째 접속) 지킬 수 없고 기록이 처음부터 시작
 */
export const MAX_MISSED_DAYS = 2;

// ───────── 무료 / 유료 버전 ─────────
/** 프리미엄을 결제하는 순간 계정에 넣어 주는 톱니바퀴 (결제 주기인 한 달에 한 번) */
export const PREMIUM_BONUS_GEARS = 300;
/** 자격증 모의고사: 무료는 하루 이 횟수까지, 프리미엄은 무제한 */
export const FREE_EXAMS_PER_DAY = 1;
/** 모의고사 1회권: 톱니바퀴로 사서, 무료 횟수를 다 쓴 뒤 원하는 자격증 모의고사를 한 번 더 봄 · 최대 보유 수 */
export const EXAM_TICKET_COST = 40;
export const MAX_EXAM_TICKETS = 5;
/** 무료 버전 배틀권: 매월 1일 00시에 이 개수로 다시 채움 (쌓이지 않음). 유료 버전은 무제한 */
export const FREE_BATTLE_TICKETS = 2;

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** 톱니바퀴로 사는 배틀권 1개 가격 (무료 버전). 산 배틀권은 달이 바뀌어도 남음 */
export const BATTLE_TICKET_COST = 50;
/** 사 둘 수 있는 배틀권 최대 개수 */
export const MAX_BOUGHT_TICKETS = 5;

export interface Tickets {
  /** 이번 달 무료 배틀권 */
  n: number;
  /** 톱니바퀴로 산 배틀권 (매달 초기화되지 않음) */
  bought?: number;
  /** 마지막으로 채운 달 "YYYY-MM" */
  month: string;
}

/** 달이 바뀌었으면 배틀권을 다시 채움 */
export const refillTickets = (t: Tickets | null, now = new Date()): Tickets =>
  !t || t.month !== monthKey(now) ? { n: FREE_BATTLE_TICKETS, month: monthKey(now), bought: t?.bought ?? 0 } : t;

// ───────── 1:1 배틀 ─────────
/** 진 사람 누적 경험치에서 이긴 사람에게 넘어가는 몫 */
export const BATTLE_XP_RATE = 0.05;
export const BATTLE_XP_MAX = 100;

/** 진 사람이 잃는(= 이긴 사람이 얻는) 경험치 */
export const battleXpTransfer = (loserXp: number) => Math.min(BATTLE_XP_MAX, Math.floor(Math.max(0, loserXp) * BATTLE_XP_RATE));

// ───────── 연속 기록 지키기 ─────────
export interface StreakRescue {
  /** 끊기기 전 연속 일수 */
  streak: number;
  /** 보호권을 쓰면 지킬 수 있는 날 (오래된 날부터, 가진 보호권 수만큼) */
  auto: string[];
  /** 보호권이 모자라 톱니바퀴로 복구할 수 있는 날 */
  restore: string[];
  /** 복구할 수 없을 만큼 오래 빠졌는지 */
  tooLate: boolean;
}

/**
 * 마지막 공부한 날(또는 지킨 날) 다음 날부터 어제까지 빠진 날을 찾아
 * 보호권으로 지킬 날(auto)과 보호권이 모자라 톱니바퀴로 복구할 날(restore)을 나눕니다. 실제로 쓰는 건 사용자가 고른 뒤.
 * 오늘 이미 공부했어도 어제가 비어 있으면 빠진 날을 알려 줌 (3일째 날 공부부터 하고 보호권을 써도 기록이 이어짐).
 * 빠진 날이 MAX_MISSED_DAYS(2일)를 넘으면 tooLate: 지킬 수 없음. 빠진 날이 없거나 기록이 없으면 null.
 */
export function planStreakRescue(records: StudyRecord[], kept: readonly string[], freezes: number, now = new Date()): StreakRescue | null {
  const days = studyDays(records, kept);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (days.has(dateKey(yesterday))) return null; // 어제까지 이어져 있음

  // 어제부터 거꾸로 가며 마지막으로 이어진 날을 찾음 (최대 1년)
  const missed: string[] = [];
  const d = new Date(yesterday);
  for (let i = 0; i < 366 && !days.has(dateKey(d)); i++) {
    missed.unshift(dateKey(d));
    d.setDate(d.getDate() - 1);
  }
  if (!days.has(dateKey(d))) return null; // 이어 갈 기록이 없음
  let streak = 0;
  while (days.has(dateKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  const auto = missed.slice(0, Math.max(0, freezes));
  const rest = missed.slice(auto.length);
  const tooLate = missed.length > MAX_MISSED_DAYS;
  return { streak, auto: tooLate ? [] : auto, restore: tooLate ? [] : rest, tooLate };
}

/** 무료 사용자의 공부 시간 최대(분). 프리미엄은 120분까지 */
export const FREE_MAX_STUDY_MIN = 15;
export const PREMIUM_MAX_STUDY_MIN = 120;
/** 실제로 쓰는 공부 시간: 무료는 15분을 넘지 않게 */
export const studyMinutesFor = (minutes: number, premium: boolean) => Math.min(minutes, premium ? PREMIUM_MAX_STUDY_MIN : FREE_MAX_STUDY_MIN);

/**
 * 오늘 공부를 못 할 것 같을 때 보호권을 미리 써서 오늘을 지킨 날로 만들 수 있는지.
 * 쓸 수 있으면 null, 아니면 막는 이유 코드 (서버도 같은 규칙으로 확인)
 * - no_freeze: 보호권 없음 · already_studied: 오늘 이미 공부함 · already_kept: 오늘 이미 지킴
 * - streak_gap: 어제가 비어 있어 지금 쓰면 기록이 이어지지 않음 (빠진 날부터 지켜야 함)
 */
export function freezeTodayBlock(records: StudyRecord[], kept: readonly string[], freezes: number, now = new Date()) {
  if (freezes <= 0) return "no_freeze";
  const today = dateKey(now);
  if (kept.includes(today)) return "already_kept";
  const days = studyDays(records, kept);
  if (days.has(today)) return "already_studied";
  if (days.size && planStreakRescue(records, kept, freezes, now)) return "streak_gap";
  return null;
}
