import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/app-state";
import type { Prefs } from "@/lib/types";
import { radius, raised, shadow, useColors } from "@/theme";
import { Icon, TierIcon } from "./Icon";
import { LevelPicker } from "./LevelPicker";
import { showPremiumOnly } from "./PremiumNotice";
import { Btn, T, tap } from "./ui";

const SHORT: Record<Prefs["level"], string> = { 0: "전체", 1: "Lv.1", 2: "Lv.2", 3: "Lv.3" };

/**
 * 홈 '뽑기 조건' 버튼 하나: 난이도 · 많이 푼 주제 포함 · 관심 분야를 한곳에서 바꿈.
 * 주제 뽑기 버튼 왼쪽의 네모 아이콘 버튼(아이콘 + "조건"). 누르면 아래에서 설정 창이 올라옴.
 * 기본값(난이도 전체, 많이 푼 주제 빼기)이 아니면 오른쪽 위에 작은 점을 찍어 조건이 걸려 있다고 알려 줌.
 * 높이는 옆 버튼에 맞춰 늘어남(부모 줄이 alignItems stretch). 요약은 화면 읽기 라벨에만.
 */
export function DrawOptionsButton({ level, onLevel, includeMastered, onIncludeMastered, interests, candidates, large }: {
  level: Prefs["level"]; onLevel: (v: Prefs["level"]) => void;
  includeMastered: boolean; onIncludeMastered: (v: boolean) => void;
  interests: string[]; candidates: number;
  /** 옆 버튼이 큰 버튼(lg)이면 모서리·폭도 맞춤 */
  large?: boolean;
}) {
  const c = useColors();
  const { premium } = useApp();
  const [open, setOpen] = useState(false);
  const summary = `난이도 ${SHORT[level]} · 관심 분야 ${interests.length}개 · 후보 ${candidates}개${includeMastered ? " · 많이 푼 주제 포함" : ""}`;
  const close = () => setOpen(false);
  const custom = level !== 0 || includeMastered;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`뽑기 조건 바꾸기, ${summary}`}
        onPress={() => { tap(); setOpen(true); }}
        style={({ pressed }) => ({
          width: large ? 68 : 60, alignItems: "center", justifyContent: "center", gap: 1,
          borderRadius: large ? radius.lg : radius.md, borderWidth: 1.5, borderColor: c.navy, backgroundColor: c.paper,
          ...raised(c.navy, pressed, 4), ...(!pressed ? shadow(c, 1) : null),
        })}
      >
        <Ionicons name="options-outline" size={large ? 24 : 21} color={c.ink} />
        <T size={12} weight="semibold" numberOfLines={1}>조건</T>
        {custom && <View style={{ position: "absolute", top: 6, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: c.accent, borderWidth: 1.5, borderColor: c.paper }} />}
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(10,14,26,0.45)" }} onPress={close} accessibilityLabel="닫기" />
        <SafeAreaView edges={["bottom"]} style={{
          backgroundColor: c.bg, borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6,
          paddingHorizontal: 20, paddingTop: 10, gap: 16, ...shadow(c, 3),
        }}>
          <View style={{ alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: c.line2 }} />
          <View style={{ gap: 2 }}>
            <T size={20} weight="bold">뽑기 조건</T>
            <T size={14} color="muted">지금 조건에 맞는 주제 {candidates}개 중에서 뽑아요.</T>
          </View>

          {/* 1) 난이도: 고르면 설정에도 저장 (창은 닫지 않고 다른 조건도 바로 바꿀 수 있게) */}
          <View style={{ gap: 8 }}>
            <T size={14} weight="semibold" color="ink2">난이도</T>
            <LevelPicker value={level} interests={interests} onChange={onLevel} />
          </View>

          {/* 2) 많이 푼 주제 포함 */}
          <OptionRow
            icon={<TierIcon index={5} size={22} />}
            title="많이 푼 주제 포함"
            sub="정답 50개 + 만점을 채운 주제도 다시 뽑혀요"
            right={
              <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: includeMastered ? c.navy : c.line2, backgroundColor: includeMastered ? c.navy : c.paper, alignItems: "center", justifyContent: "center" }}>
                {includeMastered && <Icon name="check" size={16} color={c.navyInk} />}
              </View>
            }
            checked={includeMastered}
            onPress={() => onIncludeMastered(!includeMastered)}
          />

          {/* 3) 관심 분야 바꾸기: 다른 화면으로 이동 */}
          <OptionRow
            icon={<Ionicons name="grid-outline" size={22} color={c.ink} />}
            title="관심 분야 바꾸기"
            sub={`지금 ${interests.length}개 분야에서 뽑아요`}
            right={<Ionicons name="chevron-forward" size={20} color={c.muted} />}
            onPress={() => { close(); router.push("/interests"); }}
          />

          {/* 4) 주제 직접 찾기 (뽑공 Plus) */}
          <OptionRow
            icon={<Icon name="search" size={22} color={c.ink} />}
            title="주제 직접 찾기"
            right={premium ? <Ionicons name="chevron-forward" size={20} color={c.muted} /> : <Icon name="crown" size={24} />}
            onPress={() => { if (!premium) { showPremiumOnly(); return; } close(); router.push("/search"); }}
          />

          <Btn title="완료" variant="primary" size="md" onPress={close} />
          <View style={{ height: 8 }} />
        </SafeAreaView>
      </Modal>
    </>
  );
}

function OptionRow({ icon, title, sub, right, onPress, checked }: {
  icon: React.ReactNode; title: string; sub?: string; right: React.ReactNode; onPress: () => void; checked?: boolean;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole={checked === undefined ? "button" : "checkbox"}
      accessibilityState={checked === undefined ? undefined : { checked }}
      accessibilityLabel={title}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 12, padding: 14,
        borderRadius: radius.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.paper,
        ...raised(c.paperEdge, pressed, 3),
      })}
    >
      {icon}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={16} weight="semibold">{title}</T>
        {sub ? <T size={12} color="muted" numberOfLines={1}>{sub}</T> : null}
      </View>
      {right}
    </Pressable>
  );
}
