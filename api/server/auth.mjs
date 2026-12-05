import { randomBytes, randomUUID, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { connect, transaction } from './db.mjs';

const ISSUER = 'ppobgong-api', AUDIENCE = 'ppobgong-app';
/** 회원 탈퇴 유예 기간: 이 기간 안에 다시 로그인하면 탈퇴가 철회되고, 지나면 서버가 정보를 지움 (account-service purgeExpiredAccounts) */
export const DELETION_GRACE_DAYS = 30;
/** 토큰을 새로 받는 응답이 인터넷 문제로 사라졌을 때, 이 시간 안에는 직전 토큰으로 다시 받을 수 있음 (갑자기 로그아웃되지 않게) */
export const REFRESH_RETRY_SECONDS = 600;
/** 이 회원의 모든 로그인을 끊음. 거래 안에서, users 행을 잠근 뒤에 부를 것 */
export async function revokeAllSessions(db, userId) {
  await db.execute('UPDATE users SET auth_version=auth_version+1 WHERE id=?', [userId]);
  await db.execute('UPDATE auth_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE user_id=?', [userId]);
  await db.execute('UPDATE refresh_tokens t JOIN auth_sessions s ON s.id=t.session_id SET t.revoked_at=COALESCE(t.revoked_at,UTC_TIMESTAMP(3)) WHERE s.user_id=?', [userId]);
}
/** 탈퇴 신청 중인 계정이 다시 로그인하면: 유예 기간 안이면 되살림(restored), 지났으면 거절 */
async function restoreIfDeleting(db, user) {
  if (user.status !== 'deleting') return false;
  if (!Number(user.cancellable)) throw new AuthError('deletion_period_expired', 409);
  await db.execute("UPDATE users SET status='active',deletion_requested_at=NULL WHERE id=?", [user.id]);
  user.status = 'active';
  return true;
}
/** 운영자 도구 전용: 회원 한 명의 짧은 로그인 토큰 (EC2의 JWT_SECRET 필요, 앱·API로는 노출되지 않음) */
export async function adminAccessToken(user, secret = process.env.JWT_SECRET, seconds = 120) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('JWT_SECRET must contain at least 32 bytes');
  return new SignJWT({av:user.auth_version}).setProtectedHeader({alg:'HS256',typ:'JWT'}).setSubject(user.id)
    .setIssuer(ISSUER).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(`${seconds}s`).sign(new TextEncoder().encode(secret));
}
export const tokenHash = token => createHash('sha256').update(token).digest();
export class AuthError extends Error {
  constructor(code, status=400) { super(code); this.code=code; this.status=status; }
}
export async function passwordMatches(value, hash) {
  return typeof value==='string' && Buffer.byteLength(value,'utf8')<=72 && !!value && typeof hash==='string' ? bcrypt.compare(value,hash) : false;
}
export function normalizeEmail(value) {
  if (typeof value !== 'string') throw new AuthError('bad_request');
  const email=value.trim().toLowerCase();
  if (email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError('invalid_email');
  return email;
}
function password(value, signup=false) {
  if (typeof value!=='string' || Buffer.byteLength(value,'utf8')>72 || !value) throw new AuthError(signup?'weak_password':'invalid_credentials',signup?400:401);
  // 가입 규칙: 8자 이상이면 됨 (대문자·특수문자 강제 없음). 72바이트 상한은 bcrypt 제한이라 위에서 유지
  if (signup && [...value].length<8) throw new AuthError('weak_password');
  return value;
}
function refreshToken(value) {
  if (typeof value!=='string' || !/^[a-zA-Z0-9_-]{64}$/.test(value)) throw new AuthError('unauthorized',401);
  return value;
}

export function createAuth({ secret=process.env.JWT_SECRET, connectionFactory=connect, accessSeconds=900, sessionDays=30 }={}) {
  if (typeof secret!=='string' || Buffer.byteLength(secret)<32) throw new Error('JWT_SECRET must contain at least 32 bytes');
  const key=new TextEncoder().encode(secret);
  const dummy=bcrypt.hash(randomBytes(32).toString('hex'),12);
  async function withDb(fn) { const db=await connectionFactory(); try { return await fn(db); } finally { await db.end(); } }
  async function access(user) {
    return new SignJWT({av:user.auth_version}).setProtectedHeader({alg:'HS256',typ:'JWT'}).setSubject(user.id)
      .setIssuer(ISSUER).setAudience(AUDIENCE).setIssuedAt().setExpirationTime(`${accessSeconds}s`).sign(key);
  }
  async function newSession(db,user,email,hasPassword=true) {
    const id=randomUUID(), token=randomBytes(48).toString('base64url');
    await db.execute('INSERT INTO auth_sessions(id,user_id,expires_at) VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? DAY))',[id,user.id,sessionDays]);
    await db.execute('INSERT INTO refresh_tokens(token_hash,session_id,expires_at) SELECT ?,id,expires_at FROM auth_sessions WHERE id=?',[tokenHash(token),id]);
    return { accessToken:await access(user),refreshToken:token,expiresIn:accessSeconds,user:{id:user.id,email,hasPassword} };
  }
  async function verifyAccess(header) {
    if(typeof header!=='string' || !header.startsWith('Bearer ')) throw new AuthError('unauthorized',401);
    let payload;
    try { ({payload}=await jwtVerify(header.slice(7),key,{algorithms:['HS256'],issuer:ISSUER,audience:AUDIENCE})); }
    catch { throw new AuthError('unauthorized',401); }
    if(typeof payload.sub!=='string' || !Number.isInteger(payload.av)) throw new AuthError('unauthorized',401);
    return payload;
  }
  return {
    verifyAccess,
    async signup(body) {
      const email=normalizeEmail(body.email), hash=await bcrypt.hash(password(body.password,true),12);
      try {
        return await withDb(db=>transaction(db,async()=>{
          const user={id:randomUUID(),auth_version:1};
          await db.execute('INSERT INTO users(id) VALUES (?)',[user.id]);
          await db.execute("INSERT INTO auth_identities(id,user_id,provider,provider_subject,email,password_hash) VALUES (?,?,'email',?,?,?)",[randomUUID(),user.id,email,email,hash]);
          await db.execute('INSERT INTO user_sync_states(user_id) VALUES (?)',[user.id]);
          // Email verification is not introduced yet: email_verified_at stays NULL.
          return newSession(db,user,email);
        }));
      } catch(error) { if(error.code==='ER_DUP_ENTRY') throw new AuthError('email_taken',409); throw error; }
    },
    async login(body) {
      const email=normalizeEmail(body.email), plain=password(body.password);
      return withDb(async db=>{
        const [[identity]]=await db.execute("SELECT user_id,password_hash FROM auth_identities WHERE provider='email' AND provider_subject=?",[email]);
        const matches=await bcrypt.compare(plain,identity?.password_hash ?? await dummy);
        if(!identity || !matches) throw new AuthError('invalid_credentials',401);
        return transaction(db,async()=>{
          const [[user]]=await db.execute(`SELECT id,status,auth_version,deletion_requested_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL ${DELETION_GRACE_DAYS} DAY) AS cancellable FROM users WHERE id=? FOR UPDATE`,[identity.user_id]);
          const [[current]]=await db.execute("SELECT password_hash FROM auth_identities WHERE user_id=? AND provider='email'",[identity.user_id]);
          if(!user || current?.password_hash!==identity.password_hash) throw new AuthError('invalid_credentials',401);
          // 탈퇴 신청 후 30일 안에 다시 로그인하면 탈퇴 철회
          const restored=await restoreIfDeleting(db,user);
          if(user.status!=='active') throw new AuthError('invalid_credentials',401);
          return {...await newSession(db,user,email),...(restored?{restored:true}:{})};
        });
      });
    },
    /**
     * 카카오 로그인: 카카오 회원번호(subject)로 계정을 찾고, 없으면 새로 만든다.
     * 같은 이메일의 기존 이메일 계정과 자동으로 합치지 않는다 (남의 계정을 가로채는 일을 막기 위해).
     * subject와 email은 서버가 카카오 API에서 직접 받은 값만 넘겨야 한다.
     */
    async kakaoLogin({subject,email=null,restore=false}) {
      if(typeof subject!=='string' || !/^[0-9]{1,20}$/.test(subject)) throw new AuthError('bad_request');
      const mail=typeof email==='string' && email.length<=254 ? email.trim().toLowerCase() : null;
      return withDb(db=>transaction(db,async()=>{
        const [[identity]]=await db.execute("SELECT user_id FROM auth_identities WHERE provider='kakao' AND provider_subject=? FOR UPDATE",[subject]);
        if(identity) {
          const [[user]]=await db.execute(`SELECT id,status,auth_version,deletion_requested_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL ${DELETION_GRACE_DAYS} DAY) AS cancellable FROM users WHERE id=? FOR UPDATE`,[identity.user_id]);
          if(!user) throw new AuthError('invalid_credentials',401);
          // 탈퇴 신청 후 30일 안에 다시 카카오 로그인하면 탈퇴 철회 (restore 값은 예전 앱 호환용, 이제 항상 철회)
          void restore;
          const restored=await restoreIfDeleting(db,user);
          if(user.status!=='active') throw new AuthError('invalid_credentials',401);
          if(mail) await db.execute("UPDATE auth_identities SET email=? WHERE provider='kakao' AND provider_subject=?",[mail,subject]);
          return {...await newSession(db,user,mail,false),isNew:false,...(restored?{restored:true}:{})};
        }
        const user={id:randomUUID(),auth_version:1};
        await db.execute('INSERT INTO users(id) VALUES (?)',[user.id]);
        await db.execute("INSERT INTO auth_identities(id,user_id,provider,provider_subject,email,password_hash) VALUES (?,?,'kakao',?,?,NULL)",[randomUUID(),user.id,subject,mail]);
        await db.execute('INSERT INTO user_sync_states(user_id) VALUES (?)',[user.id]);
        return {...await newSession(db,user,mail,false),isNew:true};
      }));
    },
    async refresh(body) {
      const hash=tokenHash(refreshToken(body.refreshToken));
      const result=await withDb(async db=>{
        const [[lookup]]=await db.execute('SELECT t.session_id,s.user_id FROM refresh_tokens t JOIN auth_sessions s ON s.id=t.session_id WHERE t.token_hash=?',[hash]);
        if(!lookup) throw new AuthError('unauthorized',401);
        return transaction(db,async()=>{
          // Common lock order: account -> session -> token.
          const [[user]]=await db.execute('SELECT id,status,auth_version FROM users WHERE id=? FOR UPDATE',[lookup.user_id]);
          const [[session]]=await db.execute('SELECT id,revoked_at,expires_at>UTC_TIMESTAMP(3) AS valid FROM auth_sessions WHERE id=? FOR UPDATE',[lookup.session_id]);
          const [[token]]=await db.execute(`SELECT consumed_at,revoked_at,expires_at>UTC_TIMESTAMP(3) AS valid,consumed_at>DATE_SUB(UTC_TIMESTAMP(3),INTERVAL ${REFRESH_RETRY_SECONDS} SECOND) AS recent FROM refresh_tokens WHERE token_hash=? FOR UPDATE`,[hash]);
          if(!user || user.status!=='active' || !session || session.revoked_at || !Number(session.valid) || !token || !Number(token.valid)) throw new AuthError('unauthorized',401);
          // 새 토큰을 아직 아무도 쓰지 않았다면 앱이 응답을 못 받은 것으로 보고 다시 준다. 못 받은 토큰은 버리고, 나중에 그 토큰이 오면 도난으로 본다.
          let retry=false;
          if(token.consumed_at && !token.revoked_at && Number(token.recent)) {
            const [[later]]=await db.execute('SELECT COUNT(*) AS n FROM refresh_tokens WHERE session_id=? AND token_hash<>? AND consumed_at>=?',[session.id,hash,token.consumed_at]);
            retry=Number(later.n)===0;
          }
          if(retry) await db.execute('UPDATE refresh_tokens SET revoked_at=UTC_TIMESTAMP(3) WHERE session_id=? AND consumed_at IS NULL AND revoked_at IS NULL',[session.id]);
          else if(token.consumed_at || token.revoked_at) {
            // Commit replay revocation; throwing inside would roll it back.
            await db.execute('UPDATE auth_sessions SET revoked_at=UTC_TIMESTAMP(3) WHERE id=?',[session.id]);
            await db.execute('UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE session_id=?',[session.id]);
            return null;
          }
          const next=randomBytes(48).toString('base64url');
          if(!retry) await db.execute('UPDATE refresh_tokens SET consumed_at=UTC_TIMESTAMP(3) WHERE token_hash=?',[hash]);
          await db.execute('INSERT INTO refresh_tokens(token_hash,session_id,expires_at) SELECT ?,id,expires_at FROM auth_sessions WHERE id=?',[tokenHash(next),session.id]);
          // 이메일 계정이면 그 이메일, 카카오 계정이면 카카오에서 받은 이메일(없으면 null)
          const [[identity]]=await db.execute("SELECT email,provider FROM auth_identities WHERE user_id=? ORDER BY provider='email' DESC LIMIT 1",[user.id]);
          return {accessToken:await access(user),refreshToken:next,expiresIn:accessSeconds,user:{id:user.id,email:identity?.email ?? null,hasPassword:identity?.provider==='email'}};
        });
      });
      if(!result) throw new AuthError('unauthorized',401);
      return result;
    },
    async logout(body) {
      const hash=tokenHash(refreshToken(body.refreshToken));
      await withDb(async db=>{
        const [[lookup]]=await db.execute('SELECT t.session_id,s.user_id FROM refresh_tokens t JOIN auth_sessions s ON s.id=t.session_id WHERE t.token_hash=?',[hash]);
        if(!lookup) return;
        await transaction(db,async()=>{
          await db.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[lookup.user_id]);
          await db.execute('SELECT id FROM auth_sessions WHERE id=? FOR UPDATE',[lookup.session_id]);
          await db.execute('UPDATE auth_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE id=?',[lookup.session_id]);
          await db.execute('UPDATE refresh_tokens SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE session_id=?',[lookup.session_id]);
        });
      });
    },
    /** 모든 기기 로그아웃: 이미 나간 접속 토큰도 바로 못 쓰게 하고, 잃어버린 기기로 알림이 가지 않게 함 */
    async logoutAll(header) {
      const payload=await verifyAccess(header);
      await withDb(db=>transaction(db,async()=>{
        const [[user]]=await db.execute('SELECT id,status,auth_version FROM users WHERE id=? FOR UPDATE',[payload.sub]);
        if(!user || user.status!=='active' || user.auth_version!==payload.av) throw new AuthError('unauthorized',401);
        await revokeAllSessions(db,user.id);
        await db.execute('DELETE FROM push_tokens WHERE user_id=?',[user.id]);
      }));
    },
    /** 비밀번호 바꾸기: 지금 비밀번호를 확인하고, 다른 기기는 모두 로그아웃시킨 뒤 이 기기에 새 로그인을 줌 */
    async changePassword(header,body) {
      const payload=await verifyAccess(header), next=password(body.newPassword,true);
      return withDb(async db=>{
        const [[identity]]=await db.execute("SELECT email,password_hash FROM auth_identities WHERE user_id=? AND provider='email'",[payload.sub]);
        if(!identity) throw new AuthError('no_password',409);
        if(!await passwordMatches(body.currentPassword,identity.password_hash)) throw new AuthError('wrong_password',403);
        const hash=await bcrypt.hash(next,12);
        return transaction(db,async()=>{
          const [[user]]=await db.execute('SELECT id,status,auth_version FROM users WHERE id=? FOR UPDATE',[payload.sub]);
          if(!user || user.status!=='active' || user.auth_version!==payload.av) throw new AuthError('unauthorized',401);
          const [changed]=await db.execute("UPDATE auth_identities SET password_hash=? WHERE user_id=? AND provider='email' AND password_hash=?",[hash,user.id,identity.password_hash]);
          if(!changed.affectedRows) throw new AuthError('wrong_password',403);
          await revokeAllSessions(db,user.id);
          // 다른 기기로 알림이 가지 않게 함 (이 기기의 알림 토큰은 남김)
          await db.execute('DELETE FROM push_tokens WHERE user_id=? AND token<>?',[user.id,typeof body.pushToken==='string'?body.pushToken:'']);
          return newSession(db,{id:user.id,auth_version:user.auth_version+1},identity.email);
        });
      });
    },
    async me(header) {
      const payload=await verifyAccess(header);
      return withDb(async db=>{
        const [[user]]=await db.execute("SELECT u.id,u.status,u.auth_version,(SELECT i.email FROM auth_identities i WHERE i.user_id=u.id ORDER BY i.provider='email' DESC LIMIT 1) AS email FROM users u WHERE u.id=?",[payload.sub]);
        if(!user || user.status!=='active' || user.auth_version!==payload.av) throw new AuthError('unauthorized',401);
        return {user:{id:user.id,email:user.email}};
      });
    },
  };
}
