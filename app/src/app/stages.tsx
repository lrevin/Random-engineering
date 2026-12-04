import { useEffect, useState } from "react";
import { View } from "react-native";
import { Icon } from "@/components/Icon";
import { MachinePreview } from "@/components/machines/DrawMachine";
import { MachineStage } from "@/components/machines/Stage";
import { ShopFrame } from "@/components/ShopHeader";
import { Btn, Screen, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { addOwnedMachine, setStage, STAGES, useMachines, type StageDef } from "@/lib/machines";
import { radius, shadow, useColors } from "@/theme";

/** 꾸미기 상점 › 뽑기 배경 바꾸기: 홈의 뽑기 기계 뒤에 까는 배경 그림을 사고 바꿈 (미리 보기에는 지금 쓰는 기계를 세워 보여 줌) */
export default function Stages() {
  const { mode, walletNotice, refreshWallet, purchaseItem, gears, spendGears } = useApp();
  const c = useColors();
  const { active: machine, stage: active, owned } = useMachines();
  const [notice, setNotice] = useState("");
  useEffect(() => { if (mode === "user") void refreshWallet().catch(() => {}); }, [mode, refreshWallet]);

  const has = (m: StageDef) => m.price === 0 || owned.includes(m.id);
  const buy = async (m: StageDef) => {
    if (has(m)) return;
    if (mode === "user") { if (!await purchaseItem("skin:" + m.id)) return; setStage(m.id); }
    else { if (!await spendGears(m.price)) return; addOwnedMachine(m.id); }
    setNotice(`${m.name} 배경을 사서 바로 바꿨어요`);
  };
  const use = (m: StageDef) => { setStage(m.id); setNotice(`${m.name} 배경으로 바꿨어요`); };

  /** 칸: 배경 위에 지금 기계를 세운 미리 보기 + 이름 + 버튼 하나 (한 줄에 두 개) */
  const card = (m: StageDef) => {
    const on = active === m.id;
    const action = on ? null
      : has(m) ? <Btn title="사용" size="sm" variant="primary" onPress={() => use(m)} />
      : <Btn title={`${m.price}`} size="sm" variant="accent" icon={<Icon name="gear" size={16} />} onPress={() => buy(m)} disabled={gears < m.price} />;
    return (
      <View key={m.id} style={{ width: "48%", aspectRatio: 0.82, padding: 3 }}>
        <View style={{
          flex: 1, gap: 6, padding: 8, borderRadius: radius.lg, borderWidth: 2,
          borderColor: on ? c.accent : c.line, borderBottomWidth: 5, borderBottomColor: on ? c.accentDeep : c.paperEdge,
          backgroundColor: c.paper, ...shadow(c, 1),
        }}>
          <View style={{ flex: 1, minHeight: 0, borderRadius: radius.md, backgroundColor: c.chip, overflow: "hidden" }}>
            <MachineStage stage={m.id} inset><MachinePreview id={machine} /></MachineStage>
          </View>
          <T size={15} weight="bold" center numberOfLines={1} adjustsFontSizeToFit>{m.name}</T>
          {/* 버튼 자리는 모든 칸이 같은 높이 */}
          <View style={{ height: 46, justifyContent: "center" }}>
            {action ?? (
              <View style={{ height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.chip }}>
                <T size={13} color="success" weight="semibold">사용 중</T>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <Screen>
      <ShopFrame title="뽑기 배경 바꾸기" gears={gears}>
        {(walletNotice || notice) ? <T size={14} color="success" weight="semibold" center>{walletNotice || notice}</T> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>{STAGES.map(card)}</View>
      </ShopFrame>
    </Screen>
  );
}
