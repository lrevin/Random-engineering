import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Pressable, View } from "react-native";
import { AdRewardButton } from "@/components/AdRewardButton";
import { Icon } from "@/components/Icon";
import { ProfileArt, SHOP_ART, ThemeArt } from "@/components/ShopArt";
import { ShopTile, ShopTiles } from "@/components/ShopTile";
import { SectionTitle } from "@/components/StatTile";
import { GearCount } from "@/components/TimeUpSheet";
import { Screen, T, tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useColors } from "@/theme";

/** 상점: 멤버십 버튼(/premium 창) · 광고 보상 · 아이템 · 프로필 · 꾸미기 상점 */
export default function Shop() {
  const { mode, premium, walletNotice, gears, refreshWallet } = useApp();
  const c = useColors();
  useFocusEffect(useCallback(() => { if (mode === "user") void refreshWallet().catch(() => {}); }, [mode, refreshWallet]));

  return (
    <Screen scroll edges={["top"]}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <T size={26} weight="bold">상점</T>
        {/* 멤버십 사용 중이면 노란색, 무료면 흰색 */}
        <Pressable onPress={() => { tap(); router.push("/premium"); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={premium ? "뽑공 Plus 사용중" : "멤버십 알아보기"}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, marginLeft: 10, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: premium ? "#ffd272" : c.line2, backgroundColor: premium ? "#ffd272" : "#ffffff", opacity: pressed ? 0.75 : 1 })}>
          <Icon name="crown" size={17} />
          <T size={13} weight="bold" style={{ color: "#3a2a08" }}>{premium ? "뽑공 Plus 사용중" : "멤버십 알아보기"}</T>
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
      <ShopTiles>
        <ShopTile to="/items" title="아이템 상점" art={<Icon name="chest" size={SHOP_ART} />} />
        <ShopTile to="/profile-shop" title="프로필 상점" art={<ProfileArt />} />
        <ShopTile to="/cosmetics" title="꾸미기 상점" art={<ThemeArt />} />
      </ShopTiles>
    </Screen>
  );
}
