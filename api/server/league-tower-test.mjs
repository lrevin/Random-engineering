import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as L from '../mysql/league-policy.mjs';
import * as P from '../mysql/tower-policy.mjs';
import {createLeagueService} from '../mysql/league-service.mjs';
import {createTowerService} from '../mysql/tower-service.mjs';

const app=f=>readFileSync(new URL('../../app/src/lib/'+f,import.meta.url),'utf8').replace(/\s+/g,' ');
const num=(src,name)=>Number(new RegExp(`${name} = (\\d+)`).exec(src)[1]);
const tx={beginTransaction(){},commit(){},rollback(){},end(){}};
const auth={verifyAccess:async h=>({sub:h,av:1})};
const user=a=>[[{id:a[0],status:'active',auth_version:1}]];

test('앱과 서버의 리그 · 탑 숫자가 같음',()=>{
 const l=app('league.ts'),t=app('tower.ts');
 assert.equal(num(l,'LEAGUE_SIZE'),L.LEAGUE_SIZE);assert.ok(l.includes(`LEAGUE_REWARDS = [${L.LEAGUE_REWARDS.join(', ')}]`));
 assert.equal(num(t,'TOWER_FLOORS'),P.TOWER_FLOORS);assert.equal(num(t,'TOWER_LIVES'),P.TOWER_LIVES);assert.equal(P.TOWER_LIVES,3);
 assert.ok(t.includes(Object.entries(P.TOWER_REWARDS).map(([k,v])=>`${k}: ${v}`).join(', ')));
 const level='1 + Math.floor(((floor - 1) / (TOWER_FLOORS - 1)) * 2.4 + i * 0.15)';assert.ok(t.includes(level));assert.ok(readFileSync(new URL('../mysql/tower-policy.mjs',import.meta.url),'utf8').includes(level));
 assert.equal(num(t,'FLOOR_QUESTIONS'),P.FLOOR_QUESTIONS);assert.equal(num(t,'FLOOR_PASS'),P.FLOOR_PASS);
 assert.equal(Object.values(P.TOWER_REWARDS).reduce((a,b)=>a+b),200);
});

test('리그: 레벨이 가까운 조로, 같은 XP는 같은 등수, 3명부터 1~3등에게만 보상',()=>{
 const g=[{id:1,level:3},{id:2,level:30}];
 assert.equal(L.pickLeague(g,25,9).id,2);assert.equal(L.pickLeague(g,60,9),null);assert.equal(L.pickLeague(g,60,2).id,2);assert.equal(L.pickLeague([],5,0),null);
 const r=L.rankLeague([{id:'a',xp:5},{id:'b',xp:9},{id:'c',xp:9},{id:'d',xp:0}]);
 assert.deepEqual(r.map(x=>x.id+x.rank),['b1','c1','a3','d4']);
 assert.deepEqual(['b','c','a','d','z'].map(x=>L.leagueReward(r,x)),[50,50,20,0,0]);
 assert.equal(L.leagueReward(L.rankLeague([{id:'a',xp:5},{id:'b',xp:0},{id:'c',xp:2}]),'a'),0);
});

test('리그: 들어가면 조가 정해지고 지난주 보상은 한 번만 받음',async()=>{
 const groups=[],members=new Map([['me|2026-11-23',{group_id:99,reward_gears:null,reward_rank:null}]]),xp={me:70,x:90,y:10};let balance=0,paid=0;
 const db={...tx,async execute(q,a){
  if(/FROM users WHERE id/.test(q))return user(a);
  if(/^SELECT group_id/.test(q)){const m=members.get(a[0]+'|'+a[1]);return [m?[{...m}]:[]];}
  if(/^SELECT id,seed_xp/.test(q))return [groups.map(g=>({...g}))];
  if(/^UPDATE league_groups/.test(q)){const g=groups.find(x=>x.id===a[0]);const ok=g.member_count<a[1];if(ok)g.member_count++;return [{affectedRows:ok?1:0}];}
  if(/^INSERT INTO league_groups/.test(q)){groups.push({id:groups.length+1,seed_xp:a[1],member_count:1});return [{insertId:groups.length}];}
  if(/^INSERT INTO league_members/.test(q)){members.set(a[1]+'|'+a[0],{group_id:a[2],reward_gears:null,reward_rank:null});return [{}];}
  if(/FROM league_members lm/.test(q)){assert.equal(a.length,9);const list=a[8]===99?['me','x','y']:[...members].filter(([,m])=>m.group_id===a[8]).map(([k])=>k.split('|')[0]);return [list.map(id=>({id,uid:'U'+id,hidden:id==='x'?1:0,nickname:id,xp:a[8]===99?xp[id]:0}))];}
  if(/^UPDATE league_members/.test(q)){const m=members.get(a[2]+'|'+a[3]);m.reward_rank=a[0];m.reward_gears=a[1];return [{}];}
  if(/^UPDATE wallets/.test(q)){balance+=a[0];return [{}];}
  if(/league_reward/.test(q)){paid++;assert.equal(a[2],'league:2026-11-23');return [{}];}
  if(/FROM wallets/.test(q))return [[{balance}]];
  if(/wallet_operations/.test(q))return [[]];
  if(/FROM member_cosmetics/.test(q))return [[{item_type:'skin',item_id:'classic',is_equipped:1}]];
  return [[{xp:500,n:0}]];
 }};
 const s=createLeagueService({auth,connectionFactory:async()=>db,now:()=>new Date('2026-12-05T00:00:00Z')});
 const r=await s.status('me');
 assert.equal(r.endsAt,'2026-12-06T15:00:00.000Z');assert.deepEqual(r.last,{rank:2,gears:30,claimed:false});assert.deepEqual(r.entries.map(e=>[e.me,e.uid]),[[true,null]]);
 await s.status('me');await s.status('z');assert.equal(groups.length,1);assert.equal(groups[0].member_count,2);
 assert.equal((await s.claim('me')).last.claimed,true);await s.claim('me');assert.equal(paid,1);assert.equal(balance,30);
 await assert.rejects(s.claim('z'),{code:'no_reward'});
});

test('탑: 5문제 중 4개, 두 번 틀리면 목숨 -1, 위로 갈수록 어려움',()=>{
 assert.deepEqual(P.floorLevels(1),[1,1,1,1,1]);assert.deepEqual(P.floorLevels(30),[3,3,3,3,3]);
 let last=0;for(let f=1;f<=30;f++){const n=P.floorLevels(f).reduce((a,b)=>a+b);assert.ok(n>=last);last=n;}
 const run={floor:4,lives:3,status:'playing',position:3,correct:3};
 assert.deepEqual(P.applyTowerAnswer(run,true),{floor:5,lives:3,position:0,correct:0,result:'passed',status:'ready',reward:20});
 assert.equal(P.applyTowerAnswer(run,false).result,null);
 assert.deepEqual(P.applyTowerAnswer({...run,lives:1,correct:2},false),{floor:4,lives:0,position:0,correct:0,result:'failed',status:'over',reward:0});
 assert.equal(P.applyTowerAnswer({...run,floor:29},true).status,'cleared');
});

test('탑: 정답은 답한 뒤에만, 같은 답을 다시 보내면 같은 결과, 진행은 저장되고 목숨을 다 쓰면 끝',async()=>{
 let run=null,paid=0;
 const bank=Array.from({length:400},(_,i)=>({id:'q'+i,topic_id:'t'+i%40,type:'mc',body:'문제'+i,choices:['정답','나','다','라'],answer:0,explanation:'해설',topic:'주제'}));
 const db={...tx,async execute(q,a){
  if(/FROM users WHERE id/.test(q))return user(a);
  if(/FROM tower_runs/.test(q))return [run?[{...run}]:[]];
  if(/^INSERT INTO tower_runs/.test(q)){run={month:a[1],floor:0,lives:3,status:'playing',questions:a[2],used:a[3],position:0,correct:0,seq:0,last_answer:null,last_response:null,reward_gears:0};return [{}];}
  if(/^UPDATE tower_runs SET status='playing'/.test(q)){Object.assign(run,{status:'playing',questions:a[0],used:a[1],position:0,correct:0});return [{}];}
  if(/^UPDATE tower_runs/.test(q)){['floor','lives','status','position','correct','seq','last_answer','last_response','reward_gears'].forEach((k,i)=>{run[k]=a[i];});return [{}];}
  if(/FROM topics t WHERE/.test(q))return [Array.from({length:40},(_,i)=>({id:'t'+i,difficulty:i%3+1,mine:1}))];
  if(/FROM questions q/.test(q))return [bank.filter(x=>a.includes(x.topic_id))];
  if(/tower_reward/.test(q)){paid+=a[1];return [{}];}
  if(/FROM profiles/.test(q))return [[{interests:'["ds"]'}]];
  if(/wallet_operations/.test(q))return [[]];
  if(/FROM member_cosmetics/.test(q))return [[{item_type:'skin',item_id:'classic',is_equipped:1}]];
  return [[{balance:0,n:0}]];
 }};
 const s=createTowerService({auth,connectionFactory:async()=>db,now:()=>new Date('2026-12-05T00:00:00Z')});
 const first=await s.status('me');assert.equal(first.question,null);assert.equal(first.lives,3);assert.equal(first.month,'2026-12');assert.equal(first.endsAt,'2026-12-31T15:00:00.000Z');
 let v=await s.start('me');assert.deepEqual(Object.keys(v.question),['q','choices','topic']);assert.equal((await s.start('me')).question.q,v.question.q);
 const play=async right=>{const i=v.question.choices.indexOf('정답');const r=await s.answer('me',{seq:v.seq,answer:right?i:(i+1)%4});v=r;return r;};
 const one=await play(true),again=await s.answer('me',{seq:one.seq-1,answer:one.answer});assert.deepEqual(again,one);
 await assert.rejects(s.answer('me',{seq:one.seq-1,answer:(one.answer+1)%4}),{code:'answer_conflict'});await assert.rejects(s.answer('me',{seq:99,answer:0}),{code:'tower_finished'});
 for(let f=1;f<=5;f++){if(f>1)v=await s.start('me');while(v.status==='playing')await play(true);assert.equal(v.floor,f);}
 assert.equal(paid,20);assert.equal(v.earned,20);
 for(let i=2;i>=0;i--){v=await s.start('me');await play(false);const r=await play(false);assert.equal(r.result,'failed');assert.equal(v.lives,i);}
 assert.equal(v.status,'over');await assert.rejects(s.start('me'),{code:'tower_finished'});
 const used=JSON.parse(run.used);assert.equal(new Set(used).size,used.length);assert.equal(used.length,8*5);
});
