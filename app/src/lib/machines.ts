/**
 * 뽑기 기계 · 뽑기 배경: 홈에서 주제를 뽑는 기계의 생김새 (슬롯머신 · 쿠지 뽑기 · 캡슐 뽑기 · 사탕 뽑기 …)와 그 뒤 배경 그림
 * - 슬롯머신은 처음부터 가짐, 나머지는 꾸미기 상점 '뽑기 기계 변경'에서 톱니바퀴로 삼
 * - 둘러보기는 이 휴대폰에, 회원은 서버(member_cosmetics 'skin' 칸, 장착 없이 보관 · 상품 id "skin:mc-<기계>" · "skin:st-<배경>")에 기록
 * - 고른 기계는 이 휴대폰에 저장 (프로필 그림과 같은 방식)
 * - 기계 색은 앱 테마를 따름: components/machines/colors.ts (테마별 색 표)
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { FREE_PREVIEW } from "./free-preview";
import { LOCAL_KEYS } from "./local-data";

export type MachineId = "slot" | "mc-kuji" | "mc-capsule" | "mc-candy";

export interface MachineDef {
  id: MachineId;
  name: string;
  desc: string;
  /** 톱니바퀴 가격 (0 = 처음부터 가짐). 서버 api/mysql/purchase-policy.mjs COSMETICS와 같아야 함 */
  price: number;
}

export const MACHINES: MachineDef[] = [
  { id: "slot", name: "슬롯머신", desc: "레버를 당기면 릴이 돌아가는 기본 뽑기 기계", price: 0 },
  { id: "mc-kuji", name: "쿠지 뽑기", desc: "상자 구멍에서 종이 쪽지를 쏙 뽑는 뽑기 상자", price: 800 },
  { id: "mc-capsule", name: "캡슐 뽑기", desc: "손잡이를 돌리면 캡슐이 데구루루 굴러 나오는 뽑기 기계", price: 1000 },
  { id: "mc-candy", name: "사탕 뽑기", desc: "유리 구슬 안 알사탕이 손잡이를 돌리면 톡 떨어지는 기계", price: 1000 },
];

// ───────── 뽑기 배경: 홈의 뽑기 기계 뒤에 깔리는 그림 (기계는 그림 속 바닥 위에 섬) ─────────
export type StageId = "none" | "st-workshop" | "st-map" | "st-arcade" | "st-plantlab" | "st-moon" | "st-retro" | "st-pottery" | "st-observatory" | "st-forest";

export interface StageDef {
  id: StageId;
  name: string;
  desc: string;
  /** 톱니바퀴 가격 (0 = 처음부터 가짐). 서버 api/mysql/purchase-policy.mjs COSMETICS와 같아야 함 */
  price: number;
}

/** TODO 가격 미정: 정해지면 배경별로 바꾸고 서버 api/mysql/purchase-policy.mjs도 같이 */
const STAGE_PRICE = 1500;

export const STAGES: StageDef[] = [
  { id: "none", name: "기본", desc: "배경 없이 앱 테마 바탕 위에 기계만", price: 0 },
  { id: "st-workshop", name: "공학 작업대", desc: "화분과 공구가 걸린 작업대 벽 앞", price: STAGE_PRICE },
  { id: "st-map", name: "탐험 지도", desc: "바다와 섬이 펼쳐진 종이 지도 속 모래톱 위", price: STAGE_PRICE },
  { id: "st-arcade", name: "미니 아케이드", desc: "금빛 조명이 켜진 아치 아래 둥근 무대 위", price: STAGE_PRICE },
  { id: "st-plantlab", name: "식물 연구실", desc: "덩굴 온실 틀과 표본 유리병 사이", price: STAGE_PRICE },
  { id: "st-moon", name: "달 기지", desc: "지구가 보이는 달 표면 위", price: STAGE_PRICE },
  { id: "st-retro", name: "레트로 컴퓨터실", desc: "옛날 컴퓨터와 게시판이 있는 방", price: STAGE_PRICE },
  { id: "st-pottery", name: "도자기 공방", desc: "항아리와 그릇이 놓인 공방", price: STAGE_PRICE },
  { id: "st-observatory", name: "야간 천문대", desc: "망원경과 난간이 있는 밤 전망대", price: STAGE_PRICE },
  { id: "st-forest", name: "숲속 종이극장", desc: "종이로 오린 나무가 둘러싼 숲 무대", price: STAGE_PRICE },
];

/** 유료 기계 · 배경 가격 (서버 상품 표와 맞추는 시험에서 씀) */
export const MACHINE_PRICES: Record<string, number> = Object.fromEntries(
  [...MACHINES, ...STAGES].filter((m) => m.price > 0).map((m) => [m.id, m.price]),
);

export const machineById = (id: string) => MACHINES.find((m) => m.id === id) ?? MACHINES[0];
export const stageById = (id: string) => STAGES.find((m) => m.id === id) ?? STAGES[0];
const isStage = (x: unknown): x is StageId => typeof x === "string" && STAGES.some((m) => m.id === x);
const isMachine = (x: unknown): x is MachineId => typeof x === "string" && MACHINES.some((m) => m.id === x);
/** 톱니바퀴로 사는 기계 · 배경 */
type PaidId = MachineId | StageId;
const isPaid = (x: unknown): x is PaidId => typeof x === "string" && Object.hasOwn(MACHINE_PRICES, x);

interface MachineState {
  /** 고른 기계 */
  active: MachineId;
  /** 고른 배경 */
  stage: StageId;
  /** 둘러보기에서 산 기계 · 배경 */
  owned: PaidId[];
}
const DEFAULT: MachineState = { active: "slot", stage: "none", owned: [] };
const KEY = LOCAL_KEYS.machine.key;

let state: MachineState = DEFAULT;
/** 회원이 서버에서 산 기계 · 배경 (지갑을 읽을 때마다 바뀜) */
let serverOwned: PaidId[] = [];
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

/** 쓸 수 있는지: 무료이거나 샀거나 */
export const hasMachine = (id: PaidId) => FREE_PREVIEW || !isPaid(id) || state.owned.includes(id) || serverOwned.includes(id);

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((raw) => {
      const s = raw ? (JSON.parse(raw) as Partial<MachineState>) : null;
      if (!s) return;
      state = {
        owned: (Array.isArray(s.owned) ? s.owned : []).filter(isPaid),
        // 회원이 산 기계는 서버를 읽기 전엔 모를 수 있어 고른 것은 그대로 둠 (보여 줄 때 소유를 다시 확인)
        active: isMachine(s.active) ? s.active : "slot",
        stage: isStage(s.stage) ? s.stage : "none",
      };
      emit();
    })
    .catch(() => {});
}

function save(next: MachineState) {
  state = next;
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
}

let snapCache = { active: "slot" as MachineId, stage: "none" as StageId, owned: [] as PaidId[] };
const subscribe = (f: () => void) => { load(); listeners.add(f); return () => { listeners.delete(f); }; };
const snap = () => {
  const owned = FREE_PREVIEW ? Object.keys(MACHINE_PRICES) as PaidId[] : [...new Set([...state.owned, ...serverOwned])];
  // 고른 기계를 더 이상 가지고 있지 않으면 슬롯머신으로
  const active = hasMachine(state.active) ? state.active : "slot";
  const stage = hasMachine(state.stage) ? state.stage : "none";
  if (snapCache.active !== active || snapCache.stage !== stage || snapCache.owned.join() !== owned.join()) snapCache = { active, stage, owned };
  return snapCache;
};

/** 고른 기계 · 배경과 가진 유료 기계 · 배경 */
export function useMachines() {
  return useSyncExternalStore(subscribe, snap, snap);
}

/** 기계 바꾸기 (가진 것만) */
export function setMachine(id: MachineId) {
  if (hasMachine(id)) save({ ...state, active: id });
}

/** 배경 바꾸기 (가진 것만) */
export function setStage(id: StageId) {
  if (hasMachine(id)) save({ ...state, stage: id });
}

/** 둘러보기에서 톱니바퀴로 산 기계 · 배경 기록 (바로 바꿔 씀) */
export function addOwnedMachine(id: PaidId) {
  if (!isPaid(id)) return;
  const owned = [...new Set([...state.owned, id])];
  save(isStage(id) ? { ...state, owned, stage: id } : { ...state, owned, active: id as MachineId });
}

/** 회원 지갑을 읽었을 때: 서버 'skin' 칸에 있는 기계 */
export function applyServerMachines(ownedSkins: string[]) {
  const next = ownedSkins.filter(isPaid);
  if (next.join() === serverOwned.join()) return;
  serverOwned = next;
  emit();
}

/** 둘러보기 데이터 지우기 등 */
export function resetMachines() {
  serverOwned = [];
  save(DEFAULT);
}
