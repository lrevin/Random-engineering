// 주간 리그 · 지식의 탑 · 문제 신고 · 알림 골라 받기 · 비밀번호 바꾸기 · 새 문제 유형 (실제 MySQL, V16)
import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID,randomBytes} from 'node:crypto';
import {connect} from '../server/db.mjs';
import {createAuth} from '../server/auth.mjs';
import {createServer} from '../server/server.mjs';
import {validAnswer} from '../shared/question-store.mjs';
import {createActivityService} from './activity-service.mjs';
import {createLeagueService} from './league-service.mjs';
import {createRecordService} from './record-service.mjs';
import {createTowerService} from './tower-service.mjs';
import {databaseStore} from './question-service.mjs';
import {purgeExpiredAccounts} from './account-service.mjs';
import {wrongAnswer} from './test-answers.mjs';

test('V16 기능 실제 MySQL 통합',async t=>{
 const db=await connect(),auth=createAuth({secret:randomBytes(48).toString('base64url')}),users=[];
 const signup=async()=>{const u=await auth.signup({email:randomUUID()+'@example.com',password:'Password!123'});users.push(u);return {id:u.user.id,email:u.user.email,h:'Bearer '+u.accessToken};};
 const server=createServer({store:databaseStore(db),auth,battleSweep:false});server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port;
 const call=async(method,path,h,body)=>{const r=await fetch(url+path,{method,headers:{...(h?{authorization:h}:{}),'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json().catch(()=>null)};};
 t.after(async()=>{
  server.closeAllConnections();await new Promise(r=>server.close(r));
  const ids=users.map(u=>u.user.id);
  for(const id of ids)await db.execute("UPDATE users SET status='deleting',deletion_requested_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 31 DAY) WHERE id=?",[id]);
  await db.query('DELETE FROM question_reports');
  await db.query("DELETE FROM league_groups WHERE week_start>='2031-01-01'");
  await purgeExpiredAccounts({onlyUserIds:ids});
  const [[left]]=await db.query('SELECT (SELECT COUNT(*) FROM league_members WHERE user_id IN (?))+(SELECT COUNT(*) FROM tower_runs WHERE user_id IN (?))+(SELECT COUNT(*) FROM push_preferences WHERE user_id IN (?)) AS n',[ids,ids,ids]);
  await db.end();assert.equal(Number(left.n),0,'탈퇴하면 리그 · 탑 · 알림 설정도 지워짐');
 });
 const me=await signup(),balance=async id=>{const [[w]]=await db.execute('SELECT balance FROM wallets WHERE user_id=?',[id]);return Number(w?.balance??0);};

 await t.test('주간 리그: 동시에 들어와도 한 조 20명까지, 지난주 1~3등은 한 번만 보상',async()=>{
  const list=[me];for(let i=0;i<21;i++)list.push(await signup());
  let clock=new Date('2031-03-05T03:00:00Z');const league=createLeagueService({auth,now:()=>new Date(clock)});
  await Promise.all(list.map(u=>league.status(u.h)));
  const [groups]=await db.execute("SELECT g.member_count,COUNT(m.user_id) AS n FROM league_groups g LEFT JOIN league_members m ON m.group_id=g.id WHERE g.week_start='2031-03-03' GROUP BY g.id");
  assert.equal(groups.reduce((n,g)=>n+Number(g.n),0),22);groups.forEach(g=>{assert(Number(g.n)<=20);assert.equal(Number(g.n),Number(g.member_count));});
  // 같은 조 세 명에게 그 주 XP를 줌 (지난주 일요일 · 다음 주 월요일 XP는 세지 않음)
  const [[mine]]=await db.execute("SELECT group_id FROM league_members WHERE user_id=? AND week_start='2031-03-03'",[me.id]);
  let [mates]=await db.execute('SELECT user_id FROM league_members WHERE group_id=? AND user_id<>?',[mine.group_id,me.id]);
  if(mates.length<2){await db.execute('UPDATE league_members SET group_id=? WHERE user_id IN (?,?)',[mine.group_id,list[1].id,list[2].id]);[mates]=await db.execute('SELECT user_id FROM league_members WHERE group_id=? AND user_id<>?',[mine.group_id,me.id]);}
  const xp=(id,week,n,at)=>db.execute("INSERT INTO study_team_rewards(user_id,week_start,team_id,reward_gears,reward_xp,created_at) VALUES (?,?,'x',0,?,?)",[id,week,n,at]);
  await xp(me.id,'2031-03-03',80,'2031-03-04 00:00:00');await xp(mates[0].user_id,'2031-03-03',120,'2031-03-04 00:00:00');await xp(mates[1].user_id,'2031-03-03',40,'2031-03-04 00:00:00');
  await xp(me.id,'2031-02-24',200,'2031-03-02 14:59:59');
  const now1=await league.status(me.h);assert.equal(now1.entries.find(e=>e.me).rank,2);assert.equal(now1.entries.find(e=>e.me).value,80);assert.equal(now1.last,null);
  await assert.rejects(league.claim(me.h),{code:'no_reward'});
  clock=new Date('2031-03-12T03:00:00Z');
  const next=await league.status(me.h);assert.deepEqual(next.last,{rank:2,gears:30,claimed:false});
  const before=await balance(me.id);
  await Promise.all([league.claim(me.h),league.claim(me.h)]);await league.claim(me.h);
  const [[paid]]=await db.execute("SELECT COUNT(*) AS n,SUM(amount) AS s FROM wallet_transactions WHERE user_id=? AND reason='league_reward'",[me.id]);
  assert.deepEqual([Number(paid.n),Number(paid.s)],[1,30]);assert((await balance(me.id))>=before+30);
  assert.equal((await call('GET','/me/league',me.h)).status,200);assert.equal((await call('GET','/me/league')).status,401);
 });

 await t.test('지식의 탑: 정답은 답한 뒤에만, 30층 통과 보상 200, 같은 달 재도전 없음',async()=>{
  const u=await signup(),clock=new Date('2031-03-05T03:00:00Z'),tower=createTowerService({auth,now:()=>clock});
  let s=await tower.start(u.h);assert.deepEqual(Object.keys(s.question).sort(),['choices','q','topic']);
  const right=async()=>{const [[r]]=await db.execute("SELECT questions,position FROM tower_runs WHERE user_id=? AND month='2031-03'",[u.id]);return (typeof r.questions==='string'?JSON.parse(r.questions):r.questions)[r.position].answer;};
  const first={seq:s.seq,answer:await right()},a=await tower.answer(u.h,first);assert.equal(a.ok,true);
  assert.deepEqual(await tower.answer(u.h,first),a,'같은 답을 다시 보내면 같은 결과');
  await assert.rejects(tower.answer(u.h,{...first,answer:(first.answer+1)%2}),{code:'answer_conflict'});
  s=a;for(let guard=0;s.status!=='cleared'&&guard<400;guard++)s=s.status==='ready'?await tower.start(u.h):await tower.answer(u.h,{seq:s.seq,answer:await right()});
  assert.equal(s.floor,30);assert.equal(s.earned,200);await assert.rejects(tower.start(u.h),{code:'tower_finished'});
  const [[paid]]=await db.execute("SELECT COUNT(*) AS n,SUM(amount) AS s FROM wallet_transactions WHERE user_id=? AND reason='tower_reward'",[u.id]);assert.deepEqual([Number(paid.n),Number(paid.s)],[6,200]);
  // 일부러 다 틀리면 목숨 3개로 끝
  const l=await signup();let x=await tower.start(l.h);
  for(let guard=0;x.status!=='over'&&guard<20;guard++){
   if(x.status==='ready'){x=await tower.start(l.h);continue;}
   const [[r]]=await db.execute('SELECT questions,position FROM tower_runs WHERE user_id=?',[l.id]),q=(typeof r.questions==='string'?JSON.parse(r.questions):r.questions)[r.position];
   x=await tower.answer(l.h,{seq:x.seq,answer:q.answer===0?1:0});
  }
  assert.equal(x.status,'over');assert.equal(x.lives,0);assert.equal((await call('GET','/me/tower',l.h)).status,200);
 });

 await t.test('문제 신고: 회원은 한 번만, 로그인 없이는 문제 은행 문제만',async()=>{
  const [[q]]=await db.execute("SELECT q.topic_id,d.body FROM questions q JOIN question_details d ON d.question_id=q.id WHERE q.source='bank' LIMIT 1");
  const body={topicId:q.topic_id,q:q.body,reason:'answer'};
  assert.equal((await call('POST','/question-reports',me.h,body)).status,200);assert.equal((await call('POST','/question-reports',me.h,{...body,reason:'text'})).status,200);
  const [rows]=await db.execute('SELECT reason,question_id FROM question_reports WHERE user_id=?',[me.id]);assert.equal(rows.length,1);assert.equal(rows[0].reason,'text');assert(rows[0].question_id);
  assert.equal((await call('POST','/question-reports',null,body)).status,200);
  assert.equal((await call('POST','/question-reports',null,{...body,q:'없는 문제'})).status,404);
  assert.equal((await call('POST','/question-reports',me.h,{...body,reason:'etc'})).status,400);
 });

 await t.test('알림 골라 받기 · 찜한 주제 저장',async()=>{
  assert.deepEqual((await call('GET','/me/notifications',me.h)).body,{off:[]});
  assert.deepEqual((await call('PUT','/me/notifications',me.h,{off:['team','battle']})).body,{off:['battle','team']});
  assert.deepEqual((await call('GET','/me/notifications',me.h)).body,{off:['battle','team']});
  assert.equal((await call('PUT','/me/notifications',me.h,{off:['x']})).status,400);
  await db.execute("INSERT INTO user_progress(user_id,name,value,updated_at) VALUES (?,'favs','[]',UTC_TIMESTAMP(3))",[me.id]);
  await assert.rejects(db.execute("INSERT INTO user_progress(user_id,name,value,updated_at) VALUES (?,'nope','[]',UTC_TIMESTAMP(3))",[me.id]),{code:'ER_CHECK_CONSTRAINT_VIOLATED'});
 });

 await t.test('순서 · 짝 맞추기: 학습 한 판에 하나 나오고 서버가 채점',async()=>{
  const [[top]]=await db.execute("SELECT q.topic_id AS id FROM questions q JOIN question_details d ON d.question_id=q.id WHERE d.type='order' LIMIT 1");
  const u=await signup();let clock=new Date();const now=()=>new Date(clock),activity=createActivityService({auth,now}),records=createRecordService({auth,now});
  const a=await activity.issue(u.h,{requestId:randomUUID(),purpose:'study',topicId:top.id,studySec:0}),q=await activity.event(u.h,a.id,{requestId:randomUUID(),event:'quiz'});
  const special=q.items.filter(i=>['order','match'].includes(i.question.type));assert.equal(special.length,1);assert(validAnswer(special[0].question,special[0].question.answer));
  clock=new Date(+clock+60000);
  const wrong=wrongAnswer(special[0].question);
  const r=await records.upload(u.h,{records:[{id:q.id,attemptId:q.id,topicId:q.topicId,memo:'',studySec:0,score:7,total:7,studiedAt:clock.toISOString(),items:q.items.map(i=>({question:i.question,answer:i===special[0]?wrong:i.question.answer}))}]});
  assert.equal(r.results[0].ok,true,JSON.stringify(r));
  const [[rec]]=await db.execute('SELECT score FROM study_records WHERE id=?',[q.id]);assert.equal(Number(rec.score),6,'하나 틀리면 6점');
 });

 await t.test('비밀번호 바꾸기: 다른 기기는 로그아웃',async()=>{
  const u=await signup();
  assert.equal((await call('POST','/auth/password',u.h,{currentPassword:'Wrong!1234',newPassword:'NewPass!123'})).body.error,'wrong_password');
  const ok=await call('POST','/auth/password',u.h,{currentPassword:'Password!123',newPassword:'NewPass!123'});assert.equal(ok.status,200,JSON.stringify(ok.body));
  assert.equal((await call('GET','/me/league',u.h)).status,401);assert.equal((await call('GET','/me/league','Bearer '+ok.body.accessToken)).status,200);
  await assert.rejects(auth.login({email:u.email,password:'Password!123'}));assert((await auth.login({email:u.email,password:'NewPass!123'})).accessToken);
 });
});
