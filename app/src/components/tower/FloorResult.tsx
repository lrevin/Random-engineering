import { useEffect, useState } from "react";
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Defs, Path, RadialGradient, Stop } from "react-native-svg";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { TOWER_FLOORS, TOWER_REWARDS, type Tower, type TowerAnswer, type TowerQuestion } from "@/lib/tower";
import { radius } from "@/theme";
import { art, floorArt } from "./art";
import { frame, ink, space, TowerButton } from "./Chrome";
import { AltitudeSky, FloorPlate, LiftCabin } from "./Scenery";

/** 화면을 채우는 삽화: 주인공이 위쪽에 있으므로 위를 맞추고 남는 아래를 자름 */
function Scene({ source, ratio, width, height }: { source: number; ratio: number; width: number; height: number }) {
  const h = Math.max(height, width * ratio), w = h / ratio;
  return <Image accessible={false} source={source} fadeDuration={0} resizeMode="stretch"
    style={{ position: "absolute", top: 0, left: (width - w) / 2, width: w, height: h }} />;
}

/** 층 통과: 창문에 불이 켜지고(보상층은 상자가 열리고) 승강기가 한 층 올라감 */
function Ascent({ floor, time, width, height }: { floor: number; time: Animated.Value; width: number; height: number }) {
  const towerWidth = Math.min(width * 0.68, 330), edge = (width - towerWidth) / 2;
  const tall = (n: number) => towerWidth * (n > TOWER_FLOORS ? 512 : floorArt(n).height) / 728;
  const here = tall(floor), pan = here * 0.45;
  // 작은 화면에서도 통과한 층이 아래쪽 판에 가리지 않게
  const top = Math.max(24, Math.min(height * 0.33, height - 330 - here));
  const rows: { n: number; y: number }[] = [{ n: floor, y: top }];
  for (let n = floor + 1, y = top; n <= TOWER_FLOORS + 1 && y > -pan; n++) { y -= tall(n); rows.push({ n, y }); }
  for (let n = floor - 1, y = top + here; n >= 1 && y < height; n--) { rows.push({ n, y }); y += tall(n); }
  const entrance = rows.find(row => row.n === 1);
  const cabin = Math.min(edge, 80);
  const step = (from: number, to: number) => time.interpolate({ inputRange: [0, 0.25, 0.72, 1], outputRange: [from, from, to, to] });
  const cheer = time.interpolate({ inputRange: [0, 0.7, 0.8, 1], outputRange: [0, 0, 1, 1] });
  return <>
    <AltitudeSky width={width} height={height} floor={floor} />
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: step(0, pan) }] }]}>
      {entrance && <Image accessible={false} source={art.foundation} fadeDuration={0} resizeMode="stretch"
        style={{ position: "absolute", left: -6, top: entrance.y + tall(1) - width * 0.08, width: width + 12, height: width * 0.24 }} />}
      <View style={[styles.rail, { left: edge - 17, top: -pan }]} />
      {rows.map(({ n, y }) => {
        const bay = n > TOWER_FLOORS ? null : floorArt(n);
        return <View key={n} style={{ position: "absolute", left: edge, top: y, width: towerWidth, height: tall(n), alignItems: "center" }}>
          <Image accessible={false} source={!bay ? art.dome : n < floor ? bay.lit : bay.dark} fadeDuration={0} resizeMode="stretch" style={styles.bay} />
          {n === floor && bay && <Animated.Image accessible={false} source={bay.lit} fadeDuration={0} resizeMode="stretch"
            style={[styles.bay, { opacity: time.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }) }]} />}
          {n === floor && !!TOWER_REWARDS[n] && <Animated.Image accessible={false} source={art.openChest} fadeDuration={0} resizeMode="stretch"
            style={[styles.chest, { opacity: cheer }]} />}
          {bay && <FloorPlate n={n} active={n === floor + 1} bottom={5} />}
        </View>;
      })}
      <Animated.View style={{ position: "absolute", left: edge - 15 - cabin / 2, top: top + here - 10 - cabin * 1.23, transform: [{ translateY: step(0, -here) }] }}>
        <Animated.View style={{ opacity: Animated.subtract(1, cheer) }}><LiftCabin width={cabin} pose="lift" /></Animated.View>
        <Animated.View style={{ position: "absolute", opacity: cheer }}><LiftCabin width={cabin} pose="cheer" /></Animated.View>
      </Animated.View>
    </Animated.View>
  </>;
}

const HALVES = ["M16 7C11-1 1 2 1 11c0 6 7 12 15 18l-3-8 4-6-4-3z", "M16 7c5-8 15-5 15 4 0 6-7 12-15 18l-3-8 4-6-4-3z"];
function BrokenHeart({ time, size }: { time: Animated.Value; size: number }) {
  return <View style={{ width: size, height: size }}>
    {HALVES.map((d, i) => {
      const side = i ? 1 : -1;
      return <Animated.View key={d} style={[StyleSheet.absoluteFill, { transform: [
        { translateX: time.interpolate({ inputRange: [0, 0.35, 0.6, 1], outputRange: [0, 0, side * 5, side * 4] }) },
        { rotate: time.interpolate({ inputRange: [0, 0.35, 1], outputRange: ["0deg", "0deg", `${side * 12}deg`] }) },
      ] }]}>
        <Svg width={size} height={size} viewBox="0 0 32 32"><Path d={d} fill={i ? "#e87973" : "#ffaca0"} stroke="#763e43" strokeWidth={1.2} /></Svg>
      </Animated.View>;
    })}
  </View>;
}

const CONFETTI = ["#ffda90", "#ff978e", "#a4f1ca", "#9fd4ff", "#fff3d8"];
/** 정상 도착: 색종이가 계속 내림 */
function Confetti({ height, moving }: { height: number; moving: boolean }) {
  const [fall] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moving) return;
    const loop = Animated.loop(Animated.timing(fall, { toValue: 1, duration: 5200, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
    loop.start();
    return () => { loop.stop(); fall.setValue(0); };
  }, [fall, moving]);
  if (!moving) return null;
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {Array.from({ length: 22 }, (_, i) => {
      // 조각마다 다른 높이에서 시작해 끊김 없이 되풀이
      const at = ((i * 41) % 100) / 100, span = height + 40;
      return <Animated.View key={i} style={{ position: "absolute", left: `${(i * 37) % 100}%`, top: -20, width: 6 + (i % 3) * 2, height: 11, borderRadius: 2,
        backgroundColor: CONFETTI[i % CONFETTI.length], transform: [
          { translateY: fall.interpolate({ inputRange: [0, 1 - at, 1 - at + 0.0001, 1.0002], outputRange: [at * span, span, 0, at * span] }) },
          { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: [`${i * 40}deg`, `${i * 40 + 720}deg`] }) },
        ] }} />;
    })}
  </View>;
}

/** 이긴 장면: 훈장 뒤에서 퍼지는 빛줄기 (판 뒤에 깔려 글자를 가리지 않음) */
function Rays({ time }: { time: Animated.Value }) {
  return <Animated.View pointerEvents="none" style={[styles.rays, { transform: [
    { rotate: time.interpolate({ inputRange: [0, 1], outputRange: ["-30deg", "0deg"] }) },
    { scale: time.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 1, 1] }) },
  ] }]}>
    <Svg width={280} height={280} viewBox="-100 -100 200 200">
      <Defs><RadialGradient id="towerRay" cx={0} cy={0} r={100} gradientUnits="userSpaceOnUse">
        <Stop offset="0.25" stopColor="#ffe9ae" stopOpacity={0.95} /><Stop offset="1" stopColor="#ffd98a" stopOpacity={0} />
      </RadialGradient></Defs>
      {Array.from({ length: 18 }, (_, i) => <Path key={i} d={i % 2 ? "M-2 0L-6-78H6L2 0Z" : "M-2 0L-9-100H9L2 0Z"} fill="url(#towerRay)" transform={`rotate(${i * 20})`} />)}
    </Svg>
  </Animated.View>;
}

/** 결과에 쓸 그림을 문제를 푸는 동안 미리 불러 둠 (안 그러면 첫 순간에 탑이 비어 보임) */
export function ResultPreload({ tower }: { tower: Tower }) {
  const floor = tower.floor + 1, bay = floorArt(floor);
  const sources = [bay.lit, bay.dark, art.sky, art.lift, art.cheer, art.deck, art.sad, ...(TOWER_REWARDS[floor] ? [art.openChest] : []),
    ...(floor === TOWER_FLOORS ? [art.summit] : []), ...(tower.lives === 1 ? [art.record] : [])];
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0 }]}>
    {sources.map((source, i) => <Image key={i} accessible={false} source={source} fadeDuration={0} style={styles.bay} />)}
  </View>;
}

export function FloorResult({ last, question, picked, moving, next }: {
  last: TowerAnswer; question: TowerQuestion; picked: number | null; moving: boolean; next: () => void;
}) {
  const [time] = useState(() => new Animated.Value(moving ? 0 : 1));
  const [skippable, setSkippable] = useState(moving);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const won = last.result === "passed", summit = last.status === "cleared", over = last.status === "over";
  const shown = size.width > 0;
  useEffect(() => {
    if (!moving || !skippable) { time.setValue(1); return; }
    if (!shown) return;
    const anim = Animated.timing(time, { toValue: 1, duration: won && !summit ? 1500 : 800, easing: Easing.linear, useNativeDriver: true });
    anim.start(({ finished }) => { if (finished) setSkippable(false); });
    return () => anim.stop();
  }, [moving, time, skippable, shown, won, summit]);

  const rise = time.interpolate({ inputRange: [0, 0.2, 1], outputRange: [36, 0, 0] });
  const pop = (a: number, b: number) => time.interpolate({ inputRange: [0, 0.74, 0.88, 1], outputRange: [a, a, b, 1] });
  return <View style={{ flex: 1, backgroundColor: ink.deep, overflow: "hidden" }}
    onLayout={e => { const { width, height } = e.nativeEvent.layout; setSize({ width, height }); }}>
    {shown && (summit ? <><Scene source={art.summit} ratio={1819 / 1024} {...size} /><Confetti height={size.height} moving={moving} /></>
      : won ? <Ascent floor={last.floor} time={time} {...size} />
      : over ? <Scene source={art.record} ratio={1819 / 1024} {...size} />
      : <><Scene source={art.room} ratio={1.5} {...size} /><View style={[StyleSheet.absoluteFill, { backgroundColor: "#0d1c2799" }]} /></>)}
    <View pointerEvents="none" style={styles.shade} />
    {skippable && moving && <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="연출 건너뛰기" onPress={() => setSkippable(false)} />}
    <View style={styles.front} pointerEvents="box-none">
      {/* 목숨을 잃으면 마스코트가 판 위에 서서 아쉬워함 */}
      {!won && !over && <Image accessible={false} source={art.sad} fadeDuration={0} resizeMode="contain"
        style={{ width: Math.min(190, size.height * 0.27), height: Math.min(180, size.height * 0.256), marginBottom: 30 }} />}
      <Animated.View style={{ alignSelf: "stretch", transform: [{ translateY: rise }] }}>
      {won && <Rays time={time} />}
      <View style={[frame.trim, styles.panel]}>
        <View pointerEvents="none" style={styles.rim} />
        <View style={styles.emblem}>
          {summit ? <Icon name="crown" size={40} /> : won ? <Icon name={last.reward ? "chest-open" : "star"} size={38} />
            : over ? <Icon name="flag" size={32} color={ink.gold} /> : <BrokenHeart time={time} size={38} />}
        </View>
        {over && <T size={54} weight="bold" center style={[frame.gold, styles.record]}>{last.floor}층</T>}
        <T size={over ? 19 : 32} weight="bold" center style={won ? frame.gold : frame.title} accessibilityLiveRegion="polite">
          {summit ? "30층 정상 도착!" : over ? "이번 달 도전 종료" : won ? `${last.floor}층 통과!` : "목숨 -1"}
        </T>
        {won && !!last.reward && <Animated.View style={[styles.reward, { opacity: pop(0, 1), transform: [{ scale: pop(0.6, 1.15) }] }]}>
          <Icon name="gear" size={28} /><T size={25} weight="bold" style={frame.gold}>+{last.reward}</T>
        </Animated.View>}
        {over && last.earned > 0 && <View style={styles.reward}><Icon name="gear" size={24} /><T size={20} weight="bold" style={frame.gold}>{last.earned}</T></View>}
        {!last.ok && <ScrollView style={[styles.verdict, { maxHeight: Math.max(96, size.height * 0.26) }]} contentContainerStyle={{ gap: 6, padding: space.md }}>
          {picked !== null && <View style={styles.line}><Icon name="close" size={18} color={ink.bad} /><T size={15} style={[frame.notice, { flex: 1 }]}>{question.choices[picked]}</T></View>}
          <View style={styles.line}><Icon name="check" size={18} color={ink.good} /><T size={15} weight="semibold" style={{ color: ink.good, flex: 1 }}>{question.choices[last.answer]}</T></View>
          {!!last.explain && <T size={14} style={frame.title}>{last.explain}</T>}
        </ScrollView>}
        <TowerButton title="탑으로" icon="flag" onPress={next} />
      </View>
      </Animated.View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  bay: { position: "absolute", width: "100%", height: "101%" },
  // 보물 상자가 그려진 자리 (690x289 그림의 236, 88부터 217x133)
  chest: { position: "absolute", left: "34.2%", top: "30.4%", width: "31.4%", height: "46%" },
  rail: { position: "absolute", bottom: 0, width: 5, backgroundColor: "#715536", borderLeftWidth: 1.5, borderRightWidth: 1.5, borderColor: "#d5b981" },
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%", experimental_backgroundImage: "linear-gradient(180deg, rgba(11,32,40,0) 0%, rgba(11,32,40,0.85) 100%)" },
  front: { flex: 1, justifyContent: "flex-end", alignItems: "center", padding: space.lg, paddingBottom: space.md },
  panel: { alignSelf: "stretch", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingTop: 46, paddingBottom: space.lg, borderWidth: 2, borderRadius: radius.lg },
  rim: { position: "absolute", top: 4, left: 4, right: 4, bottom: 4, borderWidth: 1, borderRadius: radius.lg - 4, borderColor: "#5d7470" },
  rays: { position: "absolute", top: -140, alignSelf: "center" },
  emblem: { position: "absolute", top: -36, alignSelf: "center", width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: ink.deep, borderWidth: 3, borderColor: "#e2be7c" },
  record: { lineHeight: 62, marginBottom: -space.sm },
  reward: { ...frame.row, backgroundColor: "#483923", borderColor: ink.brass, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 5 },
  verdict: { alignSelf: "stretch", flexGrow: 0, borderRadius: radius.md, backgroundColor: ink.deep, borderWidth: 1, borderColor: "#49615f" },
  line: { flexDirection: "row", gap: space.sm, alignItems: "flex-start" },
});
