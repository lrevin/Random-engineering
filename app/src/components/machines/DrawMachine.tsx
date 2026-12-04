import type { ComponentProps } from "react";
import { useMachines, type MachineId } from "@/lib/machines";
import { Slot, SlotPreview } from "../Slot";
import { PpopMachine, type PpopKind } from "./PpopMachine";

/** 그림 뽑기 기계 (슬롯머신은 테마별 그림 파일이라 따로) */
const KINDS: Partial<Record<MachineId, PpopKind>> = {
  "mc-kuji": "kuji",
  "mc-capsule": "capsule",
  "mc-candy": "candy",
};

/** 릴(SlotReel) 대신 기계 스스로 뽑는 연출을 하는지 (슬롯머신이 아닌 기계) */
export const usesOwnReveal = (id: MachineId) => !!KINDS[id];

/**
 * 홈의 뽑기 기계: 꾸미기 상점에서 고른 기계를 그림. 받는 값은 슬롯머신과 같고,
 * 슬롯머신이 아닌 기계는 onLand(결과 카드가 나타나는 순간 주제를 정함) · revealed(뽑은 주제가 있음)를 추가로 받음.
 */
export function DrawMachine({ onLand, revealed, ...props }: ComponentProps<typeof Slot> & { onLand?: () => void; revealed?: boolean }) {
  const { active } = useMachines();
  const kind = KINDS[active];
  if (!kind) return <Slot {...props} />;
  const { children, onPull, disabled, onWindowHeight, pullRef } = props;
  return (
    <PpopMachine key={kind} kind={kind} revealed={revealed} disabled={disabled} onPull={onPull} onLand={onLand} onWindowHeight={onWindowHeight} pullRef={pullRef}>
      {children}
    </PpopMachine>
  );
}

/** 상점 미리 보기: 기계 생김새만 */
export function MachinePreview({ id }: { id: MachineId }) {
  const kind = KINDS[id];
  return kind ? <PpopMachine kind={kind} preview /> : <SlotPreview />;
}
