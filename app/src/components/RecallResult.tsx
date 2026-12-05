import { View } from "react-native";
import { answerText, isCorrect } from "@/app/quiz";
import { topicById } from "@/data";
import type { ExamItem } from "@/lib/quiz";
import { Explain } from "./Explain";
import { DomainIcon, Icon } from "./Icon";
import { SectionTitle } from "./StatTile";
import { Btn, Card, Row, Screen, T } from "./ui";

export type RecallRow = ExamItem & { answer: number | boolean };

/** 복습 결과 (둘러보기 · 회원 공용): 맞힌 수, 주제별 기억, 헷갈린 문제 */
export function RecallResult({ rows, got, dueIds, busy, onNext, onList }: {
  rows: RecallRow[];
  /** 이번에 받은 톱니바퀴 */
  got: number;
  /** 아직 남은 복습 주제 */
  dueIds: string[];
  busy?: boolean;
  onNext: (topicId: string) => void;
  onList: () => void;
}) {
  // 다음 주제는 같은 분야에서만
  const next = dueIds.map((id) => topicById(id)).find((t) => t && t.domain === rows[0]?.topic.domain && !rows.some((x) => x.topic.id === t.id));
  const topics = [...new Map(rows.map((x) => [x.topic.id, x.topic])).values()];
  const missed = rows.filter((x) => !isCorrect(x.q, x.answer));
  const total = rows.length - missed.length;
  return (
    <Screen scroll>
      <View style={{ alignItems: "center", gap: 6, paddingTop: 8 }}>
        <Icon name={missed.length ? "book" : "party"} size={72} />
        <T size={30} weight="bold" center>{topics.length === 1 ? `${topics[0].ko} 복습 완료!` : "복습 완료!"}</T>
        <T size={16} color="ink2">{rows.length}문제 중 {total}문제를 기억하고 있었어요</T>
        {got > 0 && <Row gap={4}><Icon name="gear" size={20} /><T size={15} weight="bold" color="success">오늘 복습 보상 +{got}</T></Row>}
      </View>

      <SectionTitle title="주제별 기억" />
      <Card style={{ gap: 12 }}>
        {topics.map((t) => {
          const mine = rows.filter((x) => x.topic.id === t.id);
          const s = mine.filter((x) => isCorrect(x.q, x.answer)).length;
          return (
            <Row key={t.id} gap={10} style={{ flexWrap: "nowrap" }}>
              <DomainIcon id={t.domain} size={28} />
              <T size={15} weight="semibold" style={{ flex: 1 }} numberOfLines={1}>{t.ko}</T>
              <T size={15} weight="bold" color={s === mine.length ? "success" : s === 0 ? "accent" : "ink2"}>{s} / {mine.length}</T>
            </Row>
          );
        })}
      </Card>

      {missed.length > 0 && <SectionTitle title={`헷갈린 문제 ${missed.length}개`} />}
      {missed.map((x, i) => (
        <Card key={i} style={{ gap: 6 }}>
          <T size={12} color="muted">{x.topic.categoryName} · {x.topic.ko}</T>
          <T size={15} weight="semibold">{x.q.q}</T>
          <T size={14} color="success" weight="semibold">정답: {answerText(x.q)}</T>
          <Explain topicId={x.topic.id} q={x.q.q} text={x.q.explain} />
        </Card>
      ))}
      {next && <Btn title={busy ? "문제 준비 중…" : `다음: ${next.ko} ›`} variant="accent" size="lg" disabled={busy} onPress={() => onNext(next.id)} />}
      <Btn title="목록으로" variant={next ? "ghost" : "accent"} size={next ? "md" : "lg"} disabled={busy} onPress={onList} />
    </Screen>
  );
}
