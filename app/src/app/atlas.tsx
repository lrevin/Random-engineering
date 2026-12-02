import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Image, Pressable, useWindowDimensions, View } from "react-native";
import Svg, { Defs, G, Line, Path, Pattern, Rect } from "react-native-svg";
import { DomainIcon, Icon } from "@/components/Icon";
import { Screen, T, tap } from "@/components/ui";
import { DOMAINS, TOPICS, type Domain } from "@/data";
import { ATLAS_REGIONS, ATLAS_VIEW } from "@/data/atlas-map";
import { useApp } from "@/lib/app-state";
import { radius, shadow, useColors } from "@/theme";

/** 분야 지도 그림 (바다 · 지형 · 테두리 포함, 1006×1677) */
const WORLD_IMG = require("../../assets/atlas/world.webp");
const INK = "#4a3520";
const GOLD = "#e0a800";

type Progress = { done: number; total: number; ratio: number };

/** 지도 이름표에 쓰는 짧은 이름 (긴 분야 이름이 잘리지 않게) */
const SHORT: Record<string, string> = { env: "환경·에너지", bio: "바이오·의공학", aero: "항공우주" };

/**
 * 분야 지도: 16개 분야를 실제 지도처럼 공학 대륙 · 과학 대륙의 구역으로 펼쳐 놓고,
 * 지도 그림 위에 진행 상태를 올림(미개척 구역은 옅은 빗금, 다 공부한 구역은 금빛 테두리).
 * 구역을 누르면 그 분야의 세부 지역 지도(atlas-region)로 들어감.
 */
export default function Atlas() {
  const { records } = useApp();
  const c = useColors();
  const { width } = useWindowDimensions();

  const studied = useMemo(() => new Set(records.map((r) => r.topicId)), [records]);
  const byDomain = useMemo(() => {
    const m = new Map<string, Progress>();
    for (const d of DOMAINS) {
      const list = TOPICS.filter((t) => t.domain === d.id);
      const done = list.filter((t) => studied.has(t.id)).length;
      m.set(d.id, { done, total: list.length, ratio: list.length ? done / list.length : 0 });
    }
    return m;
  }, [studied]);
  const found = DOMAINS.filter((d) => (byDomain.get(d.id)?.done ?? 0) > 0).length;
  const doneAll = [...byDomain.values()].reduce((s, p) => s + p.done, 0);

  // 지도는 남은 자리(범례 한 줄 빼고)에 스크롤 없이 꽉 차게: 가로 · 세로 중 작은 쪽에 맞춤
  const [area, setArea] = useState({ w: 0, h: 0 });
  const LEGEND = 30;
  const mapW = area.h ? Math.min(area.w, 560, ((area.h - LEGEND) * ATLAS_VIEW.w) / ATLAS_VIEW.h) : Math.min(width - 28, 560);
  const k = mapW / ATLAS_VIEW.w;
  const mapH = ATLAS_VIEW.h * k;
  /** 그림 테두리 두께 (그림 1006px 기준 8px) */
  const B = (mapW * 8) / 1006;


  /** 구역을 누르면 그 분야의 세부 지역 지도로 */
  const choose = (d: Domain) => { tap(); router.push({ pathname: "/atlas-region", params: { id: d.id } }); };

  return (
    <Screen>
      {/* 고정 머리: 제목 + 발견 현황 + 구분선 */}
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <T size={26} weight="bold">분야 지도</T>
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
            <Icon name="close" size={24} color={c.muted} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Stat label="발견한 분야" value={`${found} / ${DOMAINS.length}`} />
          <Stat label="탐험한 주제" value={`${doneAll} / ${TOPICS.length}`} />
        </View>
        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />
      </View>

      <View style={{ flex: 1, alignItems: "center", gap: 10 }} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View style={{ width: mapW, height: mapH, borderRadius: radius.lg, overflow: "hidden", padding: B, ...shadow(c, 2) }}>
          {/* 지도 그림 (바다 · 지형 · 테두리까지 그려진 그림 파일) */}
          <Image source={WORLD_IMG} style={{ position: "absolute", left: 0, top: 0, width: mapW, height: mapH }} resizeMode="stretch" accessibilityIgnoresInvertColors />
          <Svg width={mapW} height={mapH} viewBox={`0 0 ${ATLAS_VIEW.w} ${ATLAS_VIEW.h}`}>
            <Defs>
              <Pattern id="atlas-fog" width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <Line x1={0} y1={0} x2={0} y2={7} stroke="#3b2a1a" strokeWidth={1.2} />
              </Pattern>
            </Defs>
            {/* 미개척 구역은 옅은 빗금, 정복한 구역은 금빛 테두리 */}
            {DOMAINS.map((d) => {
              const r = ATLAS_REGIONS[d.id];
              const p = byDomain.get(d.id);
              if (!r || !p) return null;
              return (
                <G key={d.id}>
                  {p.done === 0 && <Path d={r.d} fill="url(#atlas-fog)" opacity={0.28} />}
                  {p.ratio >= 1 && <Path d={r.d} fill="none" stroke={GOLD} strokeWidth={2.4} strokeLinejoin="round" />}
                </G>
              );
            })}
          </Svg>

          {/* 구역 이름표 (누르면 그 지역 열기) */}
          {DOMAINS.map((d) => {
            const r = ATLAS_REGIONS[d.id];
            const p = byDomain.get(d.id);
            if (!r || !p) return null;
            return (
              <Pressable key={d.id} onPress={() => choose(d)} accessibilityRole="button" accessibilityLabel={`${d.name} 지역, 주제 ${p.total}개 중 ${p.done}개 탐험`}
                style={{ position: "absolute", left: B + r.cx * k - 42, top: B + r.cy * k - 26, width: 84, alignItems: "center", gap: 2 }}>
                <DomainIcon id={d.id} size={24} />
                <View style={{ minWidth: 64, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: "#fbf3e0", borderWidth: 1, borderColor: "rgba(74,53,32,0.45)", alignItems: "center" }}>
                  <T size={10} weight="bold" numberOfLines={1} style={{ color: INK }}>{SHORT[d.id] ?? d.name}</T>
                  <T size={9} weight="semibold" style={{ color: p.done ? "#2f7d4f" : "#8a7a5e" }}>{p.done ? `${Math.round(p.ratio * 100)}%` : "미개척"}</T>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* 범례 */}
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <Legend swatch={<Svg width={16} height={16}><Rect width={16} height={16} rx={4} fill="#c9b98f" /><Path d="M0 16 L16 0 M-4 8 L8 -4 M8 20 L20 8" stroke="#3b2a1a" strokeOpacity={0.45} strokeWidth={1.2} /></Svg>} label="미개척" />
          <Legend swatch={<View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: "#7cb56a" }} />} label="탐험 중" />
          <Legend swatch={<View style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: "#7cb56a", borderWidth: 2, borderColor: GOLD }} />} label="정복" />
        </View>
      </View>

    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: c.chip, gap: 1 }}>
      <T size={11} color="muted">{label}</T>
      <T size={16} weight="bold">{value}</T>
    </View>
  );
}

function Legend({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      {swatch}
      <T size={12} color="ink2">{label}</T>
    </View>
  );
}
