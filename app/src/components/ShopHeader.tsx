import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useColors } from "@/theme";
import { Icon } from "./Icon";
import { GearCount } from "./TimeUpSheet";
import { T } from "./ui";

/**
 * 상점 화면 틀: 위쪽(제목 + 내 톱니바퀴 + 닫기 + 구분선)은 고정, 아래 내용만 스크롤.
 * 아이템 상점 · 테마 상점이 같이 씀. Screen(스크롤 없음) 안에 넣어 씀.
 */
export function ShopFrame({ title, gears, children }: { title: string; gears: number; children: ReactNode }) {
  const c = useColors();
  return (
    <>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <T size={26} weight="bold">{title}</T>
          <GearCount n={gears} size={18} />
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
            <Icon name="close" size={24} color={c.muted} />
          </Pressable>
        </View>
        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />
      </View>
      <ScrollView style={{ flex: 1, marginHorizontal: -6, marginTop: -4 }} contentContainerStyle={{ paddingHorizontal: 6, paddingTop: 8, paddingBottom: 28, gap: 16 }}
        showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </>
  );
}
