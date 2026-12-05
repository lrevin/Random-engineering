import { useState } from "react";
import { Pressable, View } from "react-native";
import { authErrorMessage } from "@/lib/auth";
import { REPORT_REASONS, reportQuestion, type ReportReason } from "@/lib/question-report";
import { useColors } from "@/theme";
import { showDialog } from "./Dialog";
import { Icon } from "./Icon";
import { T, tap } from "./ui";

/** 문제 오류 신고 버튼 (해설 옆) */
export function ReportButton({ topicId, q, color }: { topicId: string; q: string; color?: string }) {
  const c = useColors();
  const [sent, setSent] = useState(false);
  const send = async (reason: ReportReason) => {
    try { await reportQuestion(topicId, q, reason); setSent(true); }
    catch (e) { showDialog({ title: "신고하지 못했어요", message: authErrorMessage(e) }); }
  };
  const ask = () => {
    tap();
    showDialog({
      title: "어떤 점이 이상한가요?",
      buttons: [...REPORT_REASONS.map((r) => ({ text: r.label, onPress: () => { void send(r.id); } })), { text: "취소", style: "cancel" as const }],
    });
  };
  const ink = color ?? c.muted;
  return (
    <Pressable
      onPress={ask}
      disabled={sent}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={sent ? "문제를 신고했어요" : "문제 오류 신고"}
      style={({ pressed }) => ({ alignItems: "center", gap: 1, minWidth: 36, opacity: pressed ? 0.5 : 1 })}
    >
      <Icon name={sent ? "check" : "flag"} size={18} color={ink} />
      <T size={11} style={{ color: ink }}>{sent ? "신고함" : "신고"}</T>
    </Pressable>
  );
}

/** 해설 글 + 신고 버튼 */
export function Explain({ topicId, q, text, size = 14 }: { topicId?: string; q: string; text: string; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <T size={size} color="ink2" style={{ flex: 1 }}>{text}</T>
      {topicId ? <ReportButton topicId={topicId} q={q} /> : null}
    </View>
  );
}
