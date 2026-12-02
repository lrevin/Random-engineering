import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, Image, Pressable, useWindowDimensions, View } from "react-native";
import Svg, { Path, Polyline } from "react-native-svg";
import { showDialog } from "@/components/Dialog";
import { DomainIcon, domainColor, Icon } from "@/components/Icon";
import { ProgressBar } from "@/components/Quests";
import { Btn, Screen, T, tap } from "@/components/ui";
import { domainById, TOPICS, type Topic } from "@/data";
import { ATLAS_SUB, SUB_VIEW } from "@/data/atlas-regions";
import { useApp } from "@/lib/app-state";
import { studyMinutesFor } from "@/lib/economy";
import { prefetchQuiz } from "@/lib/quiz";
import { radius, shadow, useColors } from "@/theme";

/** 섬 그림 (분야마다 1장, 1006×1230) · 현 위치 핀 */
const SUB_IMG: Record<string, number> = {
  it: require("../../assets/atlas/it.webp"), ee: require("../../assets/atlas/ee.webp"), me: require("../../assets/atlas/me.webp"),
  che: require("../../assets/atlas/che.webp"), civil: require("../../assets/atlas/civil.webp"), arch: require("../../assets/atlas/arch.webp"),
  mat: require("../../assets/atlas/mat.webp"), ie: require("../../assets/atlas/ie.webp"), env: require("../../assets/atlas/env.webp"),
  aero: require("../../assets/atlas/aero.webp"), bio: require("../../assets/atlas/bio.webp"), math: require("../../assets/atlas/math.webp"),
  phys: require("../../assets/atlas/phys.webp"), chem: require("../../assets/atlas/chem.webp"), life: require("../../assets/atlas/life.webp"),
  earth: require("../../assets/atlas/earth.webp"),
};
const PIN_IMG = require("../../assets/atlas/pin.png");
const INK = "#4a3520";
const GOLD = "#e0a800";

/** 세부 지역 클리어 기준: 주제 절반, 다만 많아도 5개 (10개면 5개, 30개여도 5개, 4개면 2개) */
const CLEAR_MAX = 5;
const clearNeed = (total: number) => Math.max(1, Math.min(CLEAR_MAX, Math.ceil(total / 2)));

/** 목록에서 하나 고르기 (누를 때만 부름) */
const randomOf = <X,>(list: X[]) => list[Math.floor(Math.random() * list.length)];
/** 아직 안 한 주제 하나 고르기 (다 했으면 아무거나, 방금 본 주제는 빼고) */
function pickFrom(pool: Topic[], studied: Set<string>, not?: string) {
  const fresh = pool.filter((t) => !studied.has(t.id) && t.id !== not);
  const rest = pool.filter((t) => t.id !== not);
  return randomOf(fresh.length ? fresh : rest.length ? rest : pool) ?? null;
}

/**
 * 분야 지도 > 한 분야의 세부 지역 지도.
 * 세부 지역은 정해진 순서대로 하나씩 열림: 첫 지역만 열려 있고, 열린 지역을 클리어(주제 절반 공부)하면 다음 지역이 열림.
 * 열린 지역을 누르면 아래에 그 지역의 주제가 바로 보이고, 다시 뽑기 · 공부 시작을 할 수 있음.
 */
export default function AtlasRegion() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const domain = domainById(String(id ?? ""));
  const map = ATLAS_SUB[String(id ?? "")];
  const { records, prefs, premium, active, setActive } = useApp();
  const c = useColors();
  const { width } = useWindowDimensions();

  const studied = useMemo(() => new Set(records.map((r) => r.topicId)), [records]);
  const subs = useMemo(() => {
    const out: { cat: { id: string; name: string }; i: number; list: Topic[]; done: number; need: number; cleared: boolean; unlocked: boolean }[] = [];
    (domain?.categories ?? []).forEach((cat, i) => {
      const list = TOPICS.filter((t) => t.category === cat.id);
      const done = list.filter((t) => studied.has(t.id)).length;
      const need = clearNeed(list.length);
      // 첫 지역은 늘 열림, 다음 지역은 바로 앞 지역이 열려 있고 클리어됐을 때만 열림
      const before = out[i - 1];
      const unlocked = i === 0 || (!!before && before.unlocked && before.cleared);
      out.push({ cat, i, list, done, need, cleared: done >= need, unlocked });
    });
    return out;
  }, [domain, studied]);
  const frontier = subs.find((s) => s.unlocked && !s.cleared) ?? subs[subs.length - 1];
  const [sel, setSel] = useState(() => frontier?.i ?? 0);
  const cur = subs[sel];
  const [pick, setPick] = useState<Topic | null>(() => (cur?.unlocked ? pickFrom(cur.list, studied) : null));

  // 지도 자리 크기 (스크롤 없이 남은 자리에 꽉 차게)
  const [area, setArea] = useState({ w: 0, h: 0 });
  // 지금 도전할 지역 위에서 깃발 핀이 둥실둥실
  const [bob] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [bob]);

  if (!domain || !map) {
    return (
      <Screen>
        <T>지도를 찾을 수 없어요.</T>
        <Btn title="돌아가기" onPress={() => router.back()} />
      </Screen>
    );
  }
  const col = domainColor(domain.id);
  const mapW = area.h ? Math.min(area.w, 560, (area.h * SUB_VIEW.w) / SUB_VIEW.h) : Math.min(width - 28, 560);
  const k = mapW / SUB_VIEW.w;
  const mapH = SUB_VIEW.h * k;
  /** 그림 테두리 두께 (그림 1006px 기준 8px) */
  const B = (mapW * 8) / 1006;
  const img = SUB_IMG[domain.id];
  const openCount = subs.filter((s) => s.unlocked).length;
  const clearCount = subs.filter((s) => s.cleared).length;

  const choose = (i: number) => {
    tap();
    setSel(i);
    const s = subs[i];
    setPick(s?.unlocked ? pickFrom(s.list, studied) : null);
  };
  const start = (t: Topic) => {
    if (active) {
      showDialog({ icon: "hourglass", title: "진행 중인 주제가 있어요", message: "먼저 끝내거나 그만둔 뒤 탐험할 수 있어요." });
      return;
    }
    const min = studyMinutesFor(prefs.studyMinutes, premium);
    prefetchQuiz(t);
    setActive({
      topicId: t.id, stage: "study", memo: "",
      studyTotal: min * 60, studyLeft: min * 60, studyUsed: 0,
      quizOnly: false, quiz: null, result: null, startedAt: new Date().toISOString(), endAt: null,
    });
    router.replace("/study");
  };

  // 열린 지역끼리 잇는 탐험 길 (점선)
  const trail = subs.filter((s) => s.unlocked).map((s) => `${map.cells[s.i]?.cx},${map.cells[s.i]?.cy}`).join(" ");
  const prev = cur && cur.i > 0 ? subs[cur.i - 1] : null;

  return (
    <Screen>
      {/* 고정 머리 */}
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="분야 지도로 돌아가기">
            <T size={26} color="muted">‹</T>
          </Pressable>
          <DomainIcon id={domain.id} size={34} />
          <T size={22} weight="bold" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>{domain.name}</T>
          <View style={{ alignItems: "flex-end" }}>
            <T size={12} color="muted">열린 지역 <T size={12} weight="bold">{openCount}/{subs.length}</T></T>
            <T size={12} color="muted">클리어 <T size={12} weight="bold">{clearCount}/{subs.length}</T></T>
          </View>
        </View>
        <View style={{ height: 1.5, backgroundColor: c.line, borderRadius: 1 }} />
      </View>

      {/* 지도는 남은 자리에 꽉 차게, 아래 카드는 늘 보이게 (스크롤 없음) */}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }} onLayout={(e) => setArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View style={{ width: mapW, height: mapH, alignSelf: "center", borderRadius: radius.lg, overflow: "hidden", padding: B, ...shadow(c, 2) }}>
          {/* 섬 그림 (바다 · 지형 · 테두리 포함). 잠긴 지역은 그림에 회색 안개로 그려져 있음 */}
          {img && <Image source={img} style={{ position: "absolute", left: 0, top: 0, width: mapW, height: mapH }} resizeMode="stretch" accessibilityIgnoresInvertColors />}
          <Svg width={mapW} height={mapH} viewBox={`0 0 ${SUB_VIEW.w} ${SUB_VIEW.h}`}>
            {/* 새로 열린 지역(첫 지역 다음부터)은 그림의 회색 안개 위에 분야 색을 옅게 덮어 열린 티를 냄 */}
            {subs.map((s) => {
              const cell = map.cells[s.i];
              if (!cell || !s.unlocked || s.i === 0) return null;
              return <Path key={s.cat.id} d={cell.d} fill={col.color} opacity={s.cleared ? 0.5 : 0.32} />;
            })}
            {/* 경계선: 클리어한 곳은 금빛, 고른 곳은 흰색 (고른 곳을 맨 나중에 그려 가리지 않게) */}
            {[...subs.filter((x) => x.i !== sel), ...subs.filter((x) => x.i === sel)].map((s) => {
              const cell = map.cells[s.i];
              if (!cell) return null;
              const on = s.i === sel;
              if (!on && !s.cleared) return null;
              return <Path key={`b${s.cat.id}`} d={cell.d} fill="none" stroke={on ? "#ffffff" : GOLD} strokeWidth={on ? 3 : 2.4} strokeLinejoin="round" />;
            })}
            {/* 탐험 길 */}
            {openCount > 1 && <Polyline points={trail} fill="none" stroke="#c0392b" strokeWidth={2.4} strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" />}
          </Svg>

          {/* 지역 이름표 */}
          {/* 잠긴 지역은 이름표 없이 안개만 (열려야 이름이 보임) */}
          {subs.map((s) => {
            const cell = map.cells[s.i];
            if (!cell || !s.unlocked) return null;
            return (
              <Pressable key={s.cat.id} onPress={() => choose(s.i)} accessibilityRole="button"
                accessibilityLabel={s.unlocked ? `${s.cat.name}, ${s.need}개 중 ${Math.min(s.done, s.need)}개${s.cleared ? ", 클리어" : ""}` : `${s.cat.name}, 잠김`}
                style={{ position: "absolute", left: B + cell.cx * k - 50, top: B + cell.cy * k - 20, width: 100, alignItems: "center" }}>
                <View style={{ minWidth: 60, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, alignItems: "center", gap: 1,
                  backgroundColor: "#fbf3e0", borderWidth: 1, borderColor: s.cleared ? GOLD : "rgba(74,53,32,0.45)" }}>
                  <T size={10} weight="bold" numberOfLines={1} adjustsFontSizeToFit style={{ color: s.unlocked ? INK : "#e6e8ec" }}>{s.cat.name}</T>
                  {s.unlocked ? (
                    s.cleared
                      ? <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}><Icon name="star" size={10} /><T size={9} weight="bold" style={{ color: "#b07d00" }}>클리어</T></View>
                      : <T size={9} weight="semibold" style={{ color: "#2f7d4f" }}>{s.done} / {s.need}</T>
                  ) : (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}><Icon name="lock" size={10} color="#e6e8ec" /><T size={9} style={{ color: "#c9ccd6" }}>잠김</T></View>
                  )}
                </View>
              </Pressable>
            );
          })}

          {/* 지금 도전할 지역 깃발 */}
          {frontier && !frontier.cleared && map.cells[frontier.i] && (
            <Animated.View pointerEvents="none" style={{ position: "absolute", left: B + map.cells[frontier.i].cx * k - 13, top: B + map.cells[frontier.i].cy * k - 60,
              transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] }}>
              <Image source={PIN_IMG} style={{ width: 26, height: 39 }} resizeMode="contain" />
            </Animated.View>
          )}
        </View>

      </View>

        {/* 고른 지역 */}
        {cur && (
          <View style={{ gap: 6, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 2, borderColor: cur.unlocked ? col.color : c.line, backgroundColor: c.paper, ...shadow(c, 1) }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <T size={16} weight="bold" style={{ flex: 1 }} numberOfLines={1}>{cur.unlocked ? cur.cat.name : "아직 열리지 않은 지역"}</T>
              {cur.cleared ? <T size={13} weight="bold" style={{ color: "#b07d00" }}>클리어</T>
                : !cur.unlocked ? <Icon name="lock" size={18} color={c.muted} />
                : <T size={12} color="muted">클리어까지 <T size={12} weight="bold">{cur.need - cur.done}개</T></T>}
            </View>
            {cur.unlocked ? (
              <>
                <ProgressBar value={Math.min(cur.done, cur.need)} goal={cur.need} height={8} color={col.color} />
                {pick && (
                  <View style={{ gap: 4, paddingVertical: 8, paddingHorizontal: 10, borderRadius: radius.md, backgroundColor: c.chip }}>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                      <T size={16} weight="bold" style={{ flexShrink: 1 }} numberOfLines={1}>{pick.ko}</T>
                      <T size={11} color="muted">Lv.{pick.lv} {pick.level}{studied.has(pick.id) ? " · 공부함" : ""}</T>
                    </View>
                    <T size={12} color="ink2" numberOfLines={1}>{pick.hint}</T>
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                      <Btn title="다시 뽑기" size="sm" variant="outline" icon={<Icon name="dice" size={18} />} onPress={() => { tap(); setPick(pickFrom(cur.list, studied, pick.id)); }} style={{ flex: 1 }} />
                      <Btn title="공부 시작" size="sm" variant="primary" icon={<Icon name="play" size={16} color={c.navyInk} />} onPress={() => start(pick)} style={{ flex: 1 }} />
                    </View>
                  </View>
                )}
              </>
            ) : (
              <T size={13} color="ink2">
                {prev ? `'${prev.cat.name}'을(를) 클리어하면 열려요.${prev.unlocked ? ` (${Math.min(prev.done, prev.need)} / ${prev.need})` : ""}` : "아직 열리지 않았어요."}
              </T>
            )}
          </View>
        )}
    </Screen>
  );
}
