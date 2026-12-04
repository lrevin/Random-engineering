import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Label, useBattleColors, VsStage } from "./BattleStage";
import { Icon } from "./Icon";
import { FONT } from "./ui";

/**
 * 화면을 가득 채우는 배틀 대기 창 (랜덤 매칭 · 친구 배틀 신청).
 * 기다리는 동안: 나 VS 상대 + 진행 상태 + 시간 + 취소 / 매칭되면: 상대 공개 → (부모가) 배틀 화면으로 이동
 */
type Props = {
  visible: boolean;
  me: string;
  myLevel: number;
  /** 예: "컴퓨터공학 · 공부 10분" */
  setting: string;
  waitedSec: number;
  maxSec: number;
  /** 매칭되면 상대 닉네임 */
  opponent: string | null;
  onCancel: () => void;
  cancelling: boolean;
  /** 친구 배틀 신청: 상대 이름을 알고, 남은 시간을 거꾸로 셈 */
  friend?: { name: string; leftSec: number };
};

export function MatchOverlay(props: Props) {
  if (!props.visible) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <OverlayBody {...props} />
    </Modal>
  );
}

function OverlayBody({ me, myLevel, setting, waitedSec, maxSec, opponent, onCancel, cancelling, friend }: Props) {
  const k = useBattleColors();
  const [ring] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(1));

  // 상대 둘레로 퍼지는 원 · 상태 점 깜빡임
  useEffect(() => {
    const a = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: false }));
    a.start();
    return () => a.stop();
  }, [ring]);

  // 상대가 나타나면 VS가 튀어나옴
  useEffect(() => {
    if (!opponent) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: false }).start();
  }, [opponent, pop]);

  const found = !!opponent;
  const clock = friend ? friend.leftSec : waitedSec;
  const time = `${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, "0")}`;
  const other = opponent ?? friend?.name ?? null;

  return (
    <SafeAreaView style={{ flex: 1, ...k.bg }} edges={["top", "bottom"]}>
      <StatusBar style={k.bar} />
      <View style={{ flex: 1, paddingHorizontal: 20, paddingVertical: 18, gap: 16, maxWidth: 520, width: "100%", alignSelf: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name="swords" size={24} />
          <Label bold>{friend ? "친구 배틀" : "랜덤 매칭 배틀"}</Label>
          <View style={{ flex: 1, height: 1, backgroundColor: k.line }} />
        </View>

        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: 18, paddingBottom: 24 }}>
          <View style={{ gap: 6 }}>
            <Label size={29} bold>{found ? "상대를 찾았어요!" : friend ? "친구의 수락을 기다려요" : "상대를 찾고 있어요"}</Label>
            {friend || setting ? <Label size={14} color={k.muted}>{friend ? `${friend.name}님에게 배틀을 신청했어요.` : setting}</Label> : null}
          </View>

          {/* 나 VS 상대 */}
          <View style={{ borderRadius: 22, borderWidth: 1, borderColor: k.line, overflow: "hidden", backgroundColor: k.panel }}>
            <VsStage me={me} level={myLevel} other={other} otherSub={found ? "상대 학습자" : friend ? "초대받은 친구" : "찾는 중"} ring={found ? undefined : ring} pop={pop} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: k.panel }}>
              <Ionicons name="checkmark" size={16} color={k.ink} />
              <Label size={13}>{friend ? "신청 보냄" : "매칭 신청"}</Label>
              <View style={{ flex: 1, height: 1, backgroundColor: k.line }} />
              <Animated.View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: k.gold, opacity: found ? 1 : ring.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.35, 1] }) }} />
              <Label size={13}>{found ? "곧 배틀 시작" : friend ? "친구 응답 대기 중" : "상대 찾는 중"}</Label>
            </View>
          </View>

          {!found && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: k.line, backgroundColor: k.panel }}>
              <Ionicons name="timer-outline" size={22} color={k.ink} />
              <View style={{ flex: 1 }}><Label size={15}>{friend ? "신청 만료까지" : `기다린 시간 (최대 ${Math.round(maxSec / 60)}분)`}</Label></View>
              <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: FONT.bold, fontSize: 26, lineHeight: 34, color: k.goldText, fontVariant: ["tabular-nums"] }}>{time}</Text>
            </View>
          )}
        </ScrollView>

        {!found && (
          <Pressable
            onPress={onCancel}
            disabled={cancelling}
            accessibilityRole="button"
            style={({ pressed }) => ({ paddingVertical: 15, borderRadius: 16, borderWidth: 1, borderColor: k.line, backgroundColor: pressed ? k.line : k.panel, opacity: cancelling ? 0.5 : 1 })}
          >
            <Label bold center>{cancelling ? "취소하는 중…" : friend ? "배틀 신청 취소" : "매칭 취소"}</Label>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}
