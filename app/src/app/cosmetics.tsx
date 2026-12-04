import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ShopFrame } from "@/components/ShopHeader";
import { Btn, Screen, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useProfileLook } from "@/lib/profile-look";
import { Avatar } from "@/components/ProfileLook";
import { MachinePreview } from "@/components/machines/DrawMachine";
import { useMachines } from "@/lib/machines";
import { MachineStage } from "@/components/machines/Stage";
import { radius, shadow, useColors } from "@/theme";

/** 정사각형 상점 칸: 미리 보기 + 상점 이름 버튼 (한 줄에 두 개, 아이템 상점과 같은 모양) */
function ShopTile({ art, title, to }: { art: ReactNode; title: string; to: Href }) {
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

/** 칸 묶음 제목 */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <T size={17} weight="bold">{title}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>{children}</View>
    </View>
  );
}

/** 꾸미기 상점: 프로필 상점(프로필 꾸미기 · 칭호)과 앱 꾸미기 상점(테마 · 뽑기 기계 · 뽑기 배경) */
export default function Cosmetics() {
  const { gears, prefs } = useApp();
  const look = useProfileLook();
  const c = useColors();
  const machines = useMachines();
  const ART = 76;
  return (
    <Screen>
      <ShopFrame title="꾸미기 상점" gears={gears}>
        <Section title="프로필 상점">
          <ShopTile to="/profile-edit" title="프로필"
            art={<View style={{ width: ART, height: ART, borderRadius: ART / 2, overflow: "hidden" }}><Avatar id={look.avatar} name={prefs.nickname || "나"} size={ART} /></View>} />
          <ShopTile to="/titles" title="칭호"
            art={<Icon name="medal" size={ART - 8} />} />
        </Section>

        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />

        <Section title="앱 꾸미기 상점">
          <ShopTile to="/skins" title="테마" art={
            // 지금 테마의 그라데이션 견본 (클래식은 단색)
            <View style={{ width: ART, height: ART, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: c.line2, flexDirection: "row" }}>
              {[{ backgroundColor: c.bg, ...(c.grad.bg ? { experimental_backgroundImage: c.grad.bg } : null) },
                { backgroundColor: c.slot, ...(c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null) },
                { backgroundColor: c.accent, ...(c.grad.accent ? { experimental_backgroundImage: c.grad.accent } : null) }].map((st, i) => <View key={i} style={{ flex: 1, ...st }} />)}
            </View>
          } />
          <ShopTile to="/machines" title="뽑기 머신" art={
            <View style={{ width: ART, height: ART, borderRadius: radius.md, backgroundColor: c.chip, padding: 6, paddingBottom: 3 }}>
              <MachinePreview id={machines.active} />
            </View>
          } />
          <ShopTile to="/stages" title="배경화면" art={
            <View style={{ width: ART, height: ART, borderRadius: radius.md, backgroundColor: c.chip, overflow: "hidden" }}>
              <MachineStage stage={machines.stage} inset><MachinePreview id={machines.active} /></MachineStage>
            </View>
          } />
        </Section>
      </ShopFrame>
    </Screen>
  );
}
