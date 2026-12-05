import { connect } from './db.mjs';

/**
 * 푸시 알림 (Expo 푸시 서비스 → 안드로이드는 FCM, iOS는 APNs).
 * 앱이 로그인하면 기기의 Expo 푸시 토큰을 POST /me/push-token 으로 등록하고, 서버는 그 토큰으로 보낸다.
 * 서버 비밀값은 필요 없다 (Expo 계정에서 '푸시 보안'을 켰다면 EXPO_ACCESS_TOKEN 을 서버 환경변수에만 둠).
 * 보내기 실패는 알림만 안 갈 뿐 요청을 실패시키지 않는다. 앱에서 지워진 토큰(DeviceNotRegistered)은 지운다.
 */
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const PUSH_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,180}\]$/;

/** 회원이 따로 끌 수 있는 알림 종류와, 그 종류에 들어가는 알림(data.type) */
export const PUSH_KINDS = ['battle', 'poke', 'team'];
const KIND_OF = { battle_challenge: 'battle', poke: 'poke', team_nudge: 'team' };

export function createPush({ fetcher = fetch, accessToken = process.env.EXPO_ACCESS_TOKEN, connectionFactory = connect, log = console.error } = {}) {
  async function withDb(fn) { const db = await connectionFactory(); try { return await fn(db); } finally { await db.end(); } }
  return {
    async register(db, userId, token, platform) {
      if (typeof token !== 'string' || !PUSH_TOKEN.test(token) || !['android', 'ios'].includes(platform)) return false;
      // 같은 기기로 다른 계정에 로그인하면 토큰이 새 계정으로 옮겨감
      await db.execute('INSERT INTO push_tokens(token,user_id,platform) VALUES (?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id),platform=VALUES(platform),updated_at=CURRENT_TIMESTAMP(3)', [token, userId, platform]);
      return true;
    },
    async unregister(db, userId, token) {
      await db.execute('DELETE FROM push_tokens WHERE token=? AND user_id=?', [String(token ?? ''), userId]);
    },
    /** 끈 알림 종류 읽기 · 바꾸기 */
    async offKinds(db, userId) {
      const [[r]] = await db.execute('SELECT off_kinds FROM push_preferences WHERE user_id=?', [userId]);
      return String(r?.off_kinds ?? '').split(',').filter((k) => PUSH_KINDS.includes(k));
    },
    async setOffKinds(db, userId, off) {
      if (!Array.isArray(off) || off.some((k) => !PUSH_KINDS.includes(k))) return null;
      const value = PUSH_KINDS.filter((k) => off.includes(k));
      await db.execute('INSERT INTO push_preferences(user_id,off_kinds) VALUES (?,?) ON DUPLICATE KEY UPDATE off_kinds=VALUES(off_kinds)', [userId, value.join(',')]);
      return value;
    },
    /** 회원 한 명의 모든 기기로 보냄 (트랜잭션 밖에서 부름). 회원이 끈 종류면 보내지 않음 */
    async send(userId, { title, body, data = {}, channelId = 'battle' }) {
      try {
        const tokens = await withDb(async (db) => (await db.execute('SELECT token FROM push_tokens WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM push_preferences p WHERE p.user_id=push_tokens.user_id AND FIND_IN_SET(?,p.off_kinds)) ORDER BY updated_at DESC LIMIT 5', [userId, KIND_OF[data.type] ?? '']))[0].map((r) => r.token));
        if (!tokens.length) return 0;
        const res = await fetcher(EXPO_PUSH_URL, {
          method: 'POST', signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
          body: JSON.stringify(tokens.map((to) => ({ to, title, body, data, sound: 'default', priority: 'high', channelId }))),
        });
        if (!res.ok) { log(`Push: expo ${res.status}`); return 0; }
        const tickets = (await res.json())?.data ?? [];
        const gone = tokens.filter((_, i) => tickets[i]?.details?.error === 'DeviceNotRegistered');
        if (gone.length) await withDb((db) => db.execute(`DELETE FROM push_tokens WHERE token IN (${gone.map(() => '?').join(',')})`, gone));
        return tickets.filter((t) => t?.status === 'ok').length;
      } catch (e) {
        log('Push: ' + (e?.message ?? e));
        return 0;
      }
    },
  };
}
