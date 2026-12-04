import { router } from "expo-router";
import { showPremiumOnly } from "@/components/PremiumNotice";
import { useEffect, useState } from "react";
import { useColorScheme, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ThemePreviewMini } from "@/components/ThemePreview";
import { ShopFrame } from "@/components/ShopHeader";
import { Btn, Row, Screen, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { FREE_PREVIEW } from "@/lib/free-preview";
import { addTheme, applyTheme, THEMES, useThemes, type ThemeDef } from "@/lib/skins";
import { radius, shadow, useColors } from "@/theme";
import { paletteFor } from "@/themes";

/** 프리미엄 전용 표시에 쓰는 홀로그램 그라데이션 (프리즘 오팔 강조색과 같음) */
const PREMIUM_SHEEN = "linear-gradient(115deg, #ff5fa2 0%, #a14cf5 42%, #5b6ff7 78%, #3f9bf5 100%)";
/** 오답 보스전 전용 테마 테두리: 불꽃 코로나 */
const BOSS_SHEEN = "linear-gradient(120deg, #ffb35c 0%, #ff4d5e 45%, #9b1b6a 100%)";

/** 테마: 앱 전체 색을 바꾸는 테마 사기 · 바꾸기 (칭호는 titles.tsx) */
export default function Skins() {
  const { mode, walletNotice, refreshWallet, purchaseItem, equipCosmetic, gears, spendGears } = useApp();
  const c = useColors();
  const scheme = useColorScheme();
  const { owned, active, premium } = useThemes();
  const [notice, setNotice] = useState("");
  useEffect(() => { if (mode === "user") void refreshWallet().catch(() => {}); }, [mode, refreshWallet]);

  const buy = async (t: ThemeDef) => {
    if (owned.includes(t.id)) return;
    if (mode === "user") { if (!await purchaseItem("skin:" + t.id)) return; }
    else { if (!await spendGears(t.price)) return; addTheme(t.id); }
    setNotice(`${t.name} 테마를 사서 바로 적용했어요`);
  };
  const use = async (t: ThemeDef) => {
    if (t.premium && !premium) { showPremiumOnly(); return; }
    if (mode === "user" && !FREE_PREVIEW) { if (!await equipCosmetic("skin", t.id)) return; } else applyTheme(t.id);
    setNotice(`${t.name} 테마로 바꿨어요`);
  };

  /** 정사각형 테마 칸: 미리 보기 + 이름 + 버튼 하나 (한 줄에 두 개) */
  const card = (t: ThemeDef) => {
    const p = paletteFor(t.id, scheme);
    const has = t.premium ? premium : owned.includes(t.id);
    const on = active.id === t.id;
    const short = gears < t.price;
    const action = on ? null
      : has ? <Btn title="사용" size="sm" variant="primary" onPress={() => use(t)} />
      : t.boss ? <Btn title="보스전" size="sm" variant="primary" icon={<Icon name="swords" size={16} />} onPress={() => router.push("/boss")} />
      : t.premium ? <Btn title="뽑공 Plus" size="sm" variant="premium" icon={<Icon name="crown" size={16} />} onPress={() => router.push("/shop")} />
      : <Btn title={`${t.price}`} size="sm" variant="accent" icon={<Icon name="gear" size={16} />} onPress={() => buy(t)} disabled={short} />;
    const body = (
      <View style={{
        flex: 1, gap: 8, padding: 8, borderRadius: radius.lg, borderWidth: 2,
        borderColor: on ? c.accent : c.line, borderBottomWidth: 5, borderBottomColor: on ? c.accentDeep : c.paperEdge,
        backgroundColor: c.paper, ...(t.boss || t.premium ? null : shadow(c, 1)),
      }}>
        <ThemePreviewMini p={p} />
        <T size={15} weight="bold" center numberOfLines={1} adjustsFontSizeToFit>{t.name}</T>
        {/* 버튼 자리는 모든 칸이 같은 높이 (미리 보기 크기가 칸마다 달라지지 않게) */}
        <View style={{ height: 46, justifyContent: "center" }}>
          {action ?? (
            <View style={{ height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.chip }}>
              <T size={13} color="success" weight="semibold">사용 중</T>
            </View>
          )}
        </View>
      </View>
    );
    // 프리미엄 · 보스전 전용 테마는 빛나는 테두리로 감쌈
    const sheen = t.boss ? BOSS_SHEEN : t.premium ? PREMIUM_SHEEN : null;
    return (
      <View key={t.id} style={{
        // 테두리 빛이 없는 칸도 같은 여백(3)을 둬서 모든 칸 안쪽 크기를 맞춤
        width: "48%", aspectRatio: 1, borderRadius: radius.lg + 3, padding: 3, ...(sheen ? shadow(c, 2) : null),
        ...(sheen ? { backgroundColor: t.boss ? "#b81f3a" : "#7b3ff2", experimental_backgroundImage: sheen } : null),
      }}>
        {body}
      </View>
    );
  };
  const grid = (list: ThemeDef[]) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>{list.map(card)}</View>
  );

  return (
    <Screen>
      <ShopFrame title="테마" gears={gears}>
      {(walletNotice || notice) ? <T size={14} color="success" weight="semibold" center>{walletNotice || notice}</T> : null}

      {/* 프리미엄 · 보스전 전용 테마를 맨 위에 한 줄로 */}
      <Row gap={6}><Icon name="crown" size={20} /><T size={16} weight="bold">특별 테마</T></Row>
      {grid(THEMES.filter((t) => t.premium || t.boss))}
      <Row gap={6} style={{ marginTop: 4 }}><Icon name="gear" size={20} /><T size={16} weight="bold">톱니바퀴 테마</T></Row>
      {grid(THEMES.filter((t) => !t.premium && !t.boss))}

      </ShopFrame>
    </Screen>
  );
}
