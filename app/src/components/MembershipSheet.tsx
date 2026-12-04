import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApp } from "@/lib/app-state";
import { radius, shadow, useColors } from "@/theme";
import { showDialog } from "./Dialog";
import { Icon } from "./Icon";
import { Btn, T, tap } from "./ui";

/** "2026-12-27T.." → "12월 27일" (한국 시간) */
const fmtUntil = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600000);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
};

/** 설정의 '멤버십 관리' 창: 지금 요금제 · 프리미엄 티켓 쓰기 · 요금제 비교로 가기 (회원) */
export function MembershipSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { premium, premiumTickets, premiumUntil, redeemPremiumTicket } = useApp();
  const c = useColors();
  const [busy, setBusy] = useState(false);

  /** 프리미엄 티켓 사용: 한 번 묻고, 서버가 켜면 화면이 바로 프리미엄으로 바뀜 */
  const askTicket = () => {
    onClose();
    showDialog({
      icon: "crown",
      title: "뽑공 Plus 티켓을 쓸까요?",
      message: `${premiumUntil ? "지금 뽑공 Plus 기간에 30일이 더해져요." : "지금부터 30일 동안 뽑공 Plus를 써요."}\n남는 티켓 ${premiumTickets - 1}장`,
      buttons: [{ text: "취소", style: "cancel" }, { text: "사용하기", onPress: () => { void spendTicket(); } }],
    });
  };
  const spendTicket = async () => {
    setBusy(true);
    try {
      if (await redeemPremiumTicket()) showDialog({ icon: "crown", title: "뽑공 Plus 시작!", message: "모의고사 · 오답 다시 풀기 · 배틀 무제한, 로드맵에서 바로 공부하기를 쓸 수 있어요." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(10,14,26,0.45)" }} onPress={onClose} accessibilityLabel="닫기" />
      <SafeAreaView edges={["bottom"]} style={{
        backgroundColor: c.bg, borderTopLeftRadius: radius.lg + 6, borderTopRightRadius: radius.lg + 6, paddingHorizontal: 20, paddingTop: 18, ...shadow(c, 3),
      }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingBottom: 10 }}>
          <T size={20} weight="bold" style={{ flex: 1 }}>멤버십 관리</T>
          <Pressable onPress={() => { tap(); onClose(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기"
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.line2, backgroundColor: c.paper }}>
            <Icon name="close" size={16} color={c.ink} />
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14 }}>
          <Icon name="crown" size={28} />
          <T size={16} weight="semibold" style={{ flex: 1 }}>이용 중인 요금제</T>
          <T size={16} weight="bold">{premium ? `뽑공 Plus${premiumUntil ? ` · ${fmtUntil(premiumUntil)}까지` : ""}` : "무료"}</T>
        </View>
        <View style={{ gap: 12, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="ticket" size={28} />
            <T size={16} weight="semibold" style={{ flex: 1 }}>뽑공 Plus 티켓 (30일)</T>
            <T size={16} weight="bold">{premiumTickets}장</T>
          </View>
          <Btn title={busy ? "확인하는 중…" : "티켓 사용하기"} variant="accent" disabled={busy || premiumTickets < 1} onPress={askTicket} />
        </View>
        <Pressable onPress={() => { tap(); onClose(); router.push("/premium"); }} accessibilityRole="link" style={{ paddingVertical: 16 }}>
          <T size={15} weight="semibold" color="accent">뽑공 Plus 요금제 보기 ›</T>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}
