import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { showDialog } from "@/components/Dialog";
import { RecallHome } from "@/components/RecallHome";
import { RecallResult } from "@/components/RecallResult";
import { ServerRecall } from "@/components/ServerRecall";
import { Badge, Row, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import type { ExamItem } from "@/lib/quiz";
import {
  buildRecall, dueTopics, markRecalled, readRecallLog, recalledToday, recallRewards, todayKey, type RecallLog,
} from "@/lib/recall";
import { screenBg, useColors } from "@/theme";
import { QuestionView } from "./quiz";

/** 복습: 마지막으로 본 지 2일이 지난 주제를 주제마다 3문제씩 다시 풀어 봄 */
export default function Recall() {
  const { mode } = useApp();
  const [field, setField] = useState<string | null>(null);
  return mode === "user" ? <ServerRecall field={field} onField={setField} /> : <GuestRecall field={field} onField={setField} />;
}

function GuestRecall({ field, onField }: { field: string | null; onField: (domain: string | null) => void }) {
  const { records, questClaims, claimQuest } = useApp();
  const c = useColors();
  const [log, setLog] = useState<RecallLog | null>(null);
  const [items, setItems] = useState<ExamItem[] | null>(null);
  const [answers, setAnswers] = useState<(number | boolean)[]>([]);
  const [loading, setLoading] = useState(false);
  const [got, setGot] = useState(0);

  useEffect(() => { readRecallLog().then(setLog); }, []);
  const due = useMemo(() => (log ? dueTopics(records, log) : []), [records, log]);
  const finished = !!items && answers.length >= items.length;

  const start = async (topicId: string | null) => {
    const pick = due.filter((d) => d.topic.id === topicId);
    if (loading || !pick.length) return;
    setLoading(true);
    try {
      const qs = await buildRecall(pick);
      if (qs.length) { setAnswers([]); setGot(0); setItems(qs); }
    } finally {
      setLoading(false);
    }
  };

  const finish = async (qs: ExamItem[]) => {
    const next = await markRecalled([...new Set(qs.map((x) => x.topic.id))]);
    setLog(next);
    let sum = 0;
    for (const x of recallRewards(todayKey())) if (recalledToday(next) >= x.need && await claimQuest(x.key, x.gears)) sum += x.gears;
    setGot(sum);
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, ...screenBg(c), alignItems: "center", justifyContent: "center", gap: 14 }}>
        <ActivityIndicator size="large" color={c.accent} />
        <T size={17} weight="semibold">복습 문제를 고르고 있어요</T>
      </SafeAreaView>
    );
  }

  // ───────── 문제 풀기 ─────────
  if (items && !finished) {
    const idx = answers.length;
    const it = items[idx];
    return (
      <QuestionView
        key={idx}
        q={it.q}
        index={idx}
        count={items.length}
        topicId={it.topic.id}
        topicName={it.topic.ko}
        badges={<Row gap={6}><Badge label="복습" tone="navy" /><Badge label={it.topic.categoryName} /></Row>}
        saving={false}
        onQuit={() => showDialog({
          icon: "door", title: "복습을 그만둘까요?", message: "지금까지 푼 문제는 기록되지 않아요.",
          buttons: [{ text: "계속 풀기", style: "cancel" }, { text: "그만두기", style: "destructive", onPress: () => setItems(null) }],
        })}
        onNext={(a) => {
          const next = [...answers, a];
          setAnswers(next);
          if (next.length >= items.length) finish(items);
        }}
      />
    );
  }

  // ───────── 결과 ─────────
  if (items && finished) {
    return (
      <RecallResult rows={items.map((x, i) => ({ ...x, answer: answers[i] }))} got={got} dueIds={due.map((d) => d.topic.id)}
        onNext={start} onList={() => setItems(null)} />
    );
  }

  // ───────── 시작 화면 ─────────
  return (
    <RecallHome topicIds={log ? due.map((d) => d.topic.id) : null} field={field} onField={onField}
      day={todayKey()} claims={questClaims} onStart={start} />
  );
}
