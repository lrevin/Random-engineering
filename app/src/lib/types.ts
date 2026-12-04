import type { QuizQuestion, QuizSource } from "./quiz";
import type { RpPart } from "./rank";

/** 틀린 문제 (기록 화면에서 다시 보기용) */
export interface WrongAnswer {
  q: string;
  answer: string;
  explain: string;
}

export interface StudyRecord {
  rewardStatus?: "eligible" | "held" | "ineligible" | "legacy_granted";
  rewardReason?: string | null;
  rewardPolicyVersion?: string;
  timeValidationStatus?: "accepted" | "needs_review";
  studyDate?: string | null;
  eligibility?: {recordAccepted: boolean; xpEligible: boolean; questEligible: boolean; timeQuestEligible: boolean;
    rankEligible: boolean; leaderboardEligible: boolean; studyDayEligible: boolean; repeatEligible: boolean; boostEligible: boolean; policyVersion: string};
  hiddenAt?: string | null;
  studyType?: "study" | "battle";
  battleId?: string | null;
  rankScore?: number | null;
  countsAsStudy?: boolean;
  devOnly?: boolean;
  attemptId?: string;
  items?: {question: QuizQuestion; answer: number | boolean | null; stage?: "main" | "overtime"}[];
  changeSeq?: string;
  verificationStatus?: "client_reported" | "server_verified";
  xpParts?: RpPart[];
  streak?: number;
  syncError?: string;
  memoPending?: {version: string; baseChangeSeq?: string};
  memoConflict?: {memo: string; changeSeq: string};

  id: string;
  topicId: string;
  topicKo: string;
  domain: string;
  category: string;
  level: string;
  memo: string;
  /** 퀴즈 정답 수 */
  score: number;
  /** 퀴즈 문제 수 (보통 10) */
  total: number;
  /** 이번에 얻은 경험치(XP) */
  rp: number;
  wrong: WrongAnswer[];
  /** 공부 시간(초). 퀴즈만 다시 푼 경우 0 */
  studySec: number;
  /** bank: 내장 문제 은행 · ai: AI가 만든 퀴즈 · offline: 오프라인 연습 퀴즈 */
  quizSource: QuizSource;
  studiedAt: string;
  /** 서버에 올라갔는지 (게스트 기록이나 오프라인 저장분은 false) */
  synced: boolean;
}

export interface Prefs {
  nickname: string;
  interests: string[];
  /** 주로 공부할 난이도: 0=골고루, 1=Lv.1 기초, 2=Lv.2 중급, 3=Lv.3 심화 */
  level: 0 | 1 | 2 | 3;
  studyMinutes: number;
  reminderEnabled: boolean;
  /** "HH:MM" */
  reminderTime: string;
}

export const DEFAULT_PREFS: Prefs = {
  nickname: "",
  interests: [],
  level: 0,
  studyMinutes: 15,
  reminderEnabled: true,
  reminderTime: "21:00",
};

/** 공부 → 퀴즈 → 결과 */
export type Stage = "study" | "quiz" | "result";

export interface QuizProgress {
  source: QuizSource;
  questions: QuizQuestion[];
  /** 고른 답 (4지선다는 보기 번호, OX는 true/false). 아직 안 푼 문제는 배열에 없음 */
  answers: (number | boolean)[];
  /** 힌트권으로 지운 보기: 문제 번호 → 보기 번호 2개 */
  hidden?: Record<number, number[]>;
}

export interface QuizResult {
  /** 저장된 기록 id (오답 보기 화면에서 사용) */
  recordId: string;
  score: number;
  total: number;
  rp: number;
  parts: RpPart[];
  userLevelBefore: number;
  userLevelAfter: number;
  /** 분야 랭크 (이름은 예전 그대로 topicTier) */
  topicTierBefore: number;
  topicTierAfter: number;
  streak: number;
}

/** 진행 중인 공부 (앱을 껐다 켜도 이어서 할 수 있도록 저장) */
export interface ActiveSession {
  /** 서버 시간 증거 없이 내장 문제로 진행. 앱 재시작 후에도 이 선택을 유지한다. */
  offlineStudy?: boolean;
  /** 재전송·재시작에서 완료 시각과 제출 UUID가 바뀌지 않도록 보관한다. */
  localRecordId?: string;
  serverAttemptId?: string;
  serverTracking?: boolean;
  serverPendingEvent?: {event:"pause"|"resume"|"quiz"|"extend";id:string};
  topicId: string;
  stage: Stage;
  memo: string;
  studyTotal: number;
  studyLeft: number;
  studyUsed: number;
  /** 공부 없이 퀴즈만 다시 푸는 경우 */
  quizOnly: boolean;
  quiz: QuizProgress | null;
  result: QuizResult | null;
  startedAt: string;
  /** 공부 타이머가 돌고 있으면 끝나는 시각(ms), 멈춰 있으면 null */
  endAt: number | null;
}
