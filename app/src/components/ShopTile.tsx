import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Btn } from "@/components/ui";
import { radius, shadow, useColors } from "@/theme";

/** 정사각형 상점 칸: 미리 보기 + 상점 이름 버튼 (한 줄에 두 개, 아이템 상점과 같은 모양) */
export function ShopTile({ art, title, to }: { art: ReactNode; title: string; to: Href }) {
  const c = useColors();
  const go = () => router.push(to);
  return (
    <Pressable onPress={go} accessibilityRole="button" accessibilityLabel={`${title} 보러 가기`} style={{
      width: "48%", aspectRatio: 1, gap: 6, padding: 10, borderRadius: radius.lg, borderWidth: 2, borderColor: c.line,
      borderBottomWidth: 5, borderBottomColor: c.paperEdge, backgroundColor: c.paper, alignItems: "center", ...shadow(c, 1),
    }}>
      <View style={{ flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center" }}>{art}</View>
      <Btn title={title} size="sm" variant="primary" onPress={go} style={{ alignSelf: "stretch" }} />
    </Pressable>
  );
}

/** 상점 칸을 한 줄에 두 개씩 늘어놓음 */
export function ShopTiles({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>{children}</View>;
}
