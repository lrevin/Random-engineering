import { useState, type ReactNode } from "react";
import { Image, useWindowDimensions, View } from "react-native";
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, LinearGradient, Mask, RadialGradient, Rect, Stop } from "react-native-svg";
import { useMachines, type MachineId, type StageId } from "@/lib/machines";

/**
 * 뽑기 배경 그림 (1095×1218, 벽 · 하늘 자리는 투명: 앱 바탕색이 비침). 가운데 발판 위에 기계가 서고, 맨 아래 앞면에 버튼이 놓임
 * 그림 좌표: cx = 발판 가운데 · foot = 기계 발이 닿는 높이(발판 윗면 앞쪽) · front = 앞면이 시작되는 높이 · pad = 발판 너비
 * under = 그림 꼭대기가 위쪽 카드 뒤로 들어가는 길이. 꼭대기 구조물이 다 보여야 하는 그림은 작게 (음수 = 카드 아래로 띄움), 필요하면 세로로 조금 줄임
 * zoom = 화면 너비보다 얼마나 크게 · tall = 천장 · 선반이 위쪽 카드 뒤까지 닿게 세로로 늘려도 되는 정도
 */
const ART_W = 1095, ART_H = 1218;
interface StageArt { img: number; cx: number; foot: number; front: number; pad: number; zoom: number; tall: number; under?: number }
const STAGE_ART: Record<Exclude<StageId, "none">, StageArt> = {
  "st-workshop": { img: require("../../../assets/stage/workshop.webp"), cx: 547, foot: 928, front: 1068, pad: 703, zoom: 1.08, tall: 1.25 },
  "st-map": { img: require("../../../assets/stage/map.webp"), cx: 538, foot: 932, front: 1052, pad: 740, zoom: 1.05, tall: 1 },
  "st-arcade": { img: require("../../../assets/stage/arcade.webp"), cx: 542, foot: 930, front: 1063, pad: 694, zoom: 1.04, tall: 1.12, under: -6 },
  "st-plantlab": { img: require("../../../assets/stage/plantlab.webp"), cx: 547, foot: 930, front: 1050, pad: 703, zoom: 1.08, tall: 1.25, under: 6 },
  "st-moon": { img: require("../../../assets/stage/moon.webp"), cx: 538, foot: 932, front: 1050, pad: 738, zoom: 1.05, tall: 1 },
  "st-retro": { img: require("../../../assets/stage/retro.webp"), cx: 530, foot: 928, front: 1050, pad: 706, zoom: 1.08, tall: 1.25 },
  "st-pottery": { img: require("../../../assets/stage/pottery.webp"), cx: 530, foot: 934, front: 1060, pad: 695, zoom: 1.08, tall: 1.25 },
  "st-observatory": { img: require("../../../assets/stage/observatory.webp"), cx: 545, foot: 934, front: 1066, pad: 741, zoom: 1.04, tall: 1 },
  "st-forest": { img: require("../../../assets/stage/forest.webp"), cx: 530, foot: 926, front: 1053, pad: 680, zoom: 1.05, tall: 1.05 },
};

/** 기계마다: gap = 그림 아래 빈 자리(발이 발판에 딱 닿게 그만큼 내림) · half = 바닥 그림자 반너비 (둘 다 기계 높이 대비) */
const MACHINE_FOOT: Record<MachineId, { gap: number; half: number }> = {
  slot: { gap: 0.017, half: 0.4 },
  "mc-kuji": { gap: 0.024, half: 0.35 },
  "mc-capsule": { gap: 0.024, half: 0.35 },
  "mc-candy": { gap: 0.024, half: 0.28 },
};

/** 배경 그림만 (기계 없이, 칸을 가득 채움). 배경을 안 골랐으면 탐험 지도를 견본으로 */
export function StagePicture({ stage }: { stage: StageId }) {
  return <Image source={STAGE_ART[stage === "none" ? "st-map" : stage].img} resizeMode="cover" style={{ width: "100%", height: "100%" }} />;
}

/** 기계 칸 크기 (뽑기 자리 대비) */
const MACHINE_W = 0.88;
const MACHINE_H = 0.66;
/** 배경이 있을 때 기계 높이 (발판 너비 대비) */
const MACHINE_ON_PAD = 1.06;
/** 그림 윗가장자리를 앱 바탕색으로 부드럽게 이어 주는 높이 */
const FADE = 22;
/** 홈에서 위쪽 카드와 뽑기 자리 사이 간격 */
const CARD_GAP = 14;

/**
 * 뽑기 기계 자리: 기계는 늘 이 칸 안에만 그려짐 (기계 외형을 바꿔도 다른 화면 요소를 밀어내지 않게).
 * 뽑기 배경을 골랐으면 area만큼(홈: 위 버튼 뒤 ~ 탭 바) 그림을 깔고, 기계를 발판 위에 세우고, 그림 앞면을 뽑기 버튼 자리에 맞춤.
 */
export function MachineStage({ children, stage: forced, inset, area }: {
  children: ReactNode;
  /** 상점 미리 보기: 이 배경으로 보여 줌 (고른 배경 대신) */
  stage?: StageId;
  /** 화면 가로 끝까지 넓히지 않고 칸 안에만 그림 (상점 미리 보기) */
  inset?: boolean;
  /** 배경을 깔 자리: 이 칸 위로 얼마나(above), 전체 높이(height), 이 칸 바닥에서 얼마나 아래부터 버튼 자리인지(front). 없으면 이 칸만큼 */
  area?: { above: number; height: number; front: number };
}) {
  const { stage: chosen, active: machine } = useMachines();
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
    // 앞면이 시작되는 높이를 버튼 자리에 맞추고, 그 위는 비율대로(천장이 있으면 조금 늘려서), 앞면은 칸 끝까지 늘려 채움
    const front = above + (area ? box.h + area.front : box.h * 0.93);
    const k = (w * art.zoom) / ART_W, x = w / 2 - art.cx * k, dw = ART_W * k;
    const under = art.under ?? 26;
    const reach = front - Math.max(0, above - CARD_GAP - under);
    const ky = k * Math.min(art.tall, Math.max(art.under === undefined || !area ? 1 : 0.8, reach / (art.front * k)));
    const upH = ART_H * ky, top = front - art.front * ky;
    const lowH = ((h - front) / (ART_H - art.front)) * ART_H, lowTop = front - (art.front / ART_H) * lowH;
    const fade = Math.min(FADE, Math.max(1, under));
    const fadeTop = Math.max(0, top) / h;
    // 기계: 발판 너비에 맞춘 크기로, 발이 발판 윗면에 닿게
    const foot = front - (art.front - art.foot) * ky, footY = foot - above;
    const m = MACHINE_FOOT[machine];
    const mh = Math.round(Math.min(art.pad * k * MACHINE_ON_PAD, footY - 2));
    const padW = Math.min(w, mh * 1.05);
    content = (
      <>
        {/* 그림 윗가장자리는 바탕색을 덮어 칠하지 않고 그림 자체를 투명하게 흐림(마스크): 테마 바탕이 그라데이션이어도 띠가 안 생김 */}
        <Svg pointerEvents="none" width={w} height={h} style={{ position: "absolute", left: -bleed, top: -above }}>
          <Defs>
            <LinearGradient id="stage-fade" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={0} y2={h}>
              <Stop offset={fadeTop} stopColor="#fff" stopOpacity={0} />
              <Stop offset={fadeTop + fade / h} stopColor="#fff" stopOpacity={1} />
            </LinearGradient>
            <Mask id="stage-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
              <Rect x={0} y={0} width={w} height={h} fill="url(#stage-fade)" />
            </Mask>
            <RadialGradient id="stage-shadow" cx="50%" cy="50%" r="50%">
              <Stop offset={0} stopColor="#140a05" stopOpacity={0.5} />
              <Stop offset={0.65} stopColor="#140a05" stopOpacity={0.32} />
              <Stop offset={1} stopColor="#140a05" stopOpacity={0} />
            </RadialGradient>
            <ClipPath id="stage-up"><Rect x={0} y={0} width={w} height={front} /></ClipPath>
            {/* 이음매에 틈이 안 보이게 1만큼 겹침 */}
            <ClipPath id="stage-low"><Rect x={0} y={front - 1} width={w} height={h - front + 1} /></ClipPath>
          </Defs>
          <G mask="url(#stage-mask)">
            <G clipPath="url(#stage-low)"><SvgImage href={art.img} x={x} y={lowTop} width={dw} height={lowH} preserveAspectRatio="none" /></G>
            <G clipPath="url(#stage-up)"><SvgImage href={art.img} x={x} y={top} width={dw} height={upH} preserveAspectRatio="none" /></G>
          </G>
          {/* 발판에 닿는 자리의 그림자 */}
          <Ellipse cx={w / 2} cy={foot - 1} rx={m.half * mh * 1.12} ry={mh * 0.035} fill="url(#stage-shadow)" />
        </Svg>
        <View style={{ position: "absolute", left: (box.w - padW) / 2, top: footY - mh + m.gap * mh, width: padW, height: mh }}>{children}</View>
      </>
    );
  }
  return (
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {content}
    </View>
  );
}
