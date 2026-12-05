import { useState } from "react";
import { Pressable, View } from "react-native";
import { Btn, T, tap } from "@/components/ui";
import { arranged, type ArrangeQuestion } from "@/lib/quiz";
import { radius, raised, shadow, useColors } from "@/theme";

/** 왼쪽 동그라미 번호 + 글자 한 칸 */
function Item({ text, mark, tone, active, onPress, grow }: { text: string; mark?: number | null; tone?: "good" | "bad"; active?: boolean; onPress?: () => void; grow?: boolean }) {
  const c = useColors();
  const on = mark !== null && mark !== undefined;
  const border = tone === "good" ? c.success : tone === "bad" || active ? c.accent : on ? c.navy : c.line2;
  return (
    <Pressable disabled={!onPress} onPress={() => { tap(); onPress?.(); }} accessibilityRole="button" accessibilityLabel={on ? `${mark}번 ${text}` : text} accessibilityState={{ selected: on || !!active }}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 12, paddingHorizontal: 11, borderRadius: radius.md, borderWidth: 2, borderColor: border, ...(grow ? { flexGrow: 1 } : null),
        backgroundColor: tone === "good" ? c.successSoft : tone === "bad" || active ? c.accentSoft : c.paper, ...raised(tone === "good" ? c.successDeep : tone === "bad" ? c.accentDeep : c.paperEdge, pressed, 4), ...(!pressed ? shadow(c, 1) : null),
      })}>
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: border, backgroundColor: on ? border : c.bg }}>
        {on ? <T size={13} weight="bold" style={{ color: tone === "good" ? "#ffffff" : tone === "bad" ? c.accentInk : c.navyInk }}>{mark}</T> : null}
      </View>
      <T size={15} style={{ flex: 1, lineHeight: 21 }}>{text}</T>
    </Pressable>
  );
}

const code = (xs: number[]) => Number(xs.join(""));

/** 순서 맞추기: 누른 차례대로 번호가 붙고, 다시 누르면 빠짐. 답한 뒤에는 바른 순서로 보여 줌 */
function OrderBoard({ q, picked, onSubmit }: { q: ArrangeQuestion; picked: number | null; onSubmit: (v: number) => void }) {
  const [mine, setMine] = useState<number[]>([]);
  if (picked !== null) {
    const given = arranged(picked);
    return <View style={{ gap: 9 }}>{arranged(q.answer).map((i, n) => <Item key={i} text={q.choices[i]} mark={n + 1} tone={given[n] === i ? "good" : "bad"} />)}</View>;
  }
  return (
    <View style={{ gap: 9 }}>
      {q.choices.map((text, i) => (
        <Item key={i} text={text} mark={mine.includes(i) ? mine.indexOf(i) + 1 : null} onPress={() => setMine((x) => (x.includes(i) ? x.filter((v) => v !== i) : [...x, i]))} />
      ))}
      <Btn title="확인" variant="accent" disabled={mine.length < 4} onPress={() => onSubmit(code(mine))} />
    </View>
  );
}

/** 짝 맞추기: 켜진 왼쪽 개념에 맞는 설명을 오른쪽에서 누름. 답한 뒤에는 바른 짝끼리 나란히 보여 줌 */
function MatchBoard({ q, picked, onSubmit }: { q: ArrangeQuestion; picked: number | null; onSubmit: (v: number) => void }) {
  const [links, setLinks] = useState<(number | null)[]>([null, null, null, null]);
  const [now, setNow] = useState(0);
  const four = [0, 1, 2, 3];
  if (picked !== null) {
    const given = arranged(picked), right = arranged(q.answer);
    return (
      <View style={{ gap: 9 }}>
        {four.map((i) => {
          const tone = given[i] === right[i] ? "good" : "bad";
          return (
            <View key={i} style={{ flexDirection: "row", gap: 9 }}>
              <View style={{ flex: 2 }}><Item grow text={q.choices[i]} mark={i + 1} tone={tone} /></View>
              <View style={{ flex: 3 }}><Item grow text={q.choices[4 + right[i]]} mark={i + 1} tone={tone} /></View>
            </View>
          );
        })}
      </View>
    );
  }
  const link = (r: number) => {
    const next = links.map((v, i) => (i === now ? r : v === r ? null : v));
    setLinks(next);
    const empty = next.indexOf(null);
    if (empty >= 0) setNow(empty);
  };
  const done = !links.includes(null);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 9 }}>
        <View style={{ flex: 2, gap: 9 }}>{four.map((i) => <Item key={i} grow text={q.choices[i]} mark={i + 1} active={now === i && !done} onPress={() => setNow(i)} />)}</View>
        <View style={{ flex: 3, gap: 9 }}>{four.map((r) => <Item key={r} grow text={q.choices[4 + r]} mark={links.includes(r) ? links.indexOf(r) + 1 : null} onPress={() => link(r)} />)}</View>
      </View>
      <Btn title="확인" variant="accent" disabled={!done} onPress={() => onSubmit(code(links as number[]))} />
    </View>
  );
}

export const ArrangeBoard = (p: { q: ArrangeQuestion; picked: number | null; onSubmit: (v: number) => void }) => (p.q.type === "order" ? <OrderBoard {...p} /> : <MatchBoard {...p} />);
