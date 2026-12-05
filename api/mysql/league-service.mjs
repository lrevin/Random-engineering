// 주간 리그: 레벨이 비슷한 최대 20명이 한 주(월~일, 한국 시간) 동안 얻은 XP로 등수를 겨룸. 티어 · 승급은 없음 (규칙 숫자는 league-policy.mjs)
import {connect,transaction} from '../server/db.mjs';
import {AuthError} from '../server/auth.mjs';
import {walletState} from './wallet-state.mjs';
import {REPORTS_SQL,REPORT_MASK,levelOf,weekStartUtc} from './leaderboard-service.mjs';
import {weekStartKst} from './team-policy.mjs';
import {LEAGUE_SIZE,LEAGUE_REWARDS,leagueReward,pickLeague,rankLeague} from './league-policy.mjs';

const WEEK=7*864e5;
/** 한 주 동안 얻은 XP (주간 랭킹과 같은 항목). 물음표: 시작, 끝 네 번 */
const XP_SQL=`(SELECT COALESCE(SUM(x.amount),0) FROM xp_ledger x WHERE x.user_id=lm.user_id AND x.created_at>=? AND x.created_at<?)
 +(SELECT COALESCE(SUM(r.awarded_xp),0) FROM speed_runs r WHERE r.user_id=lm.user_id AND r.status='completed' AND r.completed_at>=? AND r.completed_at<?)
 +(SELECT COALESCE(SUM(b.reward_xp),0) FROM boss_runs b WHERE b.user_id=lm.user_id AND b.status='cleared' AND b.finished_at>=? AND b.finished_at<?)
 +(SELECT COALESCE(SUM(t.reward_xp),0) FROM study_team_rewards t WHERE t.user_id=lm.user_id AND t.created_at>=? AND t.created_at<?)`;

export function createLeagueService({auth,connectionFactory=connect,now=()=>new Date()}){
 async function member(header,action){
  const claims=await auth.verifyAccess(header),db=await connectionFactory();
  try{return await transaction(db,async()=>{const [[user]]=await db.execute('SELECT id,status,auth_version FROM users WHERE id=? FOR UPDATE',[claims.sub]);if(!user||user.status!=='active'||user.auth_version!==claims.av)throw new AuthError('unauthorized',401);return action(db,user.id);});}finally{await db.end();}
 }
 const week=back=>{const at=new Date(now().getTime()-back*WEEK);return {start:weekStartKst(at),since:weekStartUtc(at.getTime()),until:weekStartUtc(at.getTime()+WEEK)};};
 async function totalXp(db,id){
  const [[r]]=await db.execute(`SELECT (SELECT COALESCE(SUM(amount),0) FROM xp_ledger WHERE user_id=?)+(SELECT COALESCE(SUM(awarded_xp),0) FROM speed_runs WHERE user_id=?)
   +(SELECT COALESCE(SUM(reward_xp),0) FROM boss_runs WHERE user_id=? AND status='cleared')+(SELECT COALESCE(SUM(reward_xp),0) FROM study_team_rewards WHERE user_id=?) AS xp`,[id,id,id,id]);
  return Math.max(0,Number(r.xp));
 }
 async function groupOf(db,id,start){const [[m]]=await db.execute('SELECT group_id,reward_gears,reward_rank FROM league_members WHERE user_id=? AND week_start=?',[id,start]);return m??null;}
 /** 이번 주 조에 들어가기 (이미 있으면 그 조) */
 async function join(db,id,start){
  const old=await groupOf(db,id,start);if(old)return old.group_id;
  const xp=await totalXp(db,id),[open]=await db.execute('SELECT id,seed_xp,member_count FROM league_groups WHERE week_start=?',[start]);
  let rooms=open.filter(g=>Number(g.member_count)<LEAGUE_SIZE).map(g=>({id:g.id,level:levelOf(Number(g.seed_xp))})),groupId=null;
  while(groupId===null){
   const pick=pickLeague(rooms,levelOf(xp),open.length);if(!pick)break;
   // 그 사이 다 찼으면 다음 조
   const [r]=await db.execute('UPDATE league_groups SET member_count=member_count+1 WHERE id=? AND member_count<?',[pick.id,LEAGUE_SIZE]);
   if(r.affectedRows)groupId=pick.id;else rooms=rooms.filter(g=>g!==pick);
  }
  if(groupId===null){const [r]=await db.execute('INSERT INTO league_groups(week_start,seed_xp,member_count) VALUES (?,?,1)',[start,xp]);groupId=r.insertId;}
  await db.execute('INSERT INTO league_members(week_start,user_id,group_id) VALUES (?,?,?)',[start,id,groupId]);
  return groupId;
 }
 async function standings(db,groupId,{since,until},me){
  const [rows]=await db.execute(`SELECT lm.user_id AS id,s.friend_code AS uid,COALESCE(p.leaderboard_hidden,0) AS hidden,
    CASE WHEN COALESCE(rc.n,0)>=${REPORT_MASK} THEN '학습자' ELSE COALESCE(p.nickname,'학습자') END AS nickname,${XP_SQL} AS xp
   FROM league_members lm JOIN users u ON u.id=lm.user_id AND u.status='active' LEFT JOIN profiles p ON p.user_id=lm.user_id
   LEFT JOIN social_members s ON s.user_id=lm.user_id LEFT JOIN ${REPORTS_SQL} rc ON rc.target_id=lm.user_id WHERE lm.group_id=? ORDER BY lm.joined_at,lm.user_id`,
   [since,until,since,until,since,until,since,until,groupId]);
  return rankLeague(rows.map(r=>{const hide=Number(r.hidden)&&r.id!==me;return {id:r.id,uid:hide||r.id===me?null:r.uid??null,nickname:hide?'학습자':r.nickname,xp:Math.max(0,Number(r.xp))};}));
 }
 /** 지난주 결과: 참가하지 않았으면 null */
 async function lastWeek(db,id){
  const w=week(1),m=await groupOf(db,id,w.start);if(!m)return null;
  if(m.reward_gears!==null)return {rank:Number(m.reward_rank),gears:Number(m.reward_gears),claimed:true,start:w.start};
  const ranked=await standings(db,m.group_id,w,id),mine=ranked.find(r=>r.id===id);
  return {rank:mine?.rank??ranked.length,gears:leagueReward(ranked,id),claimed:false,start:w.start};
 }
 async function status(db,id){
  const w=week(0),ranked=await standings(db,await join(db,id,w.start),w,id),last=await lastWeek(db,id);
  return {endsAt:w.until.replace(' ','T')+'Z',rewards:LEAGUE_REWARDS,
   entries:ranked.map(r=>({rank:r.rank,nickname:r.nickname,value:r.xp,me:r.id===id,uid:r.uid})),
   last:last&&{rank:last.rank,gears:last.gears,claimed:last.claimed}};
 }
 return {
  status:header=>member(header,status),
  /** 지난주 등수 보상 받기 (한 번만) */
  claim:header=>member(header,async(db,id)=>{
   const last=await lastWeek(db,id);
   if(!last||!last.gears)throw new AuthError('no_reward',409);
   if(!last.claimed){
    await walletState(db,id,now());
    await db.execute('UPDATE league_members SET reward_rank=?,reward_gears=? WHERE user_id=? AND week_start=?',[last.rank,last.gears,id,last.start]);
    await db.execute('UPDATE wallets SET balance=balance+? WHERE user_id=?',[last.gears,id]);
    await db.execute("INSERT INTO wallet_transactions(user_id,amount,reason,request_id) VALUES (?,?,'league_reward',?)",[id,last.gears,'league:'+last.start]);
   }
   return status(db,id);
  }),
 };
}
