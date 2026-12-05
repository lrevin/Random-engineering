import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { DomainIcon, Icon } from "@/components/Icon";
import { ProgressBar } from "@/components/Quests";
import { SectionTitle } from "@/components/StatTile";
import { Btn, Card, Screen, T } from "@/components/ui";
import { certById } from "@/data";
import { useApp } from "@/lib/app-state";
import { certPlan, firstStudyDays } from "@/lib/cert-plan";
import { subjectTopics } from "@/lib/exam";
import { LOCAL_KEYS } from "@/lib/local-data";
import { useStartTopic } from "@/lib/start-topic";
import { dateKey, recordDay } from "@/lib/stats";
import { useColors } from "@/theme";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const shortDay = (key: string) => { const [y, m, d] = key.split("-").map(Number); return `${m}/${d} (${DOW[new Date(y, m - 1, d).getDay()]})`; };

/** 자격증 시험일 맞춤 계획: 시험 전날까지 남은 주제를 하루씩 나눠 줌 */
export default function CertPlan() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cert = certById(String(id ?? ""));
  const { records } = useApp();
  const c = useColors();
  const start = useStartTopic();
  const [exam, setExam] = useState<string | null>(null);
  const today = dateKey(new Date());
  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem(LOCAL_KEYS.certDates.key).then((raw) => setExam((JSON.parse(raw ?? "{}") as Record<string, string>)[String(id)] ?? null)).catch(() => {});
  }, [id]));

  const first = useMemo(() => firstStudyDays(records.map((r) => ({ topicId: r.topicId, day: recordDay(r) }))), [records]);
  const plan = useMemo(() => (cert && exam ? certPlan(cert.subjects.map((s) => subjectTopics(s.items)), exam, today, first) : []), [cert, exam, today, first]);
  const now = plan[0], next = plan.slice(1);
  const done = now?.topics.filter((t) => first.has(t.id)).length ?? 0;

  return (
    <Screen scroll>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={24} weight="bold" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>{cert?.name ?? "자격증"}</T>
        {plan.length > 0 && <T size={20} weight="bold" color="accent">D-{plan.length}</T>}
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
          <Icon name="close" size={24} color={c.muted} />
        </Pressable>
      </View>

      {!now ? (
        <Card style={{ alignItems: "center", gap: 12, paddingVertical: 28 }}>
          <Icon name="calendar" size={52} />
          <T size={16} weight="bold" center>{exam ? "시험일이 지났어요" : "시험일을 정해 주세요"}</T>
          <Btn title="자격증으로 가기" variant="primary" onPress={() => router.back()} />
        </Card>
      ) : (
        <>
          <SectionTitle title="오늘" />
          {now.topics.length ? (
            <Card style={{ gap: 14 }}>
              <ProgressBar value={done} goal={now.topics.length} height={10} color={done >= now.topics.length ? c.success : c.gold} />
              {now.topics.map((t) => (
                <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <DomainIcon id={t.domain} size={34} />
                  <View style={{ flex: 1 }}>
                    <T size={16} weight="semibold" numberOfLines={1}>{t.ko}</T>
                    <T size={12} color="muted">Lv.{t.lv} {t.level}</T>
                  </View>
                  {first.has(t.id) ? <Icon name="check" size={24} color={c.success} /> : <Btn title="공부" size="sm" variant="accent" onPress={() => start(t)} />}
                </View>
              ))}
            </Card>
          ) : (
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Btn title="모의고사" variant="accent" onPress={() => router.push("/exam")} style={{ flex: 1 }} />
                <Btn title="오답 풀기" onPress={() => router.push("/review")} style={{ flex: 1 }} />
              </View>
            </Card>
          )}

          {next.length > 0 && <SectionTitle title="다음 날" />}
          {next.length > 0 && (
            <Card style={{ paddingVertical: 4 }}>
              {next.slice(0, 60).map((d, i) => (
                <View key={d.day} style={{ flexDirection: "row", gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                  <T size={14} weight="semibold" color="ink2" style={{ width: 78 }}>{shortDay(d.day)}</T>
                  <T size={14} style={{ flex: 1 }} color={d.topics.length ? "ink" : "accent"}>{d.topics.length ? d.topics.map((t) => t.ko).join(", ") : "모의고사 · 오답"}</T>
                </View>
              ))}
              {exam && (
                <View style={{ flexDirection: "row", gap: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: c.line }}>
                  <T size={14} weight="bold" color="accent" style={{ width: 78 }}>{shortDay(exam)}</T>
                  <T size={14} weight="bold" color="accent">시험</T>
                </View>
              )}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
