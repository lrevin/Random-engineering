/** 주간 리그 (서버 api/mysql/league-service.mjs, 규칙 숫자는 league-policy.mjs와 같아야 함 — 서버 시험이 비교) */
import { mysqlAuth } from "./auth";
import { AuthApiError } from "./auth-client";
import type { RankingEntry } from "./leaderboard";

export const LEAGUE_SIZE = 20;
export const LEAGUE_REWARDS = [50, 30, 20];

export interface League {
  /** 이번 주가 끝나는 시각 */
  endsAt: string;
  entries: RankingEntry[];
  /** 지난주 내 결과 (참가하지 않았으면 null) */
  last: null | { rank: number; gears: number; claimed: boolean };
}

export const getLeague = () => mysqlAuth.apiRequest("/me/league", undefined, "GET") as Promise<League>;
export const claimLeague = () => mysqlAuth.apiRequest("/me/league/claim", {}, "POST") as Promise<League>;

export const leagueMessage = (e: unknown) =>
  e instanceof AuthApiError && e.code === "network_error" ? "인터넷 연결을 확인해 주세요." : "리그를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
