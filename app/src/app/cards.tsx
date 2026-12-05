import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Animated, FlatList, Modal, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ProgressBar } from "@/components/Quests";
import { TopicCard } from "@/components/TopicCard";
import { Btn, Chip, Screen, T, tap } from "@/components/ui";
import { DOMAINS, topicById, TOPICS, type Topic } from "@/data";
import { useApp } from "@/lib/app-state";
import { TIERS, topicMastery } from "@/lib/rank";
import { useStartTopic } from "@/lib/start-topic";
import type { StudyRecord } from "@/lib/types";
import { useColors } from "@/theme";

type Owned = { topic: Topic; tier: number; points: number; next: number | null; perfect: boolean };

/** 주제 카드 도감: 공부한 주제가 카드로 모이고, 그 주제를 많이 맞힐수록 등급이 올라 화려해짐 */
export default function Cards() {
  const { records } = useApp();
  const c = useColors();
  const start = useStartTopic();
  const { width } = useWindowDimensions();
  const [domain, setDomain] = useState<string | null>(null);
  const [open, setOpen] = useState<Owned | null>(null);
  const [turn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!open) return;
    turn.setValue(0);
    Animated.spring(turn, { toValue: 1, friction: 7, tension: 50, useNativeDriver: true }).start();
  }, [open, turn]);

  const owned = useMemo(() => {
    const groups = new Map<string, StudyRecord[]>();
    for (const r of records) groups.set(r.topicId, [...(groups.get(r.topicId) ?? []), r]);
    const out: Owned[] = [];
    for (const [id, rs] of groups) {
      const topic = topicById(id);
      if (!topic) continue;
      const m = topicMastery(id, rs);
      out.push({ topic, tier: Math.max(0, m.index), points: m.points, next: m.next, perfect: m.perfect });
    }
    return out.sort((a, b) => b.tier - a.tier || b.points - a.points);
  }, [records]);

  const list = useMemo<(Owned | Topic)[]>(() => {
    if (!domain) return owned;
    const mine = owned.filter((o) => o.topic.domain === domain), ids = new Set(mine.map((o) => o.topic.id));
    return [...mine, ...TOPICS.filter((t) => t.domain === domain && !ids.has(t.id))];
  }, [owned, domain]);

  // 카드를 모은 분야를 앞에
  const domains = useMemo(() => {
    const n = new Map<string, number>();
    for (const o of owned) n.set(o.topic.domain, (n.get(o.topic.domain) ?? 0) + 1);
    return [...DOMAINS].sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0));
  }, [owned]);

  const GAP = 10, cols = width >= 600 ? 5 : 3;
  const card = Math.floor((Math.min(width, 640) - 40 - GAP * (cols - 1)) / cols);
  const big = Math.min(250, width - 110);

  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={26} weight="bold" style={{ flex: 1 }}>카드 도감</T>
        <T size={15} weight="semibold" color="ink2">{owned.length} / {TOPICS.length}</T>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
          <Icon name="close" size={24} color={c.muted} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 4 }}>
        <Chip label="모은 카드" selected={!domain} onPress={() => setDomain(null)} />
        {domains.map((d) => <Chip key={d.id} label={d.name} selected={domain === d.id} onPress={() => setDomain(d.id)} />)}
      </ScrollView>
      <FlatList
        key={cols}
        data={list}
        numColumns={cols}
        keyExtractor={(x) => ("topic" in x ? x.topic.id : x.id)}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{ gap: GAP, paddingBottom: 24 }}
        initialNumToRender={12}
        ListEmptyComponent={<T color="muted" center style={{ marginTop: 60 }}>주제를 공부하면 카드를 얻어요</T>}
        renderItem={({ item }) =>
          "topic" in item ? (
            <Pressable onPress={() => { tap(); setOpen(item); }} accessibilityRole="button" accessibilityLabel={`${item.topic.ko} ${TIERS[item.tier].name} 카드`}>
              <TopicCard topic={item.topic} tier={item.tier} width={card} />
            </Pressable>
          ) : <TopicCard topic={item} tier={-1} width={card} />}
      />

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)} statusBarTranslucent>
        <Pressable onPress={() => setOpen(null)} accessibilityLabel="닫기" style={{ flex: 1, backgroundColor: "rgba(8,10,20,0.78)", alignItems: "center", justifyContent: "center", gap: 22 }}>
          {open && (
            <>
              <Animated.View style={{ transform: [{ perspective: 900 }, { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: ["100deg", "0deg"] }) }, { scale: turn.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
                <TopicCard topic={open.topic} tier={open.tier} width={big} />
              </Animated.View>
              <View style={{ width: big, gap: 8 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T size={16} weight="bold" style={{ color: "#ffffff" }}>{TIERS[open.tier].name}</T>
                  <T size={14} style={{ color: "rgba(255,255,255,0.8)" }}>{open.next ? "다음 등급까지 정답" : open.tier < TIERS.length - 1 ? "만점을 받으면 완성" : "완성"}</T>
                </View>
                <ProgressBar value={open.next ? Math.min(open.points, open.next) : 1} goal={open.next ?? 1} height={8} color={TIERS[open.tier].color} />
              </View>
              <Btn title="다시 공부하기" variant="accent" onPress={() => { const t = open.topic; setOpen(null); start(t); }} style={{ width: big }} />
            </>
          )}
        </Pressable>
      </Modal>
    </Screen>
  );
}
