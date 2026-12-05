// 문제 오류 신고: 로그인하지 않아도 보낼 수 있음. 로그인 없이 보낸 신고는 문제 은행에 있는 문제만 받음(아무 글이나 쌓이지 않게)
import {createHash} from 'node:crypto';
import {connect} from '../server/db.mjs';
import {AuthError} from '../server/auth.mjs';

export const REPORT_REASONS=['answer','explain','text'];
/** 로그인 없이 보낸 같은 문제 신고를 이만큼만 저장 */
export const GUEST_REPORTS_PER_QUESTION=20;

export function createReportService({auth,connectionFactory=connect}){
 return {async report(header,body){
  const topicId=body?.topicId,text=typeof body?.q==='string'?body.q.trim().normalize('NFC'):'';
  if(typeof topicId!=='string'||!/^[a-z0-9-]{1,32}$/.test(topicId)||!text||text.length>400||!REPORT_REASONS.includes(body.reason))throw new AuthError('invalid_request',400);
  const userId=header?(await auth.me(header)).user.id:null,db=await connectionFactory();
  try{
   const [[topic]]=await db.execute('SELECT id FROM topics WHERE id=?',[topicId]);
   if(!topic)throw new AuthError('not_found',404);
   const [[known]]=await db.execute('SELECT q.id FROM questions q JOIN question_details d ON d.question_id=q.id WHERE q.topic_id=? AND d.body=? LIMIT 1',[topicId,text]);
   const digest=createHash('sha256').update(`${topicId}\n${text}`).digest();
   if(!userId){
    if(!known)throw new AuthError('not_found',404);
    const [[same]]=await db.execute('SELECT COUNT(*) AS n FROM question_reports WHERE body_hash=? AND user_id IS NULL',[digest]);
    if(Number(same.n)>=GUEST_REPORTS_PER_QUESTION)return {ok:true};
   }
   // 같은 회원이 같은 문제를 다시 신고하면 이유만 바뀜
   await db.execute('INSERT INTO question_reports(user_id,topic_id,question_id,body_hash,body,reason) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE reason=VALUES(reason)',[userId,topicId,known?.id??null,digest,text,body.reason]);
   return {ok:true};
  }finally{await db.end();}
 }};
}
