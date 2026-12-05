// 주간 리그 규칙. 숫자는 앱 app/src/lib/league.ts 와 같아야 함(서버 시험이 비교).
/** 한 조 인원 */
export const LEAGUE_SIZE = 20;
/** 지난주 1~3등 보상 (톱니바퀴) */
export const LEAGUE_REWARDS = [50, 30, 20];
/** 조에서 XP를 얻은 사람이 이만큼은 있어야 보상이 있음 (혼자 있는 조에서 매주 받아 가는 것 방지) */
export const LEAGUE_MIN_PLAYERS = 3;
/** 레벨 차이가 이보다 크면 다른 조 (조가 LEAGUE_FEW_GROUPS개보다 적을 때는 상관없이 모음) */
export const LEAGUE_LEVEL_GAP = 10;
export const LEAGUE_FEW_GROUPS = 3;

/** 들어갈 조: 레벨이 가장 가까운 빈자리 조, 없으면 null(새 조). groups = [{id, level}] 빈자리 있는 조, total = 이번 주 조 전체 수 */
export function pickLeague(groups, level, total) {
  const near = [...groups].sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level))[0];
  if (!near) return null;
  return Math.abs(near.level - level) <= LEAGUE_LEVEL_GAP || total < LEAGUE_FEW_GROUPS ? near : null;
}

/** XP가 많은 순서로 등수를 매김 (같은 XP는 같은 등수) */
export function rankLeague(rows) {
  let prev = null, rank = 0;
  return [...rows].sort((a, b) => b.xp - a.xp).map((r, i) => {
    if (r.xp !== prev) { rank = i + 1; prev = r.xp; }
    return { ...r, rank };
  });
}

/** 지난주 보상: XP를 얻은 1~3등만 */
export function leagueReward(ranked, userId) {
  const me = ranked.find((r) => r.id === userId);
  if (!me || me.xp <= 0 || ranked.filter((r) => r.xp > 0).length < LEAGUE_MIN_PLAYERS) return 0;
  return LEAGUE_REWARDS[me.rank - 1] ?? 0;
}
