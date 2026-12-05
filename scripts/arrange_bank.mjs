// 순서 맞추기 · 짝 맞추기 문제 파일 만들기: node scripts/arrange_bank.mjs
//  - order-1.json: scripts/order_questions.txt 를 문제 형식으로 바꿈
//  - match-1.json: 주제마다 같은 세부 분야 주제 3개와 함께 이름 ↔ 설명 짝 맞추기 2문제 (주제 데이터의 설명을 씀)
// 답은 정답 번호를 이어 붙인 정수 하나 (예: 2,0,3,1 → 2031). 보기 순서는 주제 · 문제마다 정해져 있어 다시 만들어도 같음
import fs from 'node:fs';
import path from 'node:path';
import { BANK_DIR, hash, loadTopics, question, ROOT } from '../api/shared/question-store.mjs';

const topics = loadTopics();
const order4 = (seed) => [0, 1, 2, 3].sort((a, b) => hash([seed, a]).localeCompare(hash([seed, b])));
/** 섞은 자리: 이미 맞는 순서로 나오지 않게 함 */
const shuffled = (seed) => { for (let n = 0; ; n++) { const o = order4([seed, n]); if (o.some((x, i) => x !== i)) return o; } };
const add = (out, id, q) => { if (!topics[id]) throw new Error('없는 주제: ' + id); (out[id] ??= []).push(question(q)); };
const save = (name, data) => {
  fs.writeFileSync(path.join(BANK_DIR, name), JSON.stringify(data));
  console.log(name, Object.values(data).flat().length + '문제');
};

// ───────── 순서 맞추기 ─────────
const orders = {};
for (const line of fs.readFileSync(path.join(ROOT, 'scripts/order_questions.txt'), 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [id, q, steps, explain] = line.split(' | ').map((s) => s.trim());
  const right = steps.split(' > ').map((s) => s.trim()), put = shuffled([id, q]);
  if (right.length !== 4) throw new Error('순서가 4개가 아님: ' + line);
  add(orders, id, { type: 'order', q, choices: put.map((i) => right[i]), answer: Number([0, 1, 2, 3].map((i) => put.indexOf(i)).join('')), explain });
}
save('order-1.json', orders);

// ───────── 짝 맞추기 ─────────
const grams = (s) => { const n = s.replace(/[^0-9a-z가-힣]/gi, ''), g = new Set(); for (let i = 0; i < n.length - 1; i++) g.add(n.slice(i, i + 2)); return g; };
const alike = (a, b) => { const A = grams(a), B = grams(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };
const bare = (name) => name.replace(/\s*\(.*?\)/g, '');
const josa = (name) => { const c = bare(name).slice(-1).charCodeAt(0) - 0xac00; return c < 0 || c > 11171 ? '은(는)' : c % 28 ? '은' : '는'; };
const matches = {};
for (const [id, t] of Object.entries(topics)) {
  // 설명이 서로 비슷하거나 이름이 설명에 나오는 주제는 헷갈리거나 너무 쉬우므로 빼고 고름
  const pool = Object.entries(topics).filter(([i, x]) => i !== id && x.category === t.category && x.ko !== t.ko).sort(([a], [b]) => hash([id, a]).localeCompare(hash([id, b])));
  const clash = (a, b) => Math.max(alike(a.hint, b.hint), alike(a.ko, b.ko)) >= 0.34 || a.hint.includes(bare(b.ko)) || b.hint.includes(bare(a.ko));
  const used = new Set();
  for (let n = 0; n < 2; n++) {
    const group = [t];
    for (const [i, x] of pool) if (group.length < 4 && !used.has(i) && !group.some((g) => clash(g, x))) { group.push(x); used.add(i); }
    if (group.length < 4 || group.some((g) => g.hint.includes(bare(g.ko)))) continue;
    const left = order4([id, n, 'left']).map((i) => group[i]), right = order4([id, n, 'right']);
    add(matches, id, {
      type: 'match', q: `다음 개념을 알맞은 설명과 짝지으면? (${left.map((x) => x.ko).join(', ')})`,
      choices: [...left.map((x) => x.ko), ...right.map((i) => left[i].hint)],
      answer: Number([0, 1, 2, 3].map((i) => right.indexOf(i)).join('')), explain: `${t.ko}${josa(t.ko)} ${t.hint}입니다.`,
    });
  }
}
save('match-1.json', matches);
