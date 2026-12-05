// 지식의 탑 규칙. 숫자는 앱 app/src/lib/tower.ts 와 같아야 함(서버 시험이 비교).
/** 한 달(한국 시간)에 한 번, 30층, 목숨 3개 */
export const TOWER_FLOORS = 30;
export const TOWER_LIVES = 3;
/** 한 층 = 5문제 중 4문제 맞히기. 두 번 틀리면 그 층은 실패하고 목숨 -1 */
export const FLOOR_QUESTIONS = 5;
export const FLOOR_PASS = 4;
/** 처음 통과하면 주는 톱니바퀴 (층 → 개수), 모두 200 */
export const TOWER_REWARDS = { 5: 20, 10: 25, 15: 30, 20: 35, 25: 40, 30: 50 };

/** 그 층 문제 5개의 난이도(1~3): 위로 갈수록 어려운 문제가 하나씩 늘어남 */
export const floorLevels = (floor) =>
  Array.from({ length: FLOOR_QUESTIONS }, (_, i) => Math.min(3, 1 + Math.floor(((floor - 1) / (TOWER_FLOORS - 1)) * 2.4 + i * 0.15)));

/** 답 하나 반영. result: 그 층이 끝났으면 'passed' · 'failed', 아니면 null */
export function applyTowerAnswer(run, ok) {
  const position = run.position + 1, correct = run.correct + (ok ? 1 : 0);
  const result = correct >= FLOOR_PASS ? 'passed' : position - correct > FLOOR_QUESTIONS - FLOOR_PASS ? 'failed' : null;
  if (!result) return { ...run, position, correct, result, reward: 0 };
  const floor = run.floor + (result === 'passed' ? 1 : 0), lives = run.lives - (result === 'failed' ? 1 : 0);
  return {
    floor, lives, position: 0, correct: 0, result,
    status: floor >= TOWER_FLOORS ? 'cleared' : lives <= 0 ? 'over' : 'ready',
    reward: result === 'passed' ? TOWER_REWARDS[floor] ?? 0 : 0,
  };
}
