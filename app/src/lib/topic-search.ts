import type { Topic } from "@/data";

const norm = (s: string) => s.toLowerCase().replace(/[\s·,()/-]+/g, "");

/** 주제 찾기: 이름이 검색어로 시작하면 맨 앞, 그다음 이름에 들어 있는 것, 영어 이름 · 세부 분야 · 설명 순 */
export function searchTopics(topics: Topic[], query: string): Topic[] {
  const q = norm(query);
  if (!q) return [];
  const rank = (t: Topic) => {
    const ko = norm(t.ko);
    if (ko.startsWith(q)) return 0;
    if (ko.includes(q)) return 1;
    if (norm(t.en).includes(q)) return 2;
    if (norm(t.categoryName).includes(q)) return 3;
    return norm(t.hint).includes(q) ? 4 : 5;
  };
  return topics.map((t) => [rank(t), t] as const).filter(([r]) => r < 5).sort((a, b) => a[0] - b[0]).map(([, t]) => t);
}
