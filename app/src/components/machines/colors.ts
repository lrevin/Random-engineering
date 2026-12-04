import { useThemes } from "@/lib/skins";

/**
 * 뽑기 기계 색: 새 뽑기 기계(쿠지 · 캡슐 · 사탕)는 그림 파일 대신 코드로 그리고, 색은 전부 이 표에서만 가져옴.
 * 테마를 하나 더 칠하려면 MACHINE_COLORS에 그 테마 id로 한 벌만 더 넣으면 됨 (기계 코드는 손대지 않음).
 * 표에 없는 테마는 베이직(클래식) 색으로 그림.
 * (슬롯머신은 테마별 그림 파일: components/Slot.tsx SLOT_SKINS)
 */
export interface MachineColors {
  /** 몸통 (밝은 면 · 기본 · 그늘) */
  bodyLight: string; body: string; bodyDeep: string;
  /** 포인트 색 (뚜껑 · 손잡이 · 리본) */
  accentLight: string; accent: string; accentDeep: string;
  /** 금속 장식 (테두리 · 나사 · 손잡이 판) */
  trimLight: string; trim: string; trimDeep: string;
  /** 주제가 보이는 창 (크림색 판)과 그 테두리 */
  window: string; windowEdge: string;
  /** 유리 (캡슐 · 사탕 기계) */
  glass: string; glassEdge: string;
  /** 종이 쪽지 (쿠지) */
  paper: string; paperLine: string;
  /** 배출구 · 구멍 안쪽 */
  hole: string;
  /** 캡슐 · 사탕 색 (여러 개를 돌아가며 씀) */
  prizes: string[];
}

const BASIC: MachineColors = {
  bodyLight: "#4a5fa3", body: "#2c3d75", bodyDeep: "#1b2650",
  accentLight: "#f2766b", accent: "#e0453a", accentDeep: "#a82a22",
  trimLight: "#f6dca0", trim: "#d9a84e", trimDeep: "#9c7128",
  window: "#f8efdf", windowEdge: "#d6bf98",
  glass: "#e6f1f8", glassEdge: "#a9c3d6",
  paper: "#fffaf0", paperLine: "#e3d3b5",
  hole: "#141a33",
  prizes: ["#e0453a", "#f2b33d", "#3d8bdf", "#4cae6b", "#a05bd1", "#f07aa8"],
};

/** 테마 id → 기계 색. 지금은 베이직 한 벌 (다른 테마 색은 여기에 추가) */
export const MACHINE_COLORS: Record<string, MachineColors> = {
  classic: BASIC,
};

export const machineColorsFor = (themeId: string) => MACHINE_COLORS[themeId] ?? BASIC;

/** 지금 테마의 기계 색 */
export function useMachineColors() {
  const { active } = useThemes();
  return machineColorsFor(active.id);
}
