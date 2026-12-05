import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Image, StyleSheet, View, type ListRenderItemInfo, type ViewToken } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { TOWER_FLOORS, TOWER_REWARDS, type Tower } from "@/lib/tower";
import { radius } from "@/theme";
import { art, floorArt } from "./art";
import { frame, ink, space, TowerButton } from "./Chrome";
import { useDrift } from "./motion";
import { AltitudeSky, FloorPlate, LiftCabin } from "./Scenery";

const viewability = { itemVisiblePercentThreshold: 10 };
const roof = TOWER_FLOORS + 1;
const floors = Array.from({ length: roof }, (_, i) => roof - i);
const rewardFloors = Object.keys(TOWER_REWARDS).map(Number).sort((a, b) => a - b);

function Cabin({ width, moving, status }: { width: number; moving: boolean; status: Tower["status"] }) {
  const pose = status === "over" ? "sad" : status === "cleared" ? "cheer" : "lift";
  const drift = useDrift(moving && pose === "lift", 1600);
  return <Animated.View style={{ transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }] }}>
    <LiftCabin width={width} pose={pose} />
  </Animated.View>;
}

const Storey = memo(function Storey({ n, width, towerWidth, height, active, passed, status, moving }: {
  n: number; width: number; towerWidth: number; height: number; active: boolean; passed: boolean; status: Tower["status"]; moving: boolean;
}) {
  if (n === roof) return <View style={{ height, justifyContent: "flex-end", alignItems: "center" }}>
    <Image accessible={false} source={art.dome} resizeMode="stretch" style={{ width: towerWidth, height: towerWidth * 512 / 728 + 0.5 }} />
  </View>;
  const module = floorArt(n);
  const faceHeight = Math.round(towerWidth * module.height / 728);
  const edge = (width - towerWidth) / 2;
  const cabinWidth = Math.min(edge, 70);
  const light = passed || (active && status !== "over");
  const reward = TOWER_REWARDS[n];
  return <View accessible accessibilityLabel={`${n}층${active ? ", 현재 위치" : passed ? ", 통과" : ""}${reward ? `, 보상 톱니바퀴 ${reward}개` : ""}`}
    style={{ height, alignItems: "center" }}>
    {n === 1 && <Image accessible={false} source={art.foundation} resizeMode="stretch"
      style={{ position: "absolute", bottom: -1, width: width + 12, height: width * 0.24 }} />}
    <View style={[styles.rail, { left: edge - 17, height: n === 1 ? faceHeight * 0.81 : height + 1 }]} />
    <View style={[styles.arm, { left: edge - 17, top: faceHeight - 16, width: 32 }]} />
    <Image accessible={false} source={light ? module.lit : module.dark} resizeMode="stretch" fadeDuration={0}
      style={{ width: towerWidth, height: faceHeight + 0.6 }} />
    <FloorPlate n={n} active={active} top={faceHeight - 27} />
    {active && <View style={{ position: "absolute", left: edge - 15 - cabinWidth / 2, bottom: height - faceHeight + 10 }}>
      <Cabin status={status} width={cabinWidth} moving={moving} />
    </View>}
    {!!reward && <View style={[styles.arm, { right: 16, width: edge - 10, top: faceHeight * 0.40 + 11 }]} />}
    {!!reward && <View style={[styles.rewardSeal, { right: 5, top: faceHeight * 0.40 }]}>
      <Icon name={passed ? "check" : "gear"} size={15} color={ink.gold} />
      <T size={12} weight="bold" style={frame.gold}>{reward}</T>
    </View>}
  </View>;
});

function Fireflies({ moving }: { moving: boolean }) {
  const drift = useDrift(moving, 3000);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {
    opacity: drift.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.82] }),
    transform: [{ translateY: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }],
  }]}>
    {[[8, 24], [85, 17], [92, 61], [11, 76]].map(([x, y]) =>
      <View key={x} style={[styles.spark, { left: `${x}%`, top: `${y}%` }]} />)}
  </Animated.View>;
}

function ScrollScene({ width, height, tower, moving, motionReady }: {
  width: number; height: number; tower: Tower; moving: boolean; motionReady: boolean;
}) {
  const here = Math.min(tower.floor + 1, TOWER_FLOORS);
  const towerWidth = Math.round(Math.min(300, width * 0.65));
  const layout = useMemo(() => {
    let offset = 0;
    const rows = [];
    for (const [index, n] of floors.entries()) {
      const length = n === roof ? Math.ceil(towerWidth * 512 / 728) + 22 :
        Math.round(towerWidth * floorArt(n).height / 728) + (n === 1 ? Math.round(width * 0.16) : 0);
      rows.push({ index, offset, length });
      offset += length;
    }
    return rows;
  }, [towerWidth, width]);
  const end = layout[layout.length - 1];
  const maxOffset = Math.max(1, end.offset + end.length - height);
  const hereRow = layout[roof - here];
  const target = tower.status === "cleared" ? 0 : Math.max(0, Math.min(maxOffset, hereRow.offset + hereRow.length / 2 - height * 0.63));
  // 먼저 근처에 배치한 뒤 짧게 도착한다. 정상에서 1층까지 빠르게 훑는 장면을 방지한다.
  const start = moving ? Math.max(0, Math.min(maxOffset, target + (target > maxOffset - 55 ? -48 : 48))) : target;
  const [scrollY] = useState(() => new Animated.Value(start));
  const list = useRef<FlatList<number>>(null);
  const arrived = useRef(false);
  const [contentReady, setContentReady] = useState(false);
  const [cabinVisible, setCabinVisible] = useState(true);
  const [stillFloor, setStillFloor] = useState(here);
  const trackCabin = useCallback(({ viewableItems }: { viewableItems: ViewToken<number>[] }) => {
    setCabinVisible(viewableItems.some(item => item.item === here));
    if (!moving && viewableItems.length) setStillFloor(viewableItems[Math.floor(viewableItems.length * 0.63)].item);
  }, [here, moving]);
  useEffect(() => {
    if (!contentReady || !motionReady || arrived.current) return;
    list.current?.scrollToOffset({ offset: start, animated: false });
    const timer = setTimeout(() => {
      arrived.current = true;
      list.current?.scrollToOffset({ offset: target, animated: moving });
    }, 65);
    return () => clearTimeout(timer);
  }, [contentReady, motionReady, moving, start, target]);
  const renderItem = useCallback(({ item, index }: ListRenderItemInfo<number>) =>
    <Storey n={item} width={width} towerWidth={towerWidth} height={layout[index].length} active={item === here}
      passed={item <= tower.floor} status={tower.status} moving={item === here && cabinVisible && moving} />,
  [width, towerWidth, layout, here, tower.floor, tower.status, cabinVisible, moving]);
  const altitude = useMemo(() => {
    const heights = [25, 18, 8];
    const stops = heights.map(n => {
      const row = layout[roof - n];
      return Math.max(0, row.offset + row.length / 2 - height * 0.63);
    });
    return scrollY.interpolate({ inputRange: [...stops, Math.max(maxOffset, stops[2] + 1)], outputRange: [...heights, 1], extrapolate: "clamp" });
  }, [height, layout, maxOffset, scrollY]);
  const initialRow = Math.max(0, layout.findIndex(item => item.offset + item.length > start));
  return <>
    <AltitudeSky width={width} height={height} floor={moving ? altitude : stillFloor} />
    <Fireflies moving={moving} />
    <Animated.FlatList ref={list} data={floors} keyExtractor={n => String(n)} renderItem={renderItem}
      getItemLayout={(_, i) => layout[i]} initialScrollIndex={initialRow} contentOffset={{ x: 0, y: start }}
      onContentSizeChange={() => setContentReady(true)} onViewableItemsChanged={trackCabin} viewabilityConfig={viewability}
      initialNumToRender={11} maxToRenderPerBatch={10} windowSize={5}
      showsVerticalScrollIndicator={false} bounces={false} overScrollMode="never" scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })} />
  </>;
}

export function TowerMap({ tower, notice, busy, moving, motionReady, begin }: {
  tower: Tower; notice: string; busy: boolean; moving: boolean; motionReady: boolean; begin: () => void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const here = Math.min(tower.floor + 1, TOWER_FLOORS);
  const rewardFloor = rewardFloors.find(floor => floor > tower.floor);
  const finished = tower.status === "cleared" || tower.status === "over";
  return <>
    <View style={styles.map} onLayout={e => {
      const { width, height } = e.nativeEvent.layout;
      setSize(prev => prev.width === width && prev.height === height ? prev : { width, height });
    }}>
      {size.width > 0 && size.height > 0 && <ScrollScene key={`${size.width}-${size.height}-${here}`} {...size}
        tower={tower} moving={moving} motionReady={motionReady} />}
    </View>
    <View style={frame.dock}>
      {finished ? <View style={styles.instruments}>
        <Image accessible={false} source={tower.status === "cleared" ? art.cheer : art.sad} resizeMode="contain" style={{ width: 58, height: 58 }} />
        <View style={{ flex: 1 }}>
          <T size={21} weight="bold" style={frame.title}>{tower.status === "cleared" ? "30층 정상 도착!" : "이번 달 도전 종료"}</T>
          <T size={13} style={frame.hint}>{tower.floor}층 통과</T>
        </View>
        <Icon name="gear" size={18} /><T weight="bold" style={frame.gold}>{tower.earned}</T>
      </View> : <>
        <View style={styles.instruments}>
          <View style={{ flex: 1 }}>
            <T size={12} weight="medium" style={frame.hint}>현재 층</T>
            <View style={[frame.row, { alignItems: "baseline", gap: space.xs }]}>
              <T size={24} weight="bold" style={frame.title}>{String(here).padStart(2, "0")}</T>
              <T size={13} style={frame.hint}>/ {TOWER_FLOORS}층</T>
            </View>
          </View>
          {rewardFloor !== undefined && <View style={styles.rewardInfo}>
            <Icon name="chest" size={30} />
            <View>
              <T size={12} weight="medium" style={frame.hint}>다음 보상</T>
              <View style={[frame.row, { gap: space.xs }]}>
                <T size={16} weight="bold" style={frame.title}>{rewardFloor}층</T>
                <Icon name="gear" size={16} /><T size={15} weight="bold" style={frame.gold}>+{TOWER_REWARDS[rewardFloor]}</T>
              </View>
            </View>
          </View>}
        </View>
        {!!notice && <T size={14} style={frame.notice} accessibilityLiveRegion="polite">{notice}</T>}
        <TowerButton title={tower.status === "playing" ? `${here}층 이어서 도전` : `${here}층 도전`} loading={busy} onPress={begin} />
      </>}
    </View>
  </>;
}

const styles = StyleSheet.create({
  map: { flex: 1, overflow: "hidden", backgroundColor: "#335765" },
  rail: { position: "absolute", top: 0, width: 5, backgroundColor: "#715536", borderLeftWidth: 1.5,
    borderRightWidth: 1.5, borderColor: "#d5b981" },
  arm: { position: "absolute", height: 5, backgroundColor: "#84603c", borderTopColor: "#eacd94", borderTopWidth: 1.5,
    borderBottomColor: "#533c2a", borderBottomWidth: 1 },
  rewardSeal: { position: "absolute", flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 2,
    backgroundColor: "#382d26", borderWidth: 1, borderColor: "#e2be7c", borderRadius: radius.pill },
  instruments: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.xs },
  rewardInfo: { ...frame.row, paddingLeft: space.lg, borderLeftWidth: 1, borderColor: "#546966" },
  spark: { position: "absolute", width: 3, height: 3, borderRadius: 3, backgroundColor: "#ffeba7", boxShadow: "0px 0px 4px #ffcf72" },
});

