import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const ts=createRequire(new URL('../package.json',import.meta.url))('typescript');
function load(name,deps={}){const code=ts.transpileModule(fs.readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,exports={};new Function('exports','require',code)(exports,k=>{assert(Object.hasOwn(deps,k),k);return deps[k];});return exports;}
const clock=load('quest-time'),stats=load('stats',{'./quest-time':clock}),economy=load('economy',{'./stats':stats});
// 한국 시간 2026-11-15 낮
const now=new Date('2026-11-15T03:00:00Z');
const rec=day=>({id:day,topicId:'ds-01',domain:'cs',memo:'',score:7,total:7,rp:10,studySec:900,studiedAt:day+'T03:00:00Z',synced:false});

test('오늘 보호권 쓰기: 보호권이 있고 어제까지 이어져 있을 때만',()=>{
 const upToYesterday=[rec('2026-11-13'),rec('2026-11-14')];
 assert.equal(economy.freezeTodayBlock(upToYesterday,[],1,now),null);
 assert.equal(economy.freezeTodayBlock(upToYesterday,[],0,now),'no_freeze');
 assert.equal(economy.freezeTodayBlock([...upToYesterday,rec('2026-11-15')],[],1,now),'already_studied');
 assert.equal(economy.freezeTodayBlock(upToYesterday,['2026-11-15'],1,now),'already_kept');
 // 어제가 비어 있으면 빠진 날부터 지켜야 함
 assert.equal(economy.freezeTodayBlock([rec('2026-11-12'),rec('2026-11-13')],[],2,now),'streak_gap');
 // 기록이 전혀 없으면 오늘부터 시작할 수 있음
 assert.equal(economy.freezeTodayBlock([],[],1,now),null);
});

test('오늘을 지키면 연속 일수에 들어가고, 연속 구간은 최근 것부터',()=>{
 const records=[rec('2026-11-01'),rec('2026-11-02'),rec('2026-11-13'),rec('2026-11-14')];
 assert.equal(stats.calcStreak(records,now,['2026-11-15']).streak,3);
 const runs=stats.streakRuns(records,['2026-11-15']);
 assert.deepEqual(runs.map(r=>[r.start,r.end,r.days,r.kept]),[['2026-11-13','2026-11-15',3,1],['2026-11-01','2026-11-02',2,0]]);
 assert.equal(stats.addDays('2026-12-31',1),'2027-01-01');
});

test('듀오링고 방식: 이틀 빠지면 3일째에 지킬 수 있고, 사흘 빠지면(4일째) 못 지킴',()=>{
 // 11-12 공부 → 11-13, 11-14 빠짐 → 11-15(3일째) 접속
 const plan=economy.planStreakRescue([rec('2026-11-11'),rec('2026-11-12')],[],2,now);
 assert.deepEqual([plan.streak,plan.auto,plan.restore,plan.tooLate],[2,['2026-11-13','2026-11-14'],[],false]);
 // 보호권이 1개뿐이면 1일은 보호권, 1일은 톱니바퀴 복구 대상
 const short=economy.planStreakRescue([rec('2026-11-12')],[],1,now);
 assert.deepEqual([short.auto,short.restore],[['2026-11-13'],['2026-11-14']]);
 // 3일째에 먼저 공부했어도 빠진 날을 알려 주고, 지키면 연속 기록이 이어짐
 const studiedFirst=[rec('2026-11-12'),rec('2026-11-15')];
 assert.deepEqual(economy.planStreakRescue(studiedFirst,[],2,now).auto,['2026-11-13','2026-11-14']);
 assert.equal(stats.calcStreak(studiedFirst,now,[]).streak,1);
 assert.equal(stats.calcStreak(studiedFirst,now,['2026-11-13','2026-11-14']).streak,4);
 // 11-11 공부 → 11-12~14 사흘 빠짐 → 11-15(4일째): 지킬 수 없고 기록은 0부터
 const late=economy.planStreakRescue([rec('2026-11-11')],[],2,now);
 assert.equal(late.tooLate,true);assert.deepEqual([late.auto,late.restore],[[],[]]);
 assert.equal(stats.calcStreak([rec('2026-11-11')],now,[]).streak,0);
 // 어제 공부했으면 물어볼 것 없음
 assert.equal(economy.planStreakRescue([rec('2026-11-14')],[],2,now),null);
});

test('경험치는 하루 5판까지: 어제 기록·0 XP·배틀은 세지 않음',()=>{
 const day=n=>Array.from({length:n},()=>rec('2026-11-15'));
 const others=[rec('2026-11-14'),{...rec('2026-11-15'),rp:0},{...rec('2026-11-15'),studyType:'battle'}];
 assert.equal(stats.dailyXpDone([...day(4),...others],now),false);
 assert.equal(stats.dailyXpDone(day(5),now),true);
});
