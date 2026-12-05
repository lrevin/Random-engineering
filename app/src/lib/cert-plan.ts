import type { Topic } from "@/data";
import { addDays } from "./stats";

/** 시험 직전 며칠은 새 주제 없이 모의고사와 오답만 */
export const REVIEW_DAYS = 3;

export interface PlanDay {
  /** 날짜 (YYYY-MM-DD) */
  day: string;
  topics: Topic[];
}

/** 과목 순서대로 몰리지 않게 섞기: 과목마다 쉬운 주제부터, 과목 전체에 고르게 퍼지도록 */
function mix(subjects: Topic[][]): Topic[] {
  const seen = new Set<string>();
  return subjects
    .flatMap((ts) => [...ts].sort((a, b) => a.lv - b.lv).map((t, i) => ({ t, at: (i + 0.5) / ts.length })))
    .sort((a, b) => a.at - b.at)
    .flatMap(({ t }) => (seen.has(t.id) ? [] : (seen.add(t.id), [t])));
}

/**
 * 오늘부터 시험 전날까지 하루에 공부할 주제.
 * firstStudied = 주제마다 처음 공부한 날. 오늘 공부한 주제는 오늘 목록에 남아 있고, 못 한 주제는 다음 날부터 다시 나눔.
 */
export function certPlan(subjects: Topic[][], exam: string, today: string, firstStudied: ReadonlyMap<string, string>): PlanDay[] {
  const left = Math.round((Date.parse(exam) - Date.parse(today)) / 86400000);
  if (!(left > 0)) return [];
  const todo = mix(subjects).filter((t) => { const d = firstStudied.get(t.id); return !d || d >= today; });
  const days = left - Math.min(REVIEW_DAYS, left - 1);
  let used = 0;
  return Array.from({ length: left }, (_, i) => {
    const n = i < days ? Math.ceil((todo.length - used) / (days - i)) : 0;
    const topics = todo.slice(used, used + n);
    used += n;
    return { day: addDays(today, i), topics };
  });
}

/** 주제마다 처음 공부한 날 */
export function firstStudyDays(records: readonly { topicId: string; day: string }[]) {
  const m = new Map<string, string>();
  for (const r of records) { const d = m.get(r.topicId); if (!d || r.day < d) m.set(r.topicId, r.day); }
  return m;
}
