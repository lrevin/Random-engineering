// 통합 시험에서 쓰는 틀린 답 만들기: 문제 유형에 맞는 모양이지만 정답과 다른 답
export const wrongAnswer = (q, answer = q.answer) =>
  q.type === 'ox' ? !answer : q.type === 'mc' ? (answer + 1) % 4 : answer === 123 ? 3210 : 123;
