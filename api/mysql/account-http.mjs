import { AuthError } from '../server/auth.mjs';
import { rateKey, clientIp, overLimit } from '../server/client-key.mjs';
import { readJsonBody, createLoginGuard, loginKey } from '../server/auth-http.mjs';
export function accountRoutes(service,{guard=createLoginGuard()}={}) {
  const hits=new Map();
  return async(req,pathname,send)=>{
    if(!['/me/profile','/me','/auth/cancel-deletion'].includes(pathname)) return false;
    const reply=(status,value)=>send(status,value,{'Cache-Control':'no-store','Pragma':'no-cache'});
    const method=req.method;
    if(!(pathname==='/me/profile'&&['GET','PUT'].includes(method) || pathname==='/me'&&method==='DELETE' || pathname==='/auth/cancel-deletion'&&method==='POST')) {
      reply(405,{error:'method_not_allowed'});return true;
    }
    // 탈퇴 취소는 로그인 전에 비밀번호로 부르는 주소라 토큰(꾸밀 수 있음)이 아니라 실제 주소로 셈
    const cancel=pathname==='/auth/cancel-deletion';
    const key=`${cancel?'ip:'+clientIp(req):rateKey(req)}:${pathname}:${method}`;
    if(overLimit(hits,key,pathname==='/me/profile'?120:10)){reply(429,{error:'rate_limited'});return true;}
    let email=null;
    try {
      if(pathname==='/me/profile') reply(200,method==='GET'?await service.getProfile(req.headers.authorization):await service.saveProfile(req.headers.authorization,await readJsonBody(req)));
      else if(pathname==='/me') reply(202,await service.requestDeletion(req.headers.authorization));
      else {
        const body=await readJsonBody(req),key=loginKey(body);
        if(key!==null&&!guard.begin(key)){reply(429,{error:'too_many_attempts'});return true;}
        email=key;
        const result=await service.cancelDeletion(body);
        if(email!==null)guard.success(email);
        reply(200,result);
      }
    } catch(error) {
      if(email!==null&&error.code!=='invalid_credentials')guard.undo(email);
      if(!(error instanceof AuthError))throw error;
      reply(error.status,{error:error.code});
    }
    return true;
  };
}