import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, type ReactNode } from "react";
import { Image, Pressable, View } from "react-native";
import { AdRewardButton } from "@/components/AdRewardButton";
import { Icon } from "@/components/Icon";
import { SectionTitle } from "@/components/StatTile";
import { GearCount } from "@/components/TimeUpSheet";
import { Screen, T, tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { radius, raised, shadow, useColors } from "@/theme";

/** 상점 분류 버튼: 그림 + 이름, 누르면 그 상점으로 */
function ShopDoor({ title, art, onPress }: { title: string; art: ReactNode; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => ({
        flex: 1, gap: 10, padding: 16, borderRadius: radius.lg, borderWidth: 1.5,
        borderColor: c.line, backgroundColor: c.paper, ...raised(c.paperEdge, pressed, 4), ...(!pressed ? shadow(c, 1) : null),
      })}
    >
      <View style={{ height: 72, justifyContent: "center" }}>{art}</View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T size={17} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>{title}</T>
        <Ionicons name="chevron-forward" size={16} color={c.muted} />
      </View>
    </Pressable>
  );
}

/** 꾸미기 상점 그림: 파는 기계와 캐릭터가 담긴 카드 두 장 */
function CosmeticArt() {
  const card = { position: "absolute", width: 52, height: 62, borderRadius: 10, borderWidth: 3, alignItems: "center", justifyContent: "center", overflow: "hidden" } as const;
  return (
    <View style={{ width: 96, height: 72 }}>
      <View style={{ ...card, left: 4, top: 7, backgroundColor: "#2f5d7c", borderColor: "#244a64", transform: [{ rotate: "-12deg" }] }}>
        <Image source={require("../../../assets/machines/capsule.webp")} resizeMode="contain" style={{ width: 42, height: 46 }} />
      </View>
      <View style={{ ...card, left: 38, top: 4, backgroundColor: "#c98aa0", borderColor: "#f3cf86", transform: [{ rotate: "9deg" }] }}>
        <Image source={require("../../../assets/avatars/av-astro.webp")} resizeMode="contain" style={{ width: 44, height: 44 }} />
      </View>
    </View>
  );
}

/** 상점: 멤버십 버튼(/premium 창) · 광고 보상 · 아이템/꾸미기 상점 */
export default function Shop() {
  const { mode, walletNotice, gears, refreshWallet } = useApp();
  const c = useColors();
  useFocusEffect(useCallback(() => { if (mode === "user") void refreshWallet().catch(() => {}); }, [mode, refreshWallet]));

  return (
    <Screen scroll edges={["top"]}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T size={26} weight="bold">상점</T>
        <Pressable onPress={() => { tap(); router.push("/premium"); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="멤버십"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, marginLeft: 10, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16, backgroundColor: "#ffd272", opacity: pressed ? 0.75 : 1 })}>
          <Icon name="crown" size={17} />
          <T size={13} weight="bold" style={{ color: "#3a2a08" }}>멤버십</T>
        </Pressable>
        <View style={{ flex: 1 }} />
        <View style={{ height: 42, justifyContent: "center", paddingHorizontal: 14, borderRadius: 21, borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper }}>
          <GearCount n={gears} size={15} />
        </View>
      </View>
      {walletNotice ? <T color="accent">{walletNotice}</T> : null}

      {/* 광고 보고 톱니바퀴 (하루 횟수 제한) */}
      <AdRewardButton />

      <SectionTitle title="상점 둘러보기" />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <ShopDoor title="아이템 상점" art={<Icon name="chest" size={72} />} onPress={() => router.push("/items")} />
        <ShopDoor title="꾸미기 상점" art={<CosmeticArt />} onPress={() => router.push("/cosmetics")} />
      </View>
    </Screen>
  );
}
