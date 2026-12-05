// 변형 문제권 · 힌트권 · 배틀 보험 구매와 사용 (실제 MySQL). 배틀 보험 사용은 battle-test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {connect} from '../server/db.mjs';
import {createAuth} from '../server/auth.mjs';
import {createActivityService} from './activity-service.mjs';
import {createMemberService} from './member-service.mjs';
import {createRecordService} from './record-service.mjs';
import {purgeExpiredAccounts} from './account-service.mjs';
import {ITEMS} from './purchase-policy.mjs';
import {wrongAnswer} from './test-answers.mjs';
test('아이템 구매 · 상한 · 힌트 · 변형 문제권',async t=>{
 const db=await connect(),auth=createAuth({secret:randomBytes(48).toString('base64url')});
 const a=await auth.signup({email:randomUUID()+'@example.com',password:'Password!123'}),h='Bearer '+a.accessToken;
 let clock=new Date('2026-11-15T00:00:00Z');const now=()=>new Date(clock);
 const members=createMemberService({auth,now}),activity=createActivityService({auth,now}),records=createRecordService({auth,now});
 const op=(action,payload={},requestId=randomUUID())=>members.operate(h,{requestId,action,payload}),wallet=()=>members.wallet(h);
 const review=(requestId=randomUUID())=>activity.issue(h,{requestId,purpose:'review'});
 t.after(async()=>{await db.execute("UPDATE users SET status='deleting',deletion_requested_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 31 DAY) WHERE id=?",[a.user.id]);await purgeExpiredAccounts({onlyUserIds:[a.user.id]});await db.end();});
 await wallet();await db.execute('UPDATE wallets SET balance=10000 WHERE user_id=?',[a.user.id]);
 await t.test('처음은 0개, 가격만큼 차감, 최대 보유 수까지만',async()=>{
  for(const [product,{price,max,field}] of Object.entries(ITEMS)){
   assert.equal((await wallet()).state[field],0);const before=(await wallet()).balance;
   const id=randomUUID();await op('spend',{product},id);await op('spend',{product},id);
   for(let i=1;i<max;i++)await op('spend',{product});
   await assert.rejects(op('spend',{product}),{code:'inventory_full'});
   const w=await wallet();assert.equal(w.state[field],max);assert.equal(w.balance,before-price*max);
  }
 });
 await t.test('힌트는 요청마다 1개, 재전송은 한 번만, 없으면 거절',async()=>{
  const id=randomUUID();await op('use_hint',{},id);await op('use_hint',{},id);assert.equal((await wallet()).state.hints,ITEMS.hint.max-1);
  for(let i=1;i<ITEMS.hint.max;i++)await op('use_hint');await assert.rejects(op('use_hint'),{code:'no_hint'});
 });
 await t.test('변형 문제권은 풀 오답이 있을 때만 1개, 다른 문제로 나오고 맞히면 해결',async()=>{
  await assert.rejects(review(),{code:'review_not_due'});assert.equal((await wallet()).state.reviewTickets,5);
  const s=await activity.issue(h,{requestId:randomUUID(),purpose:'study',topicId:'ds-01',studySec:0});
  const q=await activity.event(h,s.id,{requestId:randomUUID(),event:'quiz'});clock=new Date(+clock+60000);
  const wrong=x=>wrongAnswer(x);
  const r=await records.upload(h,{records:[{id:q.id,attemptId:q.id,topicId:q.topicId,memo:'',studySec:0,score:0,total:7,studiedAt:clock.toISOString(),items:q.items.map(i=>({question:i.question,answer:wrong(i.question)}))}]});assert.equal(r.results[0].ok,true,JSON.stringify(r));
  const id=randomUUID(),x=await review(id);assert.equal(x.items.length,7);await review(id);assert.equal((await wallet()).state.reviewTickets,4);
  const old=q.items.map(i=>i.question.q),next=x.items.map(i=>i.question.q);
  assert.equal(new Set(next).size,7);x.items.forEach((i,n)=>{assert.notEqual(i.question.q,old[n]);assert.equal(i.topicId,'ds-01');});
  for(const i of x.items)await activity.answer(h,x.id,{position:i.position,answer:i.question.answer});
  await assert.rejects(review(),{code:'review_not_due'});assert.equal((await wallet()).state.reviewTickets,4);
 });
});
