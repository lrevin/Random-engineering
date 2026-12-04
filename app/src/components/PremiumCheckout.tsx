import { useState } from "react";
import { View } from "react-native";
import { useApp } from "@/lib/app-state";
import { radius, useColors } from "@/theme";
import { SubscriptionPanel } from "./SubscriptionPanel";
import { Btn, Row, T } from "./ui";

/** 프리미엄 결제 버튼 자리: 회원은 월 구독, 둘러보기는 시험용으로 켜기 */
export function PremiumCheckout() {
  const { mode, premium, setPremium, purchasePremium } = useApp();
  const c = useColors();
  const [askUpgrade, setAskUpgrade] = useState(false);
  const [bonusNotice, setBonusNotice] = useState("");
  // 회원: 월 구독 (토스페이먼츠 자동결제)
  if (mode === "user") return <SubscriptionPanel />;
  // 둘러보기: 시험용으로만 켜기 (실제 결제는 회원만)
  return (
    <View style={{ gap: 10 }}>
      {!premium && !askUpgrade && <Btn title="뽑공 Plus로 업그레이드" variant="accent" size="lg" onPress={() => setAskUpgrade(true)} />}
      {!premium && askUpgrade && (
        <View style={{ gap: 10, borderWidth: 1.5, borderColor: c.gold, borderRadius: radius.md, padding: 14, backgroundColor: c.goldSoft }}>
          <T size={14} weight="semibold">구독 결제는 회원가입 후에 할 수 있어요.</T>
          <T size={13} color="ink2">둘러보기에서는 시험용으로만 켤 수 있어요.</T>
          <Row gap={8} style={{ flexWrap: "nowrap" }}>
            <Btn title="취소" size="sm" onPress={() => setAskUpgrade(false)} style={{ flex: 1 }} />
            <Btn title="시험용으로 켜기" variant="accent" size="sm" onPress={async () => {
              const got = await purchasePremium();
              setBonusNotice(`${got ? `결제 보너스로 톱니바퀴 ${got}개를 받았어요!` : "결제 보너스는 처음 한 번만 받을 수 있어요."} 뽑공 Plus 전용 테마 '프리즘 오팔'도 열렸어요.`);
              setAskUpgrade(false);
            }} style={{ flex: 1 }} />
          </Row>
        </View>
      )}
      {bonusNotice ? <T size={13} color="success" weight="semibold" center>{bonusNotice}</T> : null}
      {premium && <Btn title="무료 버전으로 돌아가기 (시험용)" size="sm" variant="ghost" onPress={() => setPremium(false)} />}
    </View>
  );
}
