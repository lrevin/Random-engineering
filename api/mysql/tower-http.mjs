import {AuthError} from '../server/auth.mjs';
import {readJsonBody} from '../server/auth-http.mjs';
import {rateKey,overLimit} from '../server/client-key.mjs';
// 지식의 탑 (/me/tower) — api/API_RULES.md "지식의 탑"
export function towerRoutes(tower){const hits=new Map();return async(req,path,send)=>{
 if(path!=='/me/tower'&&path!=='/me/tower/start'&&path!=='/me/tower/answers')return false;
 const reply=(n,b)=>send(n,b,{'Cache-Control':'no-store'});
 if(overLimit(hits,rateKey(req),300,Date.now())){reply(429,{error:'rate_limited'});return true;}
 try{
  const h=req.headers.authorization,m=req.method;
  if(path==='/me/tower'&&m==='GET')reply(200,await tower.status(h));
  else if(path==='/me/tower/start'&&m==='POST')reply(200,await tower.start(h));
  else if(path==='/me/tower/answers'&&m==='POST')reply(200,await tower.answer(h,await readJsonBody(req)));
  else reply(405,{error:'method_not_allowed'});
 }catch(e){if(!(e instanceof AuthError))throw e;reply(e.status,{error:e.code});}
 return true;
};}
