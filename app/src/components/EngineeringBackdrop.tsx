import { StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { useColors } from "@/theme";

/**
 * 시작 화면 배경에 흩어 놓는 공학 아이콘 (톱니·원자·플라스크·전구·번개·시그마·저항·렌치·DNA).
 * 배경보다 살짝 진한 갈색(line2)을 옅게 써서 눈에 띄지 않게 함. 누를 수 없음.
 * 위치는 화면 크기 비율(%)이라 폰 크기가 달라도 비슷하게 흩어짐.
 */
type Kind = "gear" | "atom" | "flask" | "bulb" | "bolt" | "sigma" | "resistor" | "wrench" | "dna" | "compass" | "ruler" | "chip" | "magnet";

const ITEMS: { kind: Kind; top: `${number}%`; left: `${number}%`; size: number; rotate: number }[] = [
  { kind: "gear", top: "5%", left: "5%", size: 50, rotate: -15 },
  { kind: "dna", top: "3%", left: "44%", size: 32, rotate: 20 },
  { kind: "atom", top: "8%", left: "64%", size: 46, rotate: 10 },
  { kind: "flask", top: "30%", left: "3%", size: 40, rotate: -12 },
  { kind: "bolt", top: "36%", left: "86%", size: 32, rotate: 14 },
  { kind: "bulb", top: "51%", left: "9%", size: 40, rotate: 8 },
  { kind: "sigma", top: "52%", left: "81%", size: 34, rotate: -8 },
  { kind: "resistor", top: "64%", left: "5%", size: 46, rotate: -6 },
  { kind: "wrench", top: "63%", left: "80%", size: 38, rotate: 20 },
  // 비어 보이던 오른쪽 위 · 앱 이름 아래 채우기
  { kind: "compass", top: "3%", left: "84%", size: 36, rotate: 12 },
  { kind: "ruler", top: "22%", left: "86%", size: 34, rotate: -20 },
  { kind: "chip", top: "66%", left: "30%", size: 34, rotate: -10 },
  { kind: "magnet", top: "65%", left: "60%", size: 32, rotate: 15 },
];

function Glyph({ kind, color }: { kind: Kind; color: string }) {
  const s = { stroke: color, strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  switch (kind) {
    case "gear":
      return (
        <>
          <Circle cx={12} cy={12} r={3} {...s} />
          <Path {...s} d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </>
      );
    case "atom":
      return (
        <>
          <Ellipse cx={12} cy={12} rx={10} ry={4} {...s} />
          <Ellipse cx={12} cy={12} rx={10} ry={4} {...s} transform="rotate(60 12 12)" />
          <Ellipse cx={12} cy={12} rx={10} ry={4} {...s} transform="rotate(120 12 12)" />
          <Circle cx={12} cy={12} r={1.4} fill={color} />
        </>
      );
    case "flask":
      return <Path {...s} d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3M7.5 15h9" />;
    case "bulb":
      return <Path {...s} d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />;
    case "bolt":
      return <Path {...s} d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />;
    case "sigma":
      return <Path {...s} d="M18 5V4H6l6 8-6 8h12v-1" />;
    case "resistor":
      return <Path {...s} d="M1 12h4l2-4 3 8 3-8 3 8 3-8 2 4h4" />;
    case "wrench":
      return <Path {...s} d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />;
    case "compass":
      return (
        <>
          <Circle cx={12} cy={4.5} r={1.6} {...s} />
          <Path {...s} d="M12 2v1M11.2 6 6 21M12.8 6 18 21M8 15.5h8" />
        </>
      );
    case "ruler":
      return <Path {...s} d="M3 17 17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2" />;
    case "chip":
      return <Path {...s} d="M7 7h10v10H7zM10 10h4v4h-4zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />;
    case "magnet":
      return <Path {...s} d="M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4" />;
    case "dna":
      return <Path {...s} d="M7 2c0 6 10 6 10 10s-10 4-10 10M17 2c0 6-10 6-10 10s10 4 10 10M9 6h6M8 12h8M9 18h6" />;
  }
}

export function EngineeringBackdrop() {
  const c = useColors();
  const color = c.line2;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {ITEMS.map((it) => (
        <View key={it.kind} style={{ position: "absolute", top: it.top, left: it.left, opacity: c.mode === "dark" ? 0.6 : 0.8, transform: [{ rotate: `${it.rotate}deg` }] }}>
          <Svg width={it.size} height={it.size} viewBox="0 0 24 24">
            <Glyph kind={it.kind} color={color} />
          </Svg>
        </View>
      ))}
    </View>
  );
}
