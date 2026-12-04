import { View } from "react-native";
import { Avatar } from "@/components/ProfileLook";
import { useApp } from "@/lib/app-state";
import { useProfileLook } from "@/lib/profile-look";
import { radius, useColors } from "@/theme";

/** 상점 미리 보기 그림 크기 */
export const SHOP_ART = 76;

/** 프로필 미리 보기: 지금 내 프로필 그림 (상점 탭 '프로필 상점' · 프로필 상점 '프로필' 칸) */
export function ProfileArt() {
  const { prefs } = useApp();
  const look = useProfileLook();
  return (
    <View style={{ width: SHOP_ART, height: SHOP_ART, borderRadius: SHOP_ART / 2, overflow: "hidden" }}>
      <Avatar id={look.avatar} name={prefs.nickname || "나"} size={SHOP_ART} />
    </View>
  );
}

/** 테마 미리 보기: 지금 테마의 그라데이션 견본, 클래식은 단색 (상점 탭 '꾸미기 상점' · 꾸미기 상점 '테마' 칸) */
export function ThemeArt() {
  const c = useColors();
  return (
    <View style={{ width: SHOP_ART, height: SHOP_ART, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: c.line2, flexDirection: "row" }}>
      {[{ backgroundColor: c.bg, ...(c.grad.bg ? { experimental_backgroundImage: c.grad.bg } : null) },
        { backgroundColor: c.slot, ...(c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null) },
        { backgroundColor: c.accent, ...(c.grad.accent ? { experimental_backgroundImage: c.grad.accent } : null) }].map((st, i) => <View key={i} style={{ flex: 1, ...st }} />)}
    </View>
  );
}
