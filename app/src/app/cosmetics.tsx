import { View } from "react-native";
import { MachinePreview } from "@/components/machines/DrawMachine";
import { StagePicture } from "@/components/machines/Stage";
import { SHOP_ART as ART, ThemeArt } from "@/components/ShopArt";
import { ShopFrame } from "@/components/ShopHeader";
import { ShopTile, ShopTiles } from "@/components/ShopTile";
import { Screen } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useMachines } from "@/lib/machines";
import { radius, useColors } from "@/theme";

/** 꾸미기 상점: 테마 · 뽑기 기계 · 뽑기 배경 */
export default function Cosmetics() {
  const { gears } = useApp();
  const c = useColors();
  const machines = useMachines();
  return (
    <Screen>
      <ShopFrame title="꾸미기 상점" gears={gears}>
        <ShopTiles>
          <ShopTile to="/skins" title="테마" art={<ThemeArt />} />
          <ShopTile to="/machines" title="뽑기 머신" art={
            <View style={{ width: ART, height: ART, borderRadius: radius.md, backgroundColor: c.chip, padding: 6, paddingBottom: 3 }}>
              <MachinePreview id={machines.active} />
            </View>
          } />
          <ShopTile to="/stages" title="배경화면" art={
            <View style={{ width: ART, height: ART, borderRadius: radius.md, backgroundColor: c.chip, overflow: "hidden" }}>
              <StagePicture stage={machines.stage} />
            </View>
          } />
        </ShopTiles>
      </ShopFrame>
    </Screen>
  );
}
