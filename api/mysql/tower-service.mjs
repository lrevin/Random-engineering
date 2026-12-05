// 지식의 탑 (규칙 숫자는 tower-policy.mjs): 한 달에 한 번, 목숨 3개로 30층까지. 진행은 저장되어 아무 때나 이어서 함. 정답은 서버만 앎
import {randomInt} from 'node:crypto';
import {connect,transaction} from '../server/db.mjs';
import {AuthError} from '../server/auth.mjs';
import {walletState} from './wallet-state.mjs';
import {TOPIC_IN} from './boss-service.mjs';
import {bossQuestion,kstDate} from './boss-policy.mjs';
import {FLOOR_QUESTIONS,FLOOR_PASS,TOWER_LIVES,applyTowerAnswer,floorLevels} from './tower-policy.mjs';
const json=v=>typeof v==='string'?JSON.parse(v):v;

export function createTowerService({auth,connectionFactory=connect,now=()=>new Date(),rand=randomInt}={}){
 async function member(header,action){
  const claims=await auth.verifyAccess(header),db=await connectionFactory();
  try{return await transaction(db,async()=>{const [[user]]=await db.execute('SELECT id,status,auth_version FROM users WHERE id=? FOR UPDATE',[claims.sub]);if(!user||user.status!=='active'||user.auth_version!==claims.av)throw new AuthError('unauthorized',401);return action(db,user.id);});}finally{await db.end();}
 }
 const month=()=>kstDate(now()).slice(0,7);
 const load=async(db,id)=>{const [[r]]=await db.execute('SELECT * FROM tower_runs WHERE user_id=? AND month=? FOR UPDATE',[id,month()]);return r??null;};
 /** 다음 달 1일 0시(한국 시간) */
 const endsAt=()=>{const [y,m]=month().split('-').map(Number);return new Date(Date.UTC(y,m,1)-9*3600e3).toISOString();};
 function view(run){
  const r=run??{floor:0,lives:TOWER_LIVES,status:'ready',position:0,correct:0,seq:0,questions:null,reward_gears:0},playing=r.status==='playing';
  const item=playing?json(r.questions)[r.position]:null;
  return {month:month(),endsAt:endsAt(),floor:Number(r.floor),lives:Number(r.lives),status:r.status,seq:Number(r.seq),
   position:Number(r.position),correct:Number(r.correct),total:FLOOR_QUESTIONS,pass:FLOOR_PASS,earned:Number(r.reward_gears),
   question:item?{q:item.q,choices:item.choices,topic:item.topic}:null};
 }
 /** 그 층 문제: 관심 분야에서 난이도에 맞게, 이번 달에 나온 문제는 빼고. 모자라면 난이도 → 관심 분야 순서로 조건을 풂.
  *  주제를 먼저 고르고 그 주제의 문제만 읽음 (문제 전체를 훑으면 한 층에 몇 초씩 걸림) */
 async function questions(db,id,floor,used){
  const [[p]]=await db.execute('SELECT interests FROM profiles WHERE user_id=?',[id]),mine=JSON.stringify(p?json(p.interests):[]);
  const [topics]=await db.execute(`SELECT t.id,t.difficulty,${TOPIC_IN} AS mine FROM topics t WHERE t.is_active=1`,[mine,mine]);
  const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=rand(i+1);[list[i],list[j]]=[list[j],list[i]];}return list;};
  const seen=new Set(used),out=[];
  const add=async(need,fits)=>{
   const pool=need>0?shuffle(topics.filter(fits).map(t=>t.id)):[];
   while(need>0&&pool.length){
    const ids=pool.splice(0,8);
    const [rows]=await db.execute(`SELECT q.id,q.topic_id,d.type,d.body,d.choices,d.answer,d.explanation,t.name_ko AS topic FROM questions q JOIN question_details d ON d.question_id=q.id JOIN topics t ON t.id=q.topic_id
     WHERE q.topic_id IN (${ids.map(()=>'?').join(',')}) AND q.source='bank' AND q.status='published' AND d.type IN ('mc','ox')`,ids);
    // 주제마다 하나씩
    const taken=new Set();
    for(const r of shuffle(rows)){
     if(need<=0)break;
     const q=seen.has(r.id)||taken.has(r.topic_id)?null:bossQuestion({type:r.type,q:r.body,choices:r.choices==null?undefined:json(r.choices),answer:json(r.answer),explain:r.explanation});
     if(!q)continue;
     seen.add(r.id);taken.add(r.topic_id);out.push({...q,id:r.id,topic:r.topic});need--;
    }
   }
  };
  const levels=floorLevels(floor),any=topics.some(t=>Number(t.mine)),own=t=>!any||!!Number(t.mine);
  for(const lv of [...new Set(levels)])await add(levels.filter(x=>x===lv).length,t=>own(t)&&Number(t.difficulty)===lv);
  await add(FLOOR_QUESTIONS-out.length,own);
  await add(FLOOR_QUESTIONS-out.length,()=>true);
  if(out.length<FLOOR_QUESTIONS)throw new AuthError('tower_not_ready',409);
  // 4지선다는 보기 순서를 섞음
  return out.map(q=>{
   if(q.choices.length<4)return q;
   const order=[0,1,2,3];for(let i=3;i>0;i--){const j=rand(i+1);[order[i],order[j]]=[order[j],order[i]];}
   return {...q,choices:order.map(i=>q.choices[i]),answer:order.indexOf(q.answer)};
  });
 }
 return {
  status:header=>member(header,async(db,id)=>view(await load(db,id))),
  /** 다음 층 시작 (이미 풀고 있으면 그대로 이어서) */
  start:header=>member(header,async(db,id)=>{
   const run=await load(db,id);
   if(run?.status==='playing')return view(run);
   if(run&&run.status!=='ready')throw new AuthError('tower_finished',409);
   const used=run?json(run.used):[],qs=await questions(db,id,Number(run?.floor??0)+1,used);
   const next=JSON.stringify([...used,...qs.map(q=>q.id)]),list=JSON.stringify(qs);
   if(run)await db.execute("UPDATE tower_runs SET status='playing',questions=?,used=?,position=0,correct=0 WHERE user_id=? AND month=?",[list,next,id,run.month]);
   else await db.execute("INSERT INTO tower_runs(user_id,month,status,questions,used) VALUES (?,?,'playing',?,?)",[id,month(),list,next]);
   return view(await load(db,id));
  }),
  /** 답 하나. seq는 이번 달에 낸 답 번호: 응답을 못 받아 같은 답을 다시 보내면 같은 결과를 줌 */
  answer:(header,body)=>member(header,async(db,id)=>{
   if(!Number.isInteger(body?.seq)||!Number.isInteger(body?.answer)||body.answer<0||body.answer>3)throw new AuthError('invalid_answer',400);
   const run=await load(db,id);if(!run)throw new AuthError('not_found',404);
   if(body.seq===Number(run.seq)-1){
    if(Number(run.last_answer)!==body.answer)throw new AuthError('answer_conflict',409);
    return json(run.last_response);
   }
   if(run.status!=='playing'||body.seq!==Number(run.seq))throw new AuthError('tower_finished',409);
   const item=json(run.questions)[run.position];
   if(body.answer>=item.choices.length)throw new AuthError('invalid_answer',400);
   const ok=body.answer===item.answer;
   const s=applyTowerAnswer({floor:Number(run.floor),lives:Number(run.lives),status:'playing',position:Number(run.position),correct:Number(run.correct)},ok);
   if(s.reward){
    await walletState(db,id,now());
    await db.execute('UPDATE wallets SET balance=balance+? WHERE user_id=?',[s.reward,id]);
    await db.execute("INSERT INTO wallet_transactions(user_id,amount,reason,request_id) VALUES (?,?,'tower_reward',?)",[id,s.reward,`tower:${run.month}:${s.floor}`]);
   }
   const after={...run,...s,seq:Number(run.seq)+1,reward_gears:Number(run.reward_gears)+s.reward};
   const response={ok,answer:item.answer,explain:item.explain,result:s.result,reward:s.reward,...view(after)};
   await db.execute('UPDATE tower_runs SET floor=?,lives=?,status=?,position=?,correct=?,seq=?,last_answer=?,last_response=?,reward_gears=? WHERE user_id=? AND month=?',
    [s.floor,s.lives,s.status,s.position,s.correct,after.seq,body.answer,JSON.stringify(response),after.reward_gears,id,run.month]);
   return response;
  }),
 };
}
