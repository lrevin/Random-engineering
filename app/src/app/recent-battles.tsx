import { router, useFocusEffect, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Label, TopButton, useBattleColors } from "@/components/BattleStage";
import { Icon } from "@/components/Icon";
import { tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { getBattleHistory, socialMessage, type Battle } from "@/lib/social";
import { radius } from "@/theme";

/** 최근 배틀 목록 (랜덤 매칭 화면의 "최근 배틀" 버튼에서 들어옴). 누르면 그 배틀 결과로 */
export default function RecentBattles() {
  const { mode, uid } = useApp();
  const k = useBattleColors();
  const focused = useIsFocused();
  const [battles, setBattles] = useState<Battle[] | null>(null);
  const [notice, setNotice] = useState("");

  useFocusEffect(useCallback(() => {
    if (mode !== "user") return;
    let on = true;
    getBattleHistory()
      .then((r) => { if (on) { setBattles(r.battles); setNotice(""); } })
      .catch((e) => { if (on) setNotice(socialMessage(e)); });
    return () => { on = false; };
  }, [mode]));

  const result = (b: Battle) => (b.status === "void" ? "무효" : !b.outcome?.winner ? "무승부" : b.outcome.winner === uid ? "승리" : "패배");

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, ...k.bg }}>
      {focused && <StatusBar style={k.bar} />}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 12, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <TopButton label="뒤로" onPress={() => router.back()}><Icon name="close" size={17} color={k.ink} /></TopButton>
        <View style={{ flex: 1 }}><Label size={22} bold lines={1}>최근 배틀</Label></View>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 28, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        {battles?.length ? (
          <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: k.line, backgroundColor: k.panel, overflow: "hidden" }}>
            {battles.map((b, i) => {
              const r = result(b);
              const [back, ink] = r === "승리" ? k.win : k.lose;
              return (
                <Pressable key={b.id} onPress={() => { tap(); router.push({ pathname: "/battle", params: { id: b.id } }); }} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 16, backgroundColor: pressed ? k.line : undefined, borderTopWidth: i ? 1 : 0, borderTopColor: k.line })}>
                  <View style={{ flex: 1 }}><Label size={15} lines={1}>{(b.from.uid === uid ? b.to : b.from).nickname}</Label></View>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: back }}>
                    <Label size={13} bold color={ink}>{r} ›</Label>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ paddingVertical: 60, alignItems: "center" }}>
            {notice || battles || mode !== "user" ? <Label size={15} color={k.muted} center lines={3}>{notice || "아직 배틀 기록이 없어요"}</Label> : <ActivityIndicator color={k.gold} />}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
