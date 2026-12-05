import { AuthError } from './auth.mjs';
import { clientIp, overLimit } from './client-key.mjs';

export async function readJsonBody(req,{maxBytes=16384}={}) {
  if(!req.headers['content-type']?.toLowerCase().startsWith('application/json')) throw new AuthError('bad_request');
  let size=0; const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size<=maxBytes) chunks.push(chunk);
  }
  if(size>maxBytes) throw new AuthError('payload_too_large',413);
  let value;
  try { value=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new AuthError('bad_request'); }
  if(!value || typeof value!=='object' || Array.isArray(value)) throw new AuthError('bad_request');
  return value;
}

/** 같은 이메일로 15분 동안 비밀번호를 이만큼 틀리면 그 이메일 로그인을 잠시 막음 (IP를 바꿔 가며 한 계정을 맞히는 것 방지) */
export const LOGIN_FAIL_LIMIT=10, LOGIN_FAIL_WINDOW_MS=15*60000;

/**
 * 이메일별 비밀번호 실패 횟수. 비밀번호를 확인하는 모든 주소(로그인 · 탈퇴 취소)가 하나를 같이 씀.
 * 확인하기 전에 먼저 세서, 한꺼번에 많이 보내도 제한을 넘지 못함
 */
export function createLoginGuard() {
  const fails=new Map();
  return {
    /** 시도를 하나 셈. 이미 너무 많이 틀렸으면 false */
    begin(email,now=Date.now()) {
      let f=fails.get(email);
      if(!f||f.until<=now){ fails.delete(email); if(fails.size>=10000) fails.delete(fails.keys().next().value); f={until:now+LOGIN_FAIL_WINDOW_MS,n:0}; fails.set(email,f); }
      if(f.n>=LOGIN_FAIL_LIMIT) return false;
      f.n++; return true;
    },
    success(email) { fails.delete(email); },
    /** 비밀번호가 틀린 게 아닌 오류(입력 형식 · 서버 오류)는 세지 않음 */
    undo(email) { const f=fails.get(email); if(f&&f.n>0) f.n--; },
  };
}
export const loginKey=body=>typeof body?.email==='string'?body.email.trim().toLowerCase().slice(0,254):null;

export function authRoutes(auth,{limits={signup:5,login:10,refresh:60,logout:60,me:600,password:10},guard=createLoginGuard()}={}) {
  const hits=new Map();
  return async (req,pathname,send)=>{
    const match=/^\/auth\/(signup|login|refresh|logout-all|logout|me|password)$/.exec(pathname);
    if(!match) return false;
    const route=match[1],member=route==='me'||route==='logout-all'||route==='password';
    const reply=(status,data)=>send(status,data,{'Cache-Control':'no-store','Pragma':'no-cache'});
    if(req.method!==(route==='me'?'GET':'POST')) {reply(405,{error:'method_not_allowed'});return true;}
    const now=Date.now();
    // Nginx connections share one socket address. Verified sessions must not share a quota.
    let subject;
    if(member){try{subject=(await auth.verifyAccess(req.headers.authorization)).sub;}catch{/* Invalid tokens retain the address quota. */}}
    const key=subject?`member:${subject}:${route}`:`${clientIp(req)}:${route}`;
    if(overLimit(hits,key,limits[route] ?? 60,now)) {reply(429,{error:'rate_limited'});return true;}
    let failKey=null;
    try {
      const body=member&&route!=='password'?null:await readJsonBody(req);
      // 비밀번호를 확인하는 요청은 틀린 횟수를 셈 (로그인은 이메일별, 비밀번호 바꾸기는 회원별)
      const email=route==='login'?loginKey(body):route==='password'&&subject?`member:${subject}`:null;
      if(email!==null){
        if(!guard.begin(email,now)) {reply(429,{error:'too_many_attempts'});return true;}
        failKey=email;
      }
      const result=route==='me'?await auth.me(req.headers.authorization):route==='logout-all'?await auth.logoutAll(req.headers.authorization):route==='password'?await auth.changePassword(req.headers.authorization,body):await auth[route](body);
      if(failKey!==null) guard.success(failKey);
      reply(route==='signup'?201:route.startsWith('logout')?204:200,result);
    } catch(error) {
      if(failKey!==null&&!['invalid_credentials','wrong_password'].includes(error.code)) guard.undo(failKey);
      if(!(error instanceof AuthError)) throw error;
      reply(error.status,{error:error.code});
    }
    return true;
  };
}
