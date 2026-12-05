import { useEffect, useRef, useState } from "react";
import { Animated, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { type Tower, type TowerAnswer } from "@/lib/tower";
import { radius } from "@/theme";
import { art } from "./art";
import { frame, ink, space, TowerButton } from "./Chrome";
import { ResultPreload } from "./FloorResult";

function Progress({ tower, last }: { tower: Tower; last: TowerAnswer | null }) {
  const correct = tower.correct + (last?.ok ? 1 : 0);
  const answered = tower.position + (last ? 1 : 0);
  return <View style={styles.progress} accessible accessibilityLabel={`${tower.total}문제 중 ${tower.position + 1}번째, 정답 ${correct}개`}>
    <T size={13} weight="bold" style={frame.title}>문제 {tower.position + 1} / {tower.total}</T>
    <View style={[frame.row, { flex: 1, gap: space.xs }]}>
      {Array.from({ length: tower.total }, (_, index) => {
        const filled = index < answered;
        const ok = last && index === tower.position ? last.ok : index < tower.correct;
        const color = filled ? (ok ? ink.good : ink.bad) : ink.brass;
        return <View key={index} style={[styles.mark, { borderColor: color, backgroundColor: filled ? color : ink.deep }]}>
          {filled && <Icon name={ok ? "check" : "close"} size={11} color={ink.deep} />}
        </View>;
      })}
    </View>
  </View>;
}

function Choice({ text, index, right, wrong, pending, disabled, moving, choose }: {
  text: string; index: number; right: boolean; wrong: boolean; pending: boolean; disabled: boolean; moving: boolean; choose: () => void;
}) {
  const [reaction] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moving || (!right && !wrong)) return;
    const animation = Animated.timing(reaction, { toValue: 1, duration: 300, useNativeDriver: true });
    animation.start();
    return () => { animation.stop(); reaction.setValue(0); };
  }, [right, wrong, moving, reaction]);
  const accent = right ? ink.good : wrong ? ink.bad : ink.gold;
  return <Animated.View style={{ transform: [
    { translateX: wrong ? reaction.interpolate({ inputRange: [0, 0.2, 0.5, 0.8, 1], outputRange: [0, -4, 4, -2, 0] }) : 0 },
    { scale: right ? reaction.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.018, 1] }) : 1 },
  ] }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${index + 1}번 ${text}`}
      accessibilityState={{ disabled, selected: pending || wrong || right }} onPress={choose} disabled={disabled}
      style={({ pressed }) => [frame.trim, styles.choice, right && styles.correct, wrong && styles.incorrect, (pressed || pending) && styles.pressed]}>
      <View style={[styles.number, { borderColor: right || wrong ? accent : "#768c82" }]}>
        {right || wrong ? <Icon name={right ? "check" : "close"} size={18} color={accent} /> :
          <T size={14} weight="bold" style={frame.title}>{index + 1}</T>}
      </View>
      <T size={16} weight="medium" style={[frame.title, { flex: 1 }]}>{text}</T>
    </Pressable>
  </Animated.View>;
}

export function QuestionRoom({ tower, last, picked, notice, busy, moving, onAnswer, onNext }: {
  tower: Tower; last: TowerAnswer | null; picked: number | null; notice: string; busy: boolean; moving: boolean;
  onAnswer: (index: number) => void; onNext: () => void;
}) {
  const scroll = useRef<ScrollView>(null);
  const viewport = useRef(0);
  const { height } = useWindowDimensions();
  const q = tower.question;
  if (!q) return null;
  return <View style={{ flex: 1, overflow: "hidden" }}>
    <ResultPreload tower={tower} />
    <Image accessible={false} source={art.room} fadeDuration={0} resizeMode="cover"
      style={{ position: "absolute", width: "100%", height: "100%" }} />
    <Progress tower={tower} last={last} />
    <ScrollView key={tower.seq} ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.content}
      onLayout={e => { viewport.current = e.nativeEvent.layout.height; }}>
      <View style={{ minHeight: height < 710 ? space.md : 38, flexGrow: 1 }} />
      <View style={styles.paper}>
        <View pointerEvents="none" style={styles.paperRim} />
        {!!q.topic && <View style={frame.row}>
          <Icon name="book" size={17} /><T size={13} weight="bold" style={{ color: "#795729", flex: 1 }}>{q.topic}</T>
        </View>}
        <T size={20} weight="semibold" style={{ color: ink.print }}>{q.q}</T>
      </View>
      <View style={styles.options}>
        {q.choices.map((text, i) => <Choice key={i} text={text} index={i} right={!!last && last.answer === i}
          wrong={!!last && !last.ok && picked === i} pending={!last && busy && picked === i} disabled={!!last || busy}
          moving={moving} choose={() => onAnswer(i)} />)}
      </View>
      {last && !last.ok && !last.result && !!last.explain && <View style={[frame.trim, styles.explanation]} accessibilityLiveRegion="polite"
        onLayout={e => scroll.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - viewport.current * 0.34), animated: moving })}>
        <View style={frame.row}><Icon name="bulb" size={18} /><T size={13} weight="bold" style={frame.gold}>해설</T></View>
        <T size={15} style={frame.title}>{last.explain}</T>
      </View>}
      {!!notice && <View style={[frame.trim, styles.explanation]}><T size={14} style={frame.notice}>{notice}</T></View>}
    </ScrollView>
    {last && !last.ok && !last.result && <View style={frame.dock}><TowerButton title="다음 문제" onPress={onNext} /></View>}
  </View>;
}

const styles = StyleSheet.create({
  progress: { ...frame.row, gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, backgroundColor: "#17333af5",
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: ink.brass },
  mark: { height: 14, flex: 1, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: radius.pill },
  content: { flexGrow: 1, gap: space.md, paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.lg },
  paper: { gap: space.sm, padding: space.lg, paddingHorizontal: space.xl, borderRadius: radius.md, borderColor: "#eac891",
    backgroundColor: ink.paper, borderWidth: 1, borderBottomWidth: 4, borderBottomColor: "#bc9558",
    experimental_backgroundImage: "linear-gradient(115deg, #fff7e5 0%, #faedcf 75%, #ecd5ae 100%)" },
  paperRim: { position: "absolute", top: 4, left: 4, right: 4, bottom: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: "#d8bf8e" },
  options: { gap: space.sm },
  choice: { ...frame.row, minHeight: 54, paddingHorizontal: space.md, paddingVertical: space.sm,
    borderBottomWidth: 3, borderBottomColor: "#886e4a" },
  number: { minWidth: 29, minHeight: 29, paddingHorizontal: space.xs, borderRadius: 9, backgroundColor: ink.deep,
    alignItems: "center", justifyContent: "center", borderWidth: 1 },
  correct: { backgroundColor: "#185444", experimental_backgroundImage: "linear-gradient(110deg, #245c4a, #174637)",
    borderColor: ink.good, borderBottomColor: ink.good },
  incorrect: { backgroundColor: "#633f40", experimental_backgroundImage: "linear-gradient(110deg, #714346, #53363a)",
    borderColor: ink.bad, borderBottomColor: ink.bad },
  pressed: { opacity: 0.85, borderColor: ink.gold },
  explanation: { padding: space.md, gap: space.xs },
});

