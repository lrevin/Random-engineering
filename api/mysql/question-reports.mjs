// 운영자 도구: 문제 오류 신고를 많이 들어온 순서로 보기 (api/server에서 `npm run reports`)
import {connect} from '../server/db.mjs';
const REASON={answer:'정답이 틀림',explain:'해설이 이상함',text:'문제 글이 이상함'};
const db=await connect();
try{
 const [rows]=await db.query(`SELECT r.topic_id,t.name_ko,MAX(r.body) AS body,COUNT(*) AS n,GROUP_CONCAT(DISTINCT r.reason) AS reasons,MAX(r.created_at) AS last_at
  FROM question_reports r JOIN topics t ON t.id=r.topic_id GROUP BY r.body_hash,r.topic_id,t.name_ko ORDER BY n DESC,last_at DESC LIMIT 100`);
 if(!rows.length)console.log('들어온 신고가 없어요.');
 for(const r of rows)console.log(`${r.n}건 | ${r.name_ko} (${r.topic_id}) | ${String(r.reasons).split(',').map(x=>REASON[x]??x).join(', ')}\n  ${r.body}`);
}finally{await db.end();}
