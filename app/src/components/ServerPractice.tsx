import * as Crypto from 'expo-crypto';
import {router} from 'expo-router';
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {topicById} from '@/data';
import {mysqlAuth,authErrorMessage} from '@/lib/auth';
import {useApp} from '@/lib/app-state';
import {useItems} from '@/lib/items';
import {useRewardStatus} from '@/lib/useRewardStatus';
import {clearCachedActivity,readCachedActivity,saveCachedActivity,type CachedActivity} from '@/lib/activity-cache';
import type {ServerActivity} from '@/lib/reward-types';
import {QuestionView,answerText} from '@/app/quiz';
import {Badge,Btn,Card,Row,Screen,T} from './ui';
import {showDialog} from './Dialog';
import {Icon} from './Icon';
import {Explain} from './Explain';

/** 회원 오답 풀이 (복습은 ServerRecall). 답안은 기기에 먼저 보관하고 서버 성공 후 완료로 표시한다. */
const purpose='review' as const;
export function ServerPractice({examOnly=false}:{examOnly?:boolean}){
 const {refreshWallet,premium}=useApp(),{refresh}=useRewardStatus(),tickets=useItems()?.review_ticket??0;
 const [session,setSession]=useState<CachedActivity|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [completed,setCompleted]=useState<ServerActivity|null>(null);
 const lock=useRef(false),owner=mysqlAuth.getUserId();
 useEffect(()=>{let alive=true;readCachedActivity(purpose,examOnly).then(x=>{if(alive&&mysqlAuth.getUserId()===owner){setSession(x);setReady(true);}}).catch(()=>{if(alive){setNotice('저장된 진행을 읽지 못했어요. 다시 열어 주세요.');}});return()=>{alive=false;};},[owner,examOnly]);
 const run=async(task:()=>Promise<void>)=>{if(lock.current)return;lock.current=true;setBusy(true);setNotice('');try{await task();}catch(e){const pending=await readCachedActivity(purpose,examOnly).catch(()=>null);if(pending)setSession(pending);setNotice(authErrorMessage(e));}finally{lock.current=false;setBusy(false);}};
 const resolve=async(x:CachedActivity)=>{
  const activity=x.activity?await mysqlAuth.getActivity(x.activity.id):await mysqlAuth.issueActivity(x.request);
  if(activity.status==='abandoned'){await clearCachedActivity(purpose,examOnly);setSession(null);return;}
  const next={...x,activity};await saveCachedActivity(next);setSession(next);
  if(activity.status==='completed'){setCompleted(activity);await refreshWallet();await refresh();await clearCachedActivity(purpose,examOnly);}
 };
 const start=()=>run(async()=>{
  const x=session??{owner:owner!,request:{purpose,requestId:Crypto.randomUUID(),...(examOnly?{reviewSource:"exam" as const}:{})},answers:[]};
  await saveCachedActivity(x);setSession(x);setCompleted(null);await resolve(x);
  // 변형 문제권을 썼으면 남은 개수를 다시 읽음
  if(!premium)void refreshWallet().catch(()=>{});
 });
 const submit=async(x:CachedActivity)=>{
  const activity=await mysqlAuth.completeActivity(x.activity!.id,x.answers);
  setCompleted(activity);
  await refreshWallet();await refresh();await clearCachedActivity(purpose,examOnly);
 };
 const next=(answer:number|boolean)=>run(async()=>{
  if(!session?.activity)return;
  const a=session.activity,index=session.answers.length;
  const x={...session,answers:[...session.answers,answer]};
  // 오답 해결은 서버의 문항별 승인이 난 뒤 다음 문제로 넘어간다.
  await saveCachedActivity(x);
  await mysqlAuth.activityAnswer(a.id,index+1,answer);
  setSession(x);
  if(x.answers.length===a.items.length)await submit(x);
 });
 const retry=()=>run(async()=>{
  if(!session)return;
  if(!session.activity){await resolve(session);return;}
  for(let i=0;i<session.answers.length;i++)await mysqlAuth.activityAnswer(session.activity.id,i+1,session.answers[i]);
  if(session.answers.length===session.activity.items.length)await submit(session);else await resolve(session);
 });
 const quit=()=>showDialog({title:'풀이를 그만둘까요?',message:'서버에서 해결이 확인된 오답은 유지돼요.',buttons:[{text:'계속 풀기',style:'cancel'},{text:'그만두기',style:'destructive',onPress:()=>{void run(async()=>{if(session){const a=session.activity??await mysqlAuth.issueActivity(session.request);await mysqlAuth.abandonActivity(a.id);}await clearCachedActivity(purpose,examOnly);setSession(null);setCompleted(null);await refresh();});}}]});
 if(session&&session.owner!==owner)return <Screen><T>현재 계정의 진행을 확인하고 있어요.</T></Screen>;
 const activity=session?.activity,index=session?.answers.length??0;
 // 요청 실패 때도 답안과 같은 UUID를 남겨서 재시도한다.
 if(activity&&!completed&&index<activity.items.length&&!notice){
  const item=activity.items[index],topic=topicById(item.topicId);
  return <QuestionView key={activity.id+':'+index} q={item.question} index={index} count={activity.items.length} topicId={item.topicId} topicName={topic?.ko??item.topicId} badges={<Row><Badge label="오답 다시" /></Row>} saving={busy} onQuit={quit} onNext={answer=>{void next(answer);}} />;
 }
 return <Screen scroll>
  <T size={26} weight="bold">오답 다시 풀기</T>
  {!!notice&&<Card><T color="accent">{notice}</T></Card>}
  {completed?<>
   <Icon name="check" size={52}/><T size={24} weight="bold">서버에 완료를 저장했어요</T>
   <T>{completed.result?.total}문제 중 {completed.result?.score}문제를 맞혔어요.</T>
   {completed.items.filter((it,i)=>completed.answers[i]!==it.question.answer).map(it=><Card key={it.position}><T>{it.question.q}</T><T color="success">정답: {answerText(it.question)}</T><Explain topicId={it.topicId} q={it.question.q} text={it.question.explain}/></Card>)}
   <Btn title="목록으로" onPress={()=>{setSession(null);setCompleted(null);}}/>
  </>:session?<>
   <T>이 기기에 저장한 풀이가 있어요. 같은 요청으로 확인하므로 중복 보상·차감되지 않아요.</T>
   <Btn title={busy?'확인 중…':'풀이 이어서 / 전송 다시 시도'} disabled={busy} onPress={()=>{void retry();}}/>
   <Btn title="풀이 포기" disabled={busy} onPress={quit}/>
  </>:<>
   <T color="ink2">틀린 문제를 새 문제로 바꿔 최대 10개씩 풀어요. 맞히면 그 오답은 해결돼요.</T>
   {!premium&&<T weight="semibold">변형 문제권 {tickets}개</T>}
   {premium||tickets>0?<Btn title={busy?'문제 준비 중…':premium?'풀이 시작':'변형 문제권 1개로 풀이 시작'} disabled={!ready||busy} onPress={()=>{void start();}}/>
    :<Btn title="변형 문제권 사기" onPress={()=>router.push('/items')}/>}
   <Btn title="서버 상태 다시 확인" disabled={busy} onPress={()=>{void refresh();}}/>
  </>}
  <View><Btn title="닫기" onPress={()=>router.back()}/></View>
 </Screen>;
}
