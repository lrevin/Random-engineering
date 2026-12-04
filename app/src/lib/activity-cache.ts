import AsyncStorage from '@react-native-async-storage/async-storage';
import {LOCAL_KEYS} from './local-data';
import {mysqlAuth} from './auth';
import type {ServerActivity} from './reward-types';
export interface CachedActivity {owner:string;request:{requestId:string;purpose:ServerActivity['purpose'];topicId?:string;certId?:string;reviewSource?:'exam'};activity?:ServerActivity;answers:(number|boolean)[];
 /** 복습: 주제별로 나눠 풀어 순서가 섞인 답 (안 푼 문제는 null) */
 picked?:(number|boolean|null)[]}
const key=()=>LOCAL_KEYS.activities.key.replace(/^pg\./,'pg.mysql.')+'.'+mysqlAuth.getUserId();
export async function readCachedActivity(purpose:ServerActivity['purpose'],examOnly=false):Promise<CachedActivity|null>{
 const raw=await AsyncStorage.getItem(key()+'.'+purpose+(examOnly?'.exam':''));if(!raw)return null;
 const x=JSON.parse(raw) as CachedActivity;return x.owner===mysqlAuth.getUserId()?x:null;
}
export async function saveCachedActivity(x:CachedActivity){
 if(x.owner!==mysqlAuth.getUserId())throw new Error('session_changed');
 await AsyncStorage.setItem(key()+'.'+x.request.purpose+(x.request.reviewSource==='exam'?'.exam':''),JSON.stringify(x));
}
export async function clearCachedActivity(purpose:ServerActivity['purpose'],examOnly=false){await AsyncStorage.removeItem(key()+'.'+purpose+(examOnly?'.exam':''));}

/** 지금까지 고른 답 (문제 순서대로, 안 푼 문제는 null). 예전 앱이 남긴 진행은 앞에서부터 푼 답(answers) */
export const pickedOf=(x:CachedActivity,a:ServerActivity)=>a.items.map((_,i)=>x.picked?.[i]??x.answers[i]??null);
/** 다 풀었지만 아직 서버로 보내기 전인 주제 */
export function finishedTopics(x:CachedActivity|null):string[]{
 const a=x?.activity;if(!x||!a)return [];
 const picked=pickedOf(x,a);
 return [...new Set(a.items.map(i=>i.topicId))].filter(id=>a.items.every((it,i)=>it.topicId!==id||picked[i]!==null));
}

export interface PendingStudyEvent {attemptId:string;event:'pause'|'resume'|'quiz'|'extend';id:string}
export async function readStudyEvent():Promise<PendingStudyEvent|null>{const raw=await AsyncStorage.getItem(key()+'.study-event');return raw?JSON.parse(raw) as PendingStudyEvent:null;}
export async function saveStudyEvent(event:PendingStudyEvent){await AsyncStorage.setItem(key()+'.study-event',JSON.stringify(event));}
export async function clearStudyEvent(){await AsyncStorage.removeItem(key()+'.study-event');}
