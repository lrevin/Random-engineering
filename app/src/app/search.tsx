import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Keyboard, Pressable, TextInput, View } from "react-native";
import { showDialog } from "@/components/Dialog";
import { DomainIcon, Icon } from "@/components/Icon";
import { Btn, Screen, Segment, T, tap } from "@/components/ui";
import { topicById, TOPICS, type Topic } from "@/data";
import { useApp } from "@/lib/app-state";
import { FAV_MAX, useFavs } from "@/lib/favs";
import { useStartTopic } from "@/lib/start-topic";
import { searchTopics } from "@/lib/topic-search";
import { radius, useColors } from "@/theme";

/** 주제 검색과 찜 (뽑공 Plus) */
export default function Search() {
  const { premium } = useApp();
  const c = useColors();
  const start = useStartTopic();
  const { favs, toggle } = useFavs();
  const [tab, setTab] = useState<"all" | "fav">("all");
  const [query, setQuery] = useState("");
  const list = useMemo(() => {
    if (tab === "fav") {
      const mine = favs.map(topicById).filter((t): t is Topic => !!t);
      return query.trim() ? searchTopics(mine, query) : mine;
    }
    return query.trim() ? searchTopics(TOPICS, query) : TOPICS;
  }, [tab, query, favs]);

  const head = (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <T size={26} weight="bold" style={{ flex: 1 }}>주제 찾기</T>
      <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
        <Icon name="close" size={24} color={c.muted} />
      </Pressable>
    </View>
  );
  if (!premium) {
    return (
      <Screen>
        {head}
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 14 }}>
          <Icon name="crown" size={56} />
          <T size={18} weight="bold" center>뽑공 Plus 전용 기능이에요</T>
          <Btn title="요금제 보기" variant="primary" onPress={() => router.push("/premium")} />
        </View>
      </Screen>
    );
  }

  const open = (t: Topic) => {
    tap(); Keyboard.dismiss();
    showDialog({
      title: t.ko, message: `${t.categoryName} · Lv.${t.lv} ${t.level}\n${t.hint}`,
      buttons: [{ text: "닫기", style: "cancel" }, { text: "공부 시작", onPress: () => { start(t); } }],
    });
  };
  const fav = (t: Topic) => {
    tap();
    if (!toggle(t.id)) showDialog({ title: `${FAV_MAX}개까지 찜할 수 있어요` });
  };

  return (
    <Screen>
      {head}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.line2, backgroundColor: c.paper }}>
        <Icon name="search" size={20} color={c.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="주제 이름"
          placeholderTextColor={c.muted}
          accessibilityLabel="찾을 주제 이름"
          returnKeyType="search"
          autoCorrect={false}
          style={{ flex: 1, minHeight: 48, fontSize: 16, color: c.ink, fontFamily: "IBMPlexSansKR_400Regular" }}
        />
        {query ? (
          <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="지우기">
            <Icon name="close" size={16} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
      <Segment<"all" | "fav"> fill value={tab} onChange={setTab} options={[{ value: "all", label: "전체" }, { value: "fav", label: `찜 ${favs.length}` }]} />
      <FlatList
        data={list}
        keyExtractor={(t) => t.id}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        ListEmptyComponent={<T color="muted" center style={{ marginTop: 40 }}>{tab === "fav" && !query.trim() ? "찜한 주제가 없어요" : "찾는 주제가 없어요"}</T>}
        renderItem={({ item: t }) => {
          const on = favs.includes(t.id);
          return (
            <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: c.line }}>
              <Pressable onPress={() => open(t)} accessibilityRole="button" accessibilityLabel={`${t.ko}, ${t.categoryName}`}
                style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
                <DomainIcon id={t.domain} size={32} />
                <View style={{ flex: 1 }}>
                  <T size={16} weight="semibold" numberOfLines={1}>{t.ko}</T>
                  <T size={12} color="muted" numberOfLines={1}>{t.categoryName} · Lv.{t.lv}</T>
                </View>
              </Pressable>
              <Pressable onPress={() => fav(t)} hitSlop={6} accessibilityRole="button" accessibilityLabel={on ? "찜 빼기" : "찜하기"} accessibilityState={{ selected: on }}
                style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
                <Icon name={on ? "heart" : "heart-off"} size={24} color={on ? c.accent : c.muted} />
              </Pressable>
            </View>
          );
        }}
      />
    </Screen>
  );
}
