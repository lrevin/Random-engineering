import { useState, type ReactNode } from "react";
import { Image, useWindowDimensions, View } from "react-native";
import Svg, { ClipPath, Defs, G, Image as SvgImage, LinearGradient, Mask, Rect, Stop } from "react-native-svg";
import { useMachines, type StageId } from "@/lib/machines";

/**
 * 뽑기 배경 그림 (1095×1218, 벽 · 하늘 자리는 투명: 앱 바탕색이 비침)
 * floor = 기계 발이 닿는 바닥 높이 (그림 위에서부터의 비율)
 * zoom = 화면 너비보다 얼마나 크게 (양옆이 조금 잘림) · tall = 위쪽을 채우려고 세로로 늘려도 되는 정도
 */
const ART_RATIO = 1218 / 1095;
const STAGE_ART: Record<Exclude<StageId, "none">, { img: number; floor: number; zoom: number; tall: number }> = {
  "st-workshop": { img: require("../../../assets/stage/workshop.webp"), floor: 0.85, zoom: 1.08, tall: 1.32 },
  "st-map": { img: require("../../../assets/stage/map.webp"), floor: 0.79, zoom: 1.12, tall: 1.1 },
  "st-arcade": { img: require("../../../assets/stage/arcade.webp"), floor: 0.86, zoom: 1, tall: 1.4 },
  "st-plantlab": { img: require("../../../assets/stage/plantlab.webp"), floor: 0.8, zoom: 1.1, tall: 1.32 },
  "st-moon": { img: require("../../../assets/stage/moon.webp"), floor: 0.82, zoom: 1, tall: 1.08 },
  "st-retro": { img: require("../../../assets/stage/retro.webp"), floor: 0.86, zoom: 1.08, tall: 1.32 },
  "st-pottery": { img: require("../../../assets/stage/pottery.webp"), floor: 0.85, zoom: 1.08, tall: 1.32 },
  "st-observatory": { img: require("../../../assets/stage/observatory.webp"), floor: 0.82, zoom: 1, tall: 1.1 },
  "st-forest": { img: require("../../../assets/stage/forest.webp"), floor: 0.82, zoom: 1.08, tall: 1.1 },
};

/** 배경 그림만 (기계 없이, 칸을 가득 채움). 배경을 안 골랐으면 탐험 지도를 견본으로 */
export function StagePicture({ stage }: { stage: StageId }) {
  return <Image source={STAGE_ART[stage === "none" ? "st-map" : stage].img} resizeMode="cover" style={{ width: "100%", height: "100%" }} />;
}

/** 기계 칸 크기 (뽑기 자리 대비) */
const MACHINE_W = 0.88;
const MACHINE_H = 0.66;
/** 배경이 있을 때 바닥이 오는 높이 (뽑기 자리 위에서부터의 비율) */
const FLOOR_AT = 0.9;
/** 그림 윗가장자리를 앱 바탕색으로 부드럽게 이어 주는 높이 */
const FADE = 22;

/**
 * 뽑기 기계 자리: 기계는 늘 이 칸 안에만 그려짐 (기계 외형을 바꿔도 다른 화면 요소를 밀어내지 않게).
 * 뽑기 배경을 골랐으면 area만큼(홈: 위 버튼 뒤 ~ 탭 바) 그림을 가득 깔고, 기계를 그림 속 바닥 위에 세움.
 */
export function MachineStage({ children, stage: forced, inset, area }: {
  children: ReactNode;
  /** 상점 미리 보기: 이 배경으로 보여 줌 (고른 배경 대신) */
  stage?: StageId;
  /** 화면 가로 끝까지 넓히지 않고 칸 안에만 그림 (상점 미리 보기) */
  inset?: boolean;
  /** 배경을 깔 자리: 이 칸 위로 얼마나(above), 전체 높이(height). 없으면 이 칸만큼 */
  area?: { above: number; height: number };
}) {
  const { stage: chosen } = useMachines();
  const stage = forced ?? chosen;
  const { width: winW } = useWindowDimensions();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const art = stage === "none" ? null : STAGE_ART[stage];
  const mw = Math.round(box.w * MACHINE_W);

  let content: ReactNode = null;
  if (box.h > 0 && !art) {
    content = (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <View style={{ width: mw, height: Math.round(box.h * MACHINE_H) }}>{children}</View>
      </View>
    );
  } else if (box.h > 0 && art) {
    const bleed = inset ? 0 : Math.max(0, (winW - box.w) / 2);
    const w = box.w + bleed * 2;
    const above = area?.above ?? 0;
    const h = Math.max(area?.height ?? 0, above + box.h);
    const floorY = Math.round(box.h * FLOOR_AT);
    const mh = Math.min(Math.round(box.h * MACHINE_H), floorY);
    // 바닥 선을 기준으로 위 · 아래를 나눠 그림: 위는 천장이 잘리지 않게 높이를 맞추고, 아래는 바닥이 칸 끝까지 오게 늘림
    const foot = above + floorY;
    const dw = w * art.zoom, dh = dw * ART_RATIO;
    const up = Math.min(Math.max(foot, art.floor * dh * 0.85), art.floor * dh * art.tall);
    const low = Math.max(h - foot, (1 - art.floor) * dh);
    const upH = up / art.floor, lowH = low / (1 - art.floor);
    const top = foot - up, x = (w - dw) / 2;
    const fadeTop = Math.max(0, top) / h;
    content = (
      <>
        {/* 그림 윗가장자리는 바탕색을 덮어 칠하지 않고 그림 자체를 투명하게 흐림(마스크): 테마 바탕이 그라데이션이어도 띠가 안 생김 */}
        <Svg pointerEvents="none" width={w} height={h} style={{ position: "absolute", left: -bleed, top: -above }}>
          <Defs>
            <LinearGradient id="stage-fade" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={h}>
              <Stop offset={fadeTop} stopColor="#fff" stopOpacity={0} />
              <Stop offset={fadeTop + FADE / h} stopColor="#fff" stopOpacity={1} />
            </LinearGradient>
            <Mask id="stage-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
              <Rect x={0} y={0} width={w} height={h} fill="url(#stage-fade)" />
            </Mask>
            <ClipPath id="stage-up"><Rect x={0} y={0} width={w} height={foot} /></ClipPath>
            {/* 이음매에 틈이 안 보이게 1만큼 겹침 */}
            <ClipPath id="stage-low"><Rect x={0} y={foot - 1} width={w} height={h - foot + 1} /></ClipPath>
          </Defs>
          <G mask="url(#stage-mask)">
            <G clipPath="url(#stage-low)"><SvgImage href={art.img} x={x} y={foot - art.floor * lowH} width={dw} height={lowH} preserveAspectRatio="none" /></G>
            <G clipPath="url(#stage-up)"><SvgImage href={art.img} x={x} y={top} width={dw} height={upH} preserveAspectRatio="none" /></G>
          </G>
        </Svg>
        <View style={{ position: "absolute", left: (box.w - mw) / 2, top: floorY - mh, width: mw, height: mh }}>{children}</View>
      </>
    );
  }
  return (
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {content}
    </View>
  );
}
