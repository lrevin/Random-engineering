import {questDateKey} from "./quest-time";
import type { StudyRecord } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = questDateKey;

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};

export const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
};

/** 공부 시간 짧게: 1분 미만이면 초로 (시험용 짧은 배틀) */
export const fmtStudyTime = (sec: number) => (sec < 60 ? `${sec}초` : `${Math.round(sec / 60)}분`);

/** 배틀로 남은 기록인지 (메모가 "…님과 배틀") */
export const isBattleRecord = (r: StudyRecord) => r.studyType === "battle" || (r.studyType === undefined && r.memo.includes("님과 배틀"));
export const battleOpponentLabel = (r: StudyRecord) => r.memo.replace(/^\S+ (?=.+님과 배틀)/u, "");

export const fmtDuration = (sec: number) => (sec ? `${Math.floor(sec / 60)}분 ${sec % 60}초` : "-");

// 회원은 서버 판정을 사용하고, 게스트 기록은 기존 기기 규칙을 유지한다.
export const isRecognizedStudy = (r: StudyRecord) => r.eligibility ? r.eligibility.studyDayEligible : r.rewardStatus === undefined && r.synced !== true && r.countsAsStudy !== false;
export const recordDay = (r: StudyRecord) => r.studyDate ?? dateKey(new Date(r.studiedAt));
/** 경험치를 주는 공부는 하루 5판까지 (서버 reward-eligibility.mjs와 같은 값) */
export const DAILY_XP_STUDY_LIMIT = 5;
export const dailyXpDone = (records: StudyRecord[], now = new Date()) =>
  records.filter((r) => !isBattleRecord(r) && r.rp > 0 && recordDay(r) === dateKey(now)).length >= DAILY_XP_STUDY_LIMIT;
export function studiedToday(records: StudyRecord[], now = new Date()) {
  const k = dateKey(now);
  return records.some((r) => isRecognizedStudy(r) && recordDay(r) === k);
}

/** 공부한 날 (+ 보호권·톱니바퀴로 지킨 날) */
export const studyDays = (records: StudyRecord[], kept: readonly string[] = []) =>
  new Set([...records.filter(isRecognizedStudy).map(recordDay), ...kept]);

/**
 * 연속 공부 일수. 오늘 아직 안 했으면 어제까지의 연속 일수를 돌려줍니다.
 * kept: 연속 기록 보호권이나 톱니바퀴로 지킨 날짜 ("YYYY-MM-DD") — 공부한 날처럼 이어 줌
 */
export function calcStreak(records: StudyRecord[], now = new Date(), kept: readonly string[] = []) {
  const days = studyDays(records, kept);
  const d = new Date(dateKey(now)+"T00:00:00+09:00");
  const today = days.has(dateKey(d));
  if (!today) d.setUTCDate(d.getUTCDate() - 1);
  let n = 0;
  while (days.has(dateKey(d))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return { streak: n, today };
}

/** 최근 7일 (오래된 날 → 오늘) 공부 여부. kept인 날은 지킨 날로 따로 표시 */
export function lastWeek(records: StudyRecord[], now = new Date(), kept: readonly string[] = []) {
  const days = studyDays(records);
  const keptSet = new Set(kept);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(dateKey(now)+"T00:00:00+09:00");
    d.setUTCDate(d.getUTCDate() - (6 - i));
    const k = dateKey(d);
    return { label: DOW[new Date(k+"T00:00:00Z").getUTCDay()], done: days.has(k), kept: !days.has(k) && keptSet.has(k), isToday: i === 6 };
  });
}

/** 평균 퀴즈 점수 (10점 만점 기준) */
export function averageScore(records: StudyRecord[]) {
  const rs = records.filter((r) => r.total > 0 && isRecognizedStudy(r));
  if (!rs.length) return 0;
  return rs.reduce((a, r) => a + (r.score / r.total) * 10, 0) / rs.length;
}

/** "YYYY-MM-DD"에 n일을 더한 날짜 (시간대와 상관없이 날짜만 계산) */
export const addDays = (k: string, n: number) => {
  const d = new Date(k + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** 연속 기록 구간들 (최근 것부터): 공부한 날 + 지킨 날이 하루도 빠짐없이 이어진 기간 */
export function streakRuns(records: StudyRecord[], kept: readonly string[] = []) {
  const keptSet = new Set(kept);
  const days = [...studyDays(records, kept)].sort();
  const runs: { start: string; end: string; days: number; kept: number }[] = [];
  for (const k of days) {
    const last = runs[runs.length - 1];
    if (last && addDays(last.end, 1) === k) { last.end = k; last.days++; if (keptSet.has(k)) last.kept++; }
    else runs.push({ start: k, end: k, days: 1, kept: keptSet.has(k) ? 1 : 0 });
  }
  return runs.reverse();
}
