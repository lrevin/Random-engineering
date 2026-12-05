import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const ts=createRequire(new URL('../package.json',import.meta.url))('typescript');
function load(name,deps={}){const source=fs.readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8'),code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,exports={};new Function('exports','require',code)(exports,k=>{assert(Object.hasOwn(deps,k),k);return deps[k];});return exports;}
const stats=()=>load('stats',{'./quest-time':load('quest-time')});
const T=(id,lv=1)=>({id,lv});

test('시험일 계획: 남은 주제를 하루씩 고르게 나누고 시험 직전 3일은 비움',()=>{
 const {certPlan,firstStudyDays}=load('cert-plan',{'./stats':stats()});
 const a=Array.from({length:10},(_,i)=>T('a'+i,i%3+1)),b=Array.from({length:4},(_,i)=>T('b'+i));
 const plan=certPlan([a,[...b,a[0]]],'2026-12-15','2026-12-05',new Map());
 assert.equal(plan.length,10);assert.deepEqual(plan.map(d=>d.topics.length),[2,2,2,2,2,2,2,0,0,0]);
 assert.equal(new Set(plan.flatMap(d=>d.topics.map(t=>t.id))).size,14);assert.equal(plan[9].day,'2026-12-14');
 // 오늘 공부한 주제는 오늘 목록에 남고, 예전에 공부한 주제는 빠짐
 const first=firstStudyDays([{topicId:plan[0].topics[0].id,day:'2026-12-05'},{topicId:plan[3].topics[0].id,day:'2026-12-05'},{topicId:plan[3].topics[0].id,day:'2026-12-01'}]);
 const again=certPlan([a,b],'2026-12-15','2026-12-05',first);
 assert.equal(again[0].topics[0].id,plan[0].topics[0].id);assert.equal(again.flatMap(d=>d.topics).length,13);
 assert.deepEqual(certPlan([a],'2026-12-05','2026-12-05',new Map()),[]);
 assert.equal(certPlan([a],'2026-12-06','2026-12-05',new Map())[0].topics.length,10);
});
test('주제 찾기: 이름 앞부분이 맞는 것부터, 띄어쓰기와 대소문자는 무시',()=>{
 const {searchTopics}=load('topic-search');
 const list=[{id:1,ko:'이진 탐색 트리',en:'Binary Search Tree',categoryName:'자료구조',hint:''},{id:2,ko:'트리',en:'Tree',categoryName:'자료구조',hint:''},{id:3,ko:'힙',en:'Heap',categoryName:'자료구조',hint:'완전 이진 트리'}];
 assert.deepEqual(searchTopics(list,'트 리').map(t=>t.id),[2,1,3]);assert.deepEqual(searchTopics(list,'binary').map(t=>t.id),[1]);assert.deepEqual(searchTopics(list,' '),[]);assert.equal(searchTopics(list,'자료').length,3);
});
