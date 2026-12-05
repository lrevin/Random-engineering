import {AuthError} from '../server/auth.mjs';
import {readJsonBody} from '../server/auth-http.mjs';
import {clientIp,overLimit} from '../server/client-key.mjs';
/** POST /question-reports {topicId, q, reason}. 로그인은 선택, 주소별로 1분에 10건까지 */
export function reportRoutes(service){const hits=new Map();return async(req,path,send)=>{
 if(path!=='/question-reports')return false;
 const reply=(n,b)=>send(n,b,{'Cache-Control':'no-store'});
 if(req.method!=='POST'){reply(405,{error:'method_not_allowed'});return true;}
 if(overLimit(hits,clientIp(req),10,Date.now())){reply(429,{error:'rate_limited'});return true;}
 try{reply(200,await service.report(req.headers.authorization,await readJsonBody(req)));}
 catch(e){if(!(e instanceof AuthError))throw e;reply(e.status,{error:e.code});}
 return true;
};}
