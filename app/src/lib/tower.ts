/**
 * 지식의 탑 (서버 api/mysql/tower-service.mjs, 규칙 숫자는 tower-policy.mjs와 같아야 함 — 서버 시험이 비교)
 * 한 달에 한 번, 목숨 3개로 30층까지. 한 층은 5문제 중 4개를 맞히면 통과. 진행은 저장되어 아무 때나 이어서 함
 * 둘러보기(게스트)는 서버를 못 쓰므로 이 휴대폰의 문제 은행으로 같은 규칙의 탑을 만듦
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TOPICS, inInterests } from "@/data";
import { mysqlAuth } from "./auth";
import { AuthApiError } from "./auth-client";
import { toQ } from "./boss";
import { LOCAL_KEYS } from "./local-data";
import { bankQuestions, type QuizQuestion } from "./quiz";

export const TOWER_FLOORS = 30;
export const TOWER_LIVES = 3;
const FLOOR_QUESTIONS = 5;
const FLOOR_PASS = 4;
export const TOWER_REWARDS: Record<number, number> = { 5: 20, 10: 25, 15: 30, 20: 35, 25: 40, 30: 50 };

export interface TowerQuestion { q: string; choices: string[]; topic: string | null }
export interface Tower {
  month: string;
  /** 이번 달 탑이 끝나는 시각 */
  endsAt: string;
  /** 통과한 층 (0 = 아직 없음) */
  floor: number;
  lives: number;
  status: "ready" | "playing" | "cleared" | "over";
  /** 다음 답 번호 */
  seq: number;
  position: number;
  correct: number;
  total: number;
  pass: number;
  /** 이번 달에 받은 톱니바퀴 */
  earned: number;
  question: TowerQuestion | null;
}
export interface TowerAnswer extends Tower { ok: boolean; answer: number; explain: string; result: "passed" | "failed" | null; reward: number }

/** 탑을 진행하는 쪽 (회원 = 서버, 게스트 = 이 휴대폰) */
export interface TowerEngine {
  status(): Promise<Tower>;
  /** 다음 층 시작 (풀던 층이 있으면 이어서) */
  start(): Promise<Tower>;
  answer(seq: number, answer: number): Promise<TowerAnswer>;
}

export const serverTower = (): TowerEngine => ({
  status: () => mysqlAuth.apiRequest("/me/tower", undefined, "GET") as Promise<Tower>,
  start: () => mysqlAuth.apiRequest("/me/tower/start", {}, "POST") as Promise<Tower>,
  answer: (seq, answer) => mysqlAuth.apiRequest("/me/tower/answers", { seq, answer }, "POST") as Promise<TowerAnswer>,
});

// ───────── 게스트: 이 휴대폰 ─────────
type Q = NonNullable<ReturnType<typeof toQ>>;
interface LocalTower { month: string; floor: number; lives: number; status: Tower["status"]; questions: Q[]; used: string[]; position: number; correct: number; seq: number; earned: number }

const kstMonth = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
/** 그 층 문제 5개의 난이도 (서버와 같음) */
const floorLevels = (floor: number) =>
  Array.from({ length: FLOOR_QUESTIONS }, (_, i) => Math.min(3, 1 + Math.floor(((floor - 1) / (TOWER_FLOORS - 1)) * 2.4 + i * 0.15)));

async function localQuestions(floor: number, interests: string[], used: string[]): Promise<Q[]> {
  const mine = TOPICS.filter((t) => inInterests(t, interests)), pool = mine.length ? mine : TOPICS;
  const seen = new Set(used), out: Q[] = [];
  for (const lv of [...floorLevels(floor), 0, 0, 0, 0, 0]) {
    if (out.length >= FLOOR_QUESTIONS) break;
    // 난이도에 맞는 주제부터, 다 썼으면(0) 아무 주제에서나
    for (const t of shuffle(lv ? pool.filter((x) => x.lv === lv) : pool).slice(0, 12)) {
      const bank = await bankQuestions(t.id).catch(() => [] as QuizQuestion[]);
      const q = shuffle(bank).map((s) => toQ(s, t.ko, 0)).find((x) => x && !seen.has(x.q));
      if (!q) continue;
      seen.add(q.q);
      const order = q.choices.length === 4 ? shuffle([0, 1, 2, 3]) : [0, 1];
      out.push({ ...q, choices: order.map((i) => q.choices[i]), answer: order.indexOf(q.answer) });
      break;
    }
  }
  if (out.length < FLOOR_QUESTIONS) throw new Error("tower_not_ready");
  return out;
}

/** 게스트 탑: 보상 지급은 화면에서 (claimQuest) */
export function localTower(interests: string[]): TowerEngine {
  const KEY = LOCAL_KEYS.tower.key;
  let run: LocalTower | null = null;
  const load = async () => {
    if (run?.month === kstMonth()) return run;
    try { run = JSON.parse((await AsyncStorage.getItem(KEY)) ?? "null") as LocalTower | null; } catch { run = null; }
    if (run?.month !== kstMonth()) run = { month: kstMonth(), floor: 0, lives: TOWER_LIVES, status: "ready", questions: [], used: [], position: 0, correct: 0, seq: 0, earned: 0 };
    return run;
  };
  const save = async (r: LocalTower) => { run = r; await AsyncStorage.setItem(KEY, JSON.stringify(r)).catch(() => {}); };
  const view = (r: LocalTower): Tower => {
    const [y, m] = r.month.split("-").map(Number), q = r.status === "playing" ? r.questions[r.position] : null;
    return {
      month: r.month, endsAt: new Date(Date.UTC(y, m, 1) - 9 * 3600e3).toISOString(), floor: r.floor, lives: r.lives, status: r.status, seq: r.seq,
      position: r.position, correct: r.correct, total: FLOOR_QUESTIONS, pass: FLOOR_PASS, earned: r.earned, question: q && { q: q.q, choices: q.choices, topic: q.topic },
    };
  };
  return {
    status: async () => view(await load()),
    async start() {
      const r = await load();
      if (r.status === "playing") return view(r);
      if (r.status !== "ready") throw new Error("tower_finished");
      const questions = await localQuestions(r.floor + 1, interests, r.used);
      const next: LocalTower = { ...r, status: "playing", questions, used: [...r.used, ...questions.map((q) => q.q)], position: 0, correct: 0 };
      await save(next);
      return view(next);
    },
    async answer(seq, answer) {
      const r = await load();
      if (r.status !== "playing" || seq !== r.seq) throw new Error("tower_finished");
      const item = r.questions[r.position], ok = answer === item.answer;
      const position = r.position + 1, correct = r.correct + (ok ? 1 : 0);
      const result = correct >= FLOOR_PASS ? "passed" : position - correct > FLOOR_QUESTIONS - FLOOR_PASS ? "failed" : null;
      const floor = r.floor + (result === "passed" ? 1 : 0), lives = r.lives - (result === "failed" ? 1 : 0);
      const reward = result === "passed" ? TOWER_REWARDS[floor] ?? 0 : 0;
      const next: LocalTower = {
        ...r, floor, lives, seq: r.seq + 1, earned: r.earned + reward, position: result ? 0 : position, correct: result ? 0 : correct,
        status: !result ? "playing" : floor >= TOWER_FLOORS ? "cleared" : lives <= 0 ? "over" : "ready",
      };
      await save(next);
      return { ...view(next), ok, answer: item.answer, explain: item.explain, result, reward };
    },
  };
}

export const towerMessage = (e: unknown) => {
  const code = e instanceof AuthApiError ? e.code : e instanceof Error ? e.message : "";
  return ({
    network_error: "인터넷 연결을 확인해 주세요.",
    tower_finished: "이번 달 도전이 끝났어요.",
    tower_not_ready: "아직 문제가 모자라요.",
  } as Record<string, string>)[code] ?? "탑을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
};
