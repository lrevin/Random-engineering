import {AuthError} from '../server/auth.mjs';
import {rateKey,overLimit} from '../server/client-key.mjs';
// 주간 리그 (/me/league) — api/API_RULES.md "주간 리그"
export function leagueRoutes(league){const hits=new Map();return async(req,path,send)=>{
 if(path!=='/me/league'&&path!=='/me/league/claim')return false;
 const reply=(n,b)=>send(n,b,{'Cache-Control':'no-store'});
 if(overLimit(hits,rateKey(req),120,Date.now())){reply(429,{error:'rate_limited'});return true;}
 try{
  const h=req.headers.authorization;
  if(path==='/me/league'&&req.method==='GET')reply(200,await league.status(h));
  else if(path==='/me/league/claim'&&req.method==='POST')reply(200,await league.claim(h));
  else reply(405,{error:'method_not_allowed'});
 }catch(e){if(!(e instanceof AuthError))throw e;reply(e.status,{error:e.code});}
 return true;
};}
