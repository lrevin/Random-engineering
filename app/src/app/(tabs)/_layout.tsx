import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GearTarget } from "@/components/GearFly";
import { FONT } from "@/components/ui";
import { screenBg, useColors } from "@/theme";

export default function TabLayout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 8);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.paper, borderTopWidth: 0, elevation: 0, height: 64 + bottomPadding, paddingTop: 6, paddingBottom: bottomPadding },
        tabBarLabelStyle: { fontFamily: FONT.medium, fontSize: 12, lineHeight: 20, includeFontPadding: false },
        // 아래 탭 글자는 휴대폰 글자 크기를 따르지 않음 (크게 하면 탭 칸을 넘쳐서 잘림)
        tabBarAllowFontScaling: false,
        sceneStyle: { ...screenBg(c) },
      }}
    >
      <Tabs.Screen name="home" options={{ title: "공부", tabBarIcon: ({ color, size }) => <Ionicons name="dice-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="friends" options={{ title: "친구", tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" color={color} size={size} /> }} />
      <Tabs.Screen name="arena" options={{ title: "콘텐츠", tabBarIcon: ({ color, size }) => <Ionicons name="game-controller-outline" color={color} size={size} /> }} />
      {/* 상점 아이콘 = 받은 톱니바퀴가 날아 들어가는 곳 (하나 도착할 때마다 통 튐) */}
      <Tabs.Screen name="shop" options={{ title: "상점", tabBarIcon: ({ color, size }) => <GearTarget><Ionicons name="storefront-outline" color={color} size={size} /></GearTarget> }} />
      <Tabs.Screen name="settings" options={{ title: "설정", tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" color={color} size={size} /> }} />
    </Tabs>
  );
}
