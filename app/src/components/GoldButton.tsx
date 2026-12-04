import { Pressable } from "react-native";
import { radius, raised } from "@/theme";
import { T, tap } from "./ui";

/** 짙은 카드 위에 놓는 노란 버튼 (어느 테마에서나 같은 색) */
export function GoldButton({ title, big, onPress }: { title: string; big?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => ({ alignItems: "center", paddingHorizontal: 14, paddingVertical: big ? 12 : 10, borderRadius: radius.sm, backgroundColor: "#ffd272", ...raised("#d9a23a", pressed, 3) })}>
      <T size={big ? 16 : 14} weight="bold" style={{ color: "#3a2a08" }}>{title}</T>
    </Pressable>
  );
}
