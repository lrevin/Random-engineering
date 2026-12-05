import { View } from "react-native";
import Svg, { Circle, G, Path, Polygon, Rect } from "react-native-svg";
import type { Topic } from "@/data";
import { TIERS } from "@/lib/rank";
import { shadow, useColors } from "@/theme";
import { DomainIcon, domainColor, TierIcon } from "./Icon";
import { T } from "./ui";

/** 등급별 카드 테두리 (브론즈 → 엔지니어) */
const FRAME = [
  ["#8a5a33", "linear-gradient(145deg,#d9a273 0%,#8a5a33 55%,#c98a5a 100%)"],
  ["#8e9aaf", "linear-gradient(145deg,#ffffff 0%,#8e9aaf 55%,#dfe5ee 100%)"],
  ["#c98f00", "linear-gradient(145deg,#fff0b0 0%,#d69a00 55%,#ffdc66 100%)"],
  ["#2f8a84", "linear-gradient(145deg,#d8fffb 0%,#2f8a84 55%,#7fe0d6 100%)"],
  ["#3d5fe0", "linear-gradient(145deg,#e6ecff 0%,#3d5fe0 50%,#9fb6ff 100%)"],
  ["#b06dff", "linear-gradient(135deg,#ff5f6d 0%,#ffc371 25%,#5fe0b0 50%,#5fa8ff 75%,#b06dff 100%)"],
];
const RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = (Math.PI / 6) * i, b = a + Math.PI / 14, p = (x: number) => `${(50 + Math.cos(x) * 90).toFixed(1)},${(50 + Math.sin(x) * 90).toFixed(1)}`;
  return `50,50 ${p(a)} ${p(b)}`;
});
const SPARK = "M0-5 1.2-1.2 5 0 1.2 1.2 0 5-1.2 1.2-5 0-1.2-1.2Z";
const SPARKS: [number, number, number][] = [[16, 18, 1.1], [84, 24, 1.5], [22, 78, 1.4], [80, 80, 1]];

/**
 * 주제 카드 한 장. tier = 주제 숙련 등급(0~5), -1이면 아직 못 모은 카드(뒷면).
 * 등급이 오를수록 테두리 색이 좋아지고, 골드부터 빛살 · 다이아부터 반짝임이 더해짐.
 */
export function TopicCard({ topic, tier, width }: { topic: Topic; tier: number; width: number }) {
  const c = useColors();
  const height = Math.round(width * 1.42), border = Math.max(3, Math.round(width * 0.035)), r = Math.round(width * 0.09);
  const col = domainColor(topic.domain), small = width < 160;

  if (tier < 0) {
    return (
      <View style={{ width, height, borderRadius: r, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line2, backgroundColor: c.chip, alignItems: "center", justifyContent: "center", gap: 8, padding: 8 }}>
        <DomainIcon id={topic.domain} size={width * 0.3} style={{ opacity: 0.25 }} />
        <T size={small ? 12 : 18} color="muted" center numberOfLines={2}>{topic.ko}</T>
      </View>
    );
  }
  const [edge, frame] = FRAME[tier], art = width - border * 2;
  return (
    <View style={{ width, height, borderRadius: r, padding: border, backgroundColor: edge, experimental_backgroundImage: frame, ...shadow(c, tier >= 2 ? 2 : 1) }}>
      <View style={{ flex: 1, borderRadius: r - border / 2, overflow: "hidden", backgroundColor: "#fffaf0" }}>
        <View style={{ height: height * 0.56, backgroundColor: col.color, experimental_backgroundImage: `linear-gradient(170deg, ${col.color} 0%, ${col.deep} 100%)`, alignItems: "center", justifyContent: "center" }}>
          <Svg width={art} height={height * 0.56} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" style={{ position: "absolute" }}>
            {tier >= 2 ? <G opacity={tier >= 5 ? 0.34 : 0.2}>{RAYS.map((p) => <Polygon key={p} points={p} fill="#ffffff" />)}</G> : null}
            <Circle cx={50} cy={50} r={33} fill="#ffffff" opacity={0.14} />
            {tier >= 1 ? <Circle cx={50} cy={50} r={38} fill="none" stroke="#ffffff" strokeWidth={1} opacity={0.45} /> : null}
            {tier >= 3 ? <Rect x={3} y={3} width={94} height={94} rx={6} fill="none" stroke="#ffffff" strokeWidth={1} opacity={0.35} /> : null}
            {tier >= 4 ? SPARKS.map(([x, y, s]) => <Path key={x} d={SPARK} fill="#ffffff" transform={`translate(${x} ${y}) scale(${s})`} />) : null}
          </Svg>
          <DomainIcon id={topic.domain} size={width * 0.36} />
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: small ? 5 : 14, gap: small ? 1 : 6 }}>
          <T size={small ? 13 : 22} weight="bold" center numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: "#1d2742", lineHeight: small ? 17 : 28 }}>{topic.ko}</T>
          {small ? null : <T size={13} center numberOfLines={2} style={{ color: "#6b6a66" }}>{topic.hint}</T>}
        </View>
      </View>
      <View style={{ position: "absolute", right: border + 3, top: border + 3 }} accessibilityLabel={TIERS[tier].name}>
        <TierIcon index={tier} size={small ? 22 : 38} />
      </View>
    </View>
  );
}
