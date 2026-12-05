// 보안 검토(2026-11-17)에서 고친 것들 확인 (DB 없이)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { overLimit } from './client-key.mjs';
import { quizProxyRoutes, QUIZ_DAILY_LIMIT, QUIZ_FRESH_DAILY_LIMIT } from './quiz-proxy.mjs';
import { adRewardRoutes } from '../mysql/ad-reward.mjs';
import { createServer } from './server.mjs';
import { CLIENT_RECORD_DAILY_LIMIT, DAILY_XP_STUDY_LIMIT, capDailyXp } from '../mysql/reward-eligibility.mjs';

test('요청 제한 표가 가득 차도 새 사람은 막지 않고 가장 오래된 칸을 버림', () => {
  const hits = new Map();
  for (let i = 0; i < 5; i++) assert.equal(overLimit(hits, 'fake' + i, 10, 1000, { max: 5 }), false);
  assert.equal(overLimit(hits, 'real', 10, 1000, { max: 5 }), false);
  assert.equal(hits.size, 5); assert.ok(!hits.has('fake0') && hits.has('real'));
  for (let i = 0; i < 9; i++) overLimit(hits, 'real', 10, 1000, { max: 5 });
  assert.equal(overLimit(hits, 'real', 10, 1000, { max: 5 }), true);
  assert.equal(overLimit(hits, 'real', 10, 61001, { max: 5 }), false, '1분 지나면 다시');
});

test('전체 요청은 IP마다 분당 한도', async () => {
  const server = createServer({ topics: {}, bank: {}, ipLimit: 3 });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/health`;
  try {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await fetch(url)).status);
    assert.deepEqual(codes, [200, 200, 200, 429]);
  } finally { server.close(); }
});

function fakeReq(body, auth = 'Bearer ok') {
  const data = Buffer.from(JSON.stringify(body));
  return { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, async *[Symbol.asyncIterator]() { yield data; } };
}
const auth = { async me(h) { if (h !== 'Bearer ok') { const { AuthError } = await import('./auth.mjs'); throw new AuthError('unauthorized', 401); } return { user: { id: 'u1' } }; } };

test('이전 AI 직접 요청은 회원 인증 후 학습 발급 경로로 안내하고 LLM을 중복 호출하지 않음',async()=>{
 const sent=[];const route=quizProxyRoutes(auth,{url:'http://q',token:'test',fetcher:()=>sent.push(1)});
 let out;await route(fakeReq({topicId:'ds-01'},'Bearer bad'),'/me/quiz',(s,b)=>out=[s,b]);assert.equal(out[0],401);
 await route(fakeReq({topicId:'ds-01'}),'/me/quiz',(s,b)=>out=[s,b]);assert.deepEqual(out,[409,{error:'quiz_activity_required'}]);assert.equal(sent.length,0);
});

test('앱에는 퀴즈 서버 토큰이 없음', () => {
  const quiz = readFileSync(new URL('../../app/src/lib/quiz.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(quiz, /QUIZ_SERVER_TOKEN|x-quiz-token/);
});

test('광고 단위 설정이 없으면 광고 보상을 지급하지 않음', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const msg = new URLSearchParams({ ad_unit: '1', transaction_id: 't1', user_id: '11111111-2222-3333-4444-555555555555' }).toString();
  const q = `${msg}&signature=${sign('sha256', Buffer.from(msg), { key: privateKey, dsaEncoding: 'der' }).toString('base64url')}&key_id=1`;
  const grants = [];
  const route = adRewardRoutes({ async grant(...a) { grants.push(a); return 'granted'; } }, { getKey: async () => publicKey, adUnits: [] });
  let out; const err = console.error; console.error = () => {};
  try { await route({ method: 'GET', url: '/ads/admob/ssv?' + q }, '/ads/admob/ssv', (s, b) => { out = [s, b]; }); } finally { console.error = err; }
  assert.deepEqual(out, [200, { ok: false, reason: 'ad_units_not_configured' }]);
  assert.equal(grants.length, 0);
});

test('규칙이 코드에 들어 있음: 기록 하루 제한 · 보스전 검증 문제만 · 팀은 들어온 뒤 XP · 믿을 만한 신고만', () => {
  assert.equal(CLIENT_RECORD_DAILY_LIMIT, 3);
  const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(src('../mysql/record-service.mjs'), /client_daily_limit/);
  const boss = src('../mysql/boss-service.mjs');
  assert.match(boss, /a\.verification_status='server_verified'/); assert.doesNotMatch(boss, /question_snapshot/);
  assert.match(src('../mysql/team-service.mjs'), /GREATEST\(\?,m\.joined_at\)/);
  assert.match(src('../mysql/leaderboard-service.mjs'), /ru\.created_at<=DATE_SUB/);
});

test('경험치는 하루 5판까지: 6판째부터 0, 기록 저장에 연결됨', () => {
  assert.equal(DAILY_XP_STUDY_LIMIT, 5);
  const xp = { total: 80, parts: [{ label: '기본 경험치', value: 80 }], streak: 4, multiplier: 2 };
  assert.equal(capDailyXp(xp, 4), xp);
  for (const n of [5, 6, 100]) { const r = capDailyXp(xp, n); assert.equal(r.total, 0); assert.equal(r.parts.reduce((a, p) => a + p.value, 0), 0); assert.equal(r.streak, 4); }
  assert.match(readFileSync(new URL('../mysql/record-service.mjs', import.meta.url), 'utf8'), /return capDailyXp[(]/);
});

test('토큰 갱신: 응답을 못 받으면 다시 받고, 새 토큰을 쓴 뒤 옛 토큰이나 버린 토큰이 오면 로그인을 끊음', async () => {
  const { createAuth, tokenHash } = await import('./auth.mjs');
  const old = () => 'a'.repeat(64);
  const make = () => {
    let tick = 100; const session = { id: 's', revoked_at: null, valid: 1 }, tokens = new Map();
    const key = (h) => h.toString('hex'), add = (h) => tokens.set(key(h), { consumed_at: null, revoked_at: null, valid: 1, recent: 1 });
    add(tokenHash(old()));
    const db = { beginTransaction() {}, commit() {}, rollback() {}, end() {}, async execute(q, a) {
      tick++;
      if (/^SELECT t\.session_id/.test(q)) return [tokens.has(key(a[0])) ? [{ session_id: 's', user_id: 'u' }] : []];
      if (/FROM users/.test(q)) return [[{ id: 'u', status: 'active', auth_version: 1 }]];
      if (/FROM auth_sessions WHERE id=\? FOR UPDATE/.test(q)) return [[{ ...session }]];
      if (/COUNT/.test(q)) return [[{ n: [...tokens].filter(([k, t]) => k !== key(a[1]) && t.consumed_at >= a[2] && t.consumed_at).length }]];
      if (/FROM refresh_tokens WHERE token_hash/.test(q)) return [[{ ...tokens.get(key(a[0])) }]];
      if (/consumed_at IS NULL AND revoked_at IS NULL/.test(q)) { for (const t of tokens.values()) if (!t.consumed_at && !t.revoked_at) t.revoked_at = tick; return [{}]; }
      if (/SET consumed_at/.test(q)) { tokens.get(key(a[0])).consumed_at = tick; return [{}]; }
      if (/^UPDATE auth_sessions/.test(q)) { session.revoked_at = tick; return [{}]; }
      if (/^INSERT INTO refresh_tokens/.test(q)) { add(a[0]); return [{}]; }
      return [[]];
    } };
    const auth = createAuth({ secret: 'x'.repeat(40), connectionFactory: async () => db });
    return { session, tokens, refresh: async (t) => (await auth.refresh({ refreshToken: t })).refreshToken, key };
  };
  const bad = { code: 'unauthorized' };
  // 응답을 못 받아 다시 요청 → 새 토큰, 로그인 유지
  let s = make(); const lost = await s.refresh(old()), got = await s.refresh(old());
  assert.notEqual(lost, got); assert.equal(s.session.revoked_at, null);
  const next = await s.refresh(got);
  // 새 토큰을 쓴 뒤 옛 토큰이 다시 오면 도난으로 봄
  await assert.rejects(s.refresh(old()), bad); assert.ok(s.session.revoked_at); await assert.rejects(s.refresh(next), bad);
  // 버린 토큰을 쓰는 쪽이 있으면 도난으로 봄
  s = make(); const dropped = await s.refresh(old()); await s.refresh(old());
  await assert.rejects(s.refresh(dropped), bad); assert.ok(s.session.revoked_at);
  // 시간이 지나면 다시 못 받음
  s = make(); await s.refresh(old()); s.tokens.get(s.key(tokenHash(old()))).recent = 0;
  await assert.rejects(s.refresh(old()), bad); assert.ok(s.session.revoked_at);
});

test('모든 기기 로그아웃: 로그인·토큰·알림을 모두 끊고, 토큰이 없거나 예전 것이면 거절', async () => {
  const { createAuth, adminAccessToken } = await import('./auth.mjs');
  const { authRoutes } = await import('./auth-http.mjs');
  const secret = 'x'.repeat(40), ran = []; let version = 1;
  const db = { beginTransaction() {}, commit() {}, rollback() {}, end() {}, async execute(q) { if (/^SELECT/.test(q)) return [[{ id: 'u', status: 'active', auth_version: version }]]; if (/^UPDATE users/.test(q)) version++; ran.push(q); return [{}]; } };
  const route = authRoutes(createAuth({ secret, connectionFactory: async () => db }));
  const call = async (authorization, method = 'POST') => { let out; await route({ method, headers: { authorization }, socket: { remoteAddress: '10.0.0.1' } }, '/auth/logout-all', (st) => { out = st; }); return out; };
  const token = 'Bearer ' + await adminAccessToken({ id: 'u', auth_version: 1 }, secret);
  assert.equal(await call(undefined), 401); assert.equal(await call(token, 'GET'), 405); assert.equal(ran.length, 0);
  assert.equal(await call(token), 204);
  for (const t of ['UPDATE users', 'UPDATE auth_sessions', 'UPDATE refresh_tokens', 'DELETE FROM push_tokens']) assert.ok(ran.some((q) => q.startsWith(t)), t);
  assert.equal(await call(token), 401, '이미 나간 접속 토큰도 못 씀');
});

test('로그인: 같은 이메일로 10번 틀리면 IP가 달라도 15분 동안 막힘, 맞히면 초기화', async () => {
  const { authRoutes, LOGIN_FAIL_LIMIT } = await import('./auth-http.mjs');
  const { AuthError } = await import('./auth.mjs');
  let ok = false;
  const route = authRoutes({ async login(b) { if (ok && b.password === 'right') return { ok: true }; throw new AuthError('invalid_credentials', 401); } }, { limits: { login: 1000 } });
  const req = (email, password, ip) => { const data = Buffer.from(JSON.stringify({ email, password })); return { method: 'POST', headers: { 'content-type': 'application/json' }, socket: { remoteAddress: ip }, async *[Symbol.asyncIterator]() { yield data; } }; };
  const call = async (...a) => { let out; await route(req(...a), '/auth/login', (s, b) => { out = [s, b]; }); return out; };
  for (let i = 0; i < LOGIN_FAIL_LIMIT; i++) assert.equal((await call('Victim@x.com', 'w' + i, '10.0.0.' + i))[0], 401);
  assert.deepEqual(await call('victim@x.com', 'w', '10.9.9.9'), [429, { error: 'too_many_attempts' }]);
  assert.equal((await call('other@x.com', 'w', '10.9.9.9'))[0], 401, '다른 계정은 그대로');
  ok = true;
  assert.equal((await call('other@x.com', 'right', '10.9.9.9'))[0], 200);
});

test('탈퇴 취소 주소도 비밀번호를 맞혀 보는 데 못 씀: 가짜 토큰으로 요청 제한을 피할 수 없고 로그인 실패 횟수를 같이 셈', async () => {
  const { authRoutes, createLoginGuard, LOGIN_FAIL_LIMIT } = await import('./auth-http.mjs');
  const { accountRoutes } = await import('../mysql/account-http.mjs');
  const { AuthError } = await import('./auth.mjs');
  const guard = createLoginGuard(), bad = async () => { throw new AuthError('invalid_credentials', 401); };
  const login = authRoutes({ login: bad }, { limits: { login: 1000 }, guard }), account = accountRoutes({ cancelDeletion: bad }, { guard });
  const fake = (n) => `Bearer a.${Buffer.from(JSON.stringify({ sub: 'fake' + n })).toString('base64url')}.b`;
  const call = async (route, path, email, ip, n = 0) => {
    const data = Buffer.from(JSON.stringify({ email, password: 'w' + n })); let out;
    await route({ method: 'POST', headers: { 'content-type': 'application/json', authorization: fake(n) }, socket: { remoteAddress: ip }, async *[Symbol.asyncIterator]() { yield data; } }, path, (s, b) => { out = [s, b]; });
    return out;
  };
  // 토큰 속 회원 id를 바꿔 가며 보내도 같은 주소면 분당 10번까지
  for (let i = 0; i < 10; i++) assert.equal((await call(account, '/auth/cancel-deletion', `a${i}@x.com`, '10.0.0.1', i))[0], 401);
  assert.deepEqual(await call(account, '/auth/cancel-deletion', 'z@x.com', '10.0.0.1', 99), [429, { error: 'rate_limited' }]);
  // 주소를 바꿔도 같은 이메일은 로그인과 합쳐 10번까지
  for (let i = 0; i < LOGIN_FAIL_LIMIT; i++) assert.equal((await call(i % 2 ? login : account, i % 2 ? '/auth/login' : '/auth/cancel-deletion', 'v@x.com', '10.1.0.' + i, i))[0], 401);
  assert.deepEqual(await call(account, '/auth/cancel-deletion', 'V@x.com', '10.2.0.1'), [429, { error: 'too_many_attempts' }]);
  assert.deepEqual(await call(login, '/auth/login', 'v@x.com', '10.2.0.2'), [429, { error: 'too_many_attempts' }]);
});

test('로그인 시도를 한꺼번에 많이 보내도 실패 횟수 제한을 넘지 못함', async () => {
  const { authRoutes, LOGIN_FAIL_LIMIT } = await import('./auth-http.mjs');
  const { AuthError } = await import('./auth.mjs');
  let tried = 0;
  const route = authRoutes({ async login() { tried++; await new Promise((r) => setTimeout(r, 20)); throw new AuthError('invalid_credentials', 401); } }, { limits: { login: 1000 } });
  await Promise.all(Array.from({ length: 50 }, (_, i) => {
    const data = Buffer.from(JSON.stringify({ email: 'v@x.com', password: 'w' + i }));
    return route({ method: 'POST', headers: { 'content-type': 'application/json' }, socket: { remoteAddress: '10.0.1.' + i }, async *[Symbol.asyncIterator]() { yield data; } }, '/auth/login', () => {});
  }));
  assert.equal(tried, LOGIN_FAIL_LIMIT);
});

test('광고 확인: 모르는 키 번호를 계속 보내도 구글 공개키를 1분에 한 번만 다시 받음', async () => {
  const { googleKeys } = await import('../mysql/ad-reward.mjs');
  let fetched = 0;
  const getKey = googleKeys({ fetcher: async () => { fetched++; return { ok: true, json: async () => ({ keys: [] }) }; } });
  for (let i = 0; i < 20; i++) { await getKey('k' + i); await getKey('k' + i, true); }
  assert.equal(fetched, 1);
});

test('첫 결제 결과를 확인하는 중이면 새 결제를 시작하지 않음 (두 번 결제 방지)', async () => {
  const { createSubscriptionService } = await import('../mysql/subscription-service.mjs');
  const writes = [];
  const db = {
    async execute(sql) {
      if (sql.includes('FROM users WHERE id=?')) return [[{ id: 'u1', status: 'active', auth_version: 1 }]];
      if (sql.startsWith('SELECT * FROM subscriptions')) return [[{ user_id: 'u1', status: 'pending', billing_key: 'bk', customer_key: 'ck' }]];
      writes.push(sql); return [[]];
    },
    async beginTransaction() {}, async commit() {}, async rollback() {}, async end() {},
  };
  const subs = createSubscriptionService({ auth: { verifyAccess: async () => ({ sub: 'u1', av: 1 }) }, toss: {}, clientKey: 'test', secret: 'x'.repeat(32), connectionFactory: async () => db });
  await assert.rejects(subs.checkout('Bearer x'), { code: 'PAYMENT_PENDING' });
  assert.deepEqual(writes, []);
});

test('비밀번호 바꾸기: 지금 비밀번호가 맞아야 하고, 다른 기기는 끊기고 이 기기는 새 로그인을 받음', async () => {
  const { createAuth, adminAccessToken } = await import('./auth.mjs');
  const { authRoutes, LOGIN_FAIL_LIMIT } = await import('./auth-http.mjs');
  const bcrypt = (await import('bcryptjs')).default;
  const secret = 'x'.repeat(40), ran = []; let version = 1, hash = await bcrypt.hash('old-password', 4), social = false;
  const db = { beginTransaction() {}, commit() {}, rollback() {}, end() {}, async execute(q, a) {
    ran.push(q);
    if (/FROM auth_identities/.test(q)) return [social ? [] : [{ email: 'a@b.co', password_hash: hash }]];
    if (/FROM users/.test(q)) return [[{ id: 'u', status: 'active', auth_version: version }]];
    if (/^UPDATE users/.test(q)) version++;
    if (/^UPDATE auth_identities/.test(q)) { const ok = a[2] === hash; if (ok) hash = a[0]; return [{ affectedRows: ok ? 1 : 0 }]; }
    return [{}];
  } };
  const route = authRoutes(createAuth({ secret, connectionFactory: async () => db }), { limits: { password: 100 } });
  const call = async (body) => { const data = Buffer.from(JSON.stringify(body)), authorization = 'Bearer ' + await adminAccessToken({ id: 'u', auth_version: version }, secret); let out; await route({ method: 'POST', headers: { authorization, 'content-type': 'application/json' }, socket: { remoteAddress: '10.0.0.1' }, async *[Symbol.asyncIterator]() { yield data; } }, '/auth/password', (s, b) => { out = [s, b]; }); return out; };
  assert.deepEqual(await call({ currentPassword: 'old-password', newPassword: 'short' }), [400, { error: 'weak_password' }]);
  assert.deepEqual(await call({ currentPassword: 'nope', newPassword: 'new-password' }), [403, { error: 'wrong_password' }]);
  assert.equal(version, 1); assert.ok(!ran.some((q) => q.startsWith('UPDATE')));
  const [status, session] = await call({ currentPassword: 'old-password', newPassword: 'new-password', pushToken: 'T' });
  assert.equal(status, 200); assert.ok(session.accessToken && session.refreshToken); assert.equal(version, 2);
  assert.ok(await bcrypt.compare('new-password', hash)); assert.ok(ran.some((q) => /^DELETE FROM push_tokens WHERE user_id=. AND token<>/.test(q)));
  social = true; assert.deepEqual(await call({ currentPassword: 'x', newPassword: 'new-password' }), [409, { error: 'no_password' }]); social = false;
  for (let i = 0; i < LOGIN_FAIL_LIMIT; i++) assert.equal((await call({ currentPassword: 'nope', newPassword: 'new-password' }))[0], 403);
  assert.equal((await call({ currentPassword: 'new-password', newPassword: 'another-password' }))[0], 429);
});

test('알림 골라 받기: 끈 종류는 보내지 않고, 모르는 종류는 거절', async () => {
  const { createPush } = await import('./push.mjs');
  let off = ''; const asked = [];
  const db = { end() {}, async execute(q, a) {
    if (/^INSERT INTO push_preferences/.test(q)) { off = a[1]; return [{}]; }
    if (/^SELECT off_kinds/.test(q)) return [off ? [{ off_kinds: off }] : []];
    asked.push(a[1]); return [a[1] && off.split(',').includes(a[1]) ? [] : [{ token: 'ExponentPushToken[aaaaaaaaaaaa]' }]];
  } };
  const push = createPush({ connectionFactory: async () => db, fetcher: async () => ({ ok: true, json: async () => ({ data: [{ status: 'ok' }] }) }) });
  assert.deepEqual(await push.offKinds(db, 'u'), []);
  assert.equal(await push.setOffKinds(db, 'u', ['nope']), null); assert.equal(await push.setOffKinds(db, 'u', 'poke'), null);
  assert.deepEqual(await push.setOffKinds(db, 'u', ['poke', 'battle', 'poke']), ['battle', 'poke']);
  assert.equal(await push.send('u', { title: 't', body: 'b', data: { type: 'poke' } }), 0);
  assert.equal(await push.send('u', { title: 't', body: 'b', data: { type: 'team_nudge' } }), 1);
  assert.equal(await push.send('u', { title: 't', body: 'b', data: { type: 'weekly_report' } }), 1);
  assert.deepEqual(asked, ['poke', 'team', '']);
});

test('문제 신고: 로그인 없이도 받지만 문제 은행에 있는 문제만, 같은 문제는 정해진 만큼만 저장', async () => {
  const { createReportService, GUEST_REPORTS_PER_QUESTION } = await import('../mysql/report-service.mjs');
  const saved = []; let same = 0;
  const db = { end() {}, async execute(q, a) {
    if (/FROM topics/.test(q)) return [a[0] === 'ds-stack' ? [{ id: a[0] }] : []];
    if (/FROM questions q/.test(q)) return [a[1] === '스택은?' ? [{ id: 'q1' }] : []];
    if (/COUNT/.test(q)) return [[{ n: same }]];
    saved.push(a); return [{}];
  } };
  const s = createReportService({ auth: { me: async () => ({ user: { id: 'u' } }) }, connectionFactory: async () => db });
  const b = { topicId: 'ds-stack', q: ' 스택은? ', reason: 'answer' };
  for (const bad of [{ ...b, reason: 'x' }, { ...b, q: '' }, { ...b, q: 'a'.repeat(401) }, { ...b, topicId: "a'b" }]) await assert.rejects(s.report(undefined, bad), { code: 'invalid_request' });
  await assert.rejects(s.report(undefined, { ...b, topicId: 'none' }), { code: 'not_found' });
  await assert.rejects(s.report(undefined, { ...b, q: '아무 글' }), { code: 'not_found' });
  await s.report(undefined, b); assert.deepEqual([saved[0][0], saved[0][2], saved[0][4]], [null, 'q1', '스택은?']);
  same = GUEST_REPORTS_PER_QUESTION; await s.report(undefined, b); assert.equal(saved.length, 1);
  await s.report('Bearer x', { ...b, q: 'AI가 만든 문제' }); assert.deepEqual([saved[1][0], saved[1][2]], ['u', null]);
});
