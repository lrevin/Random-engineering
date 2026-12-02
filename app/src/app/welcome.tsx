import { useState } from "react";
import { Image, useWindowDimensions, View } from "react-native";
import { showDialog } from "@/components/Dialog";
import { EngineeringBackdrop } from "@/components/EngineeringBackdrop";
import { GoogleButton } from "@/components/GoogleButton";
import { KakaoButton } from "@/components/KakaoButton";
import { Screen, T } from "@/components/ui";
import { APP_NAME, APP_SUBTITLE } from "@/config";
import { radius, shadow, useColors } from "@/theme";

/**
 * 시작 화면
 * - 위: 큰 로고 타일(뒤에 살짝 기울어진 받침 타일) + 굵은 앱 이름 + 한 줄 소개
 * - 아래: 카카오 · 구글 시작 버튼 두 개만 둥근 카드에 묶음 (두 버튼 크기 동일)
 */
export default function Welcome() {
  const { width } = useWindowDimensions();
  // 로고 타일: 화면 폭의 절반 남짓, 큰 폰에서도 230을 넘지 않게
  const tile = Math.min(width * 0.56, 230);
  const markH = tile * 0.7;
  const c = useColors();
  const dark = c.mode === "dark";
  const [err, setErr] = useState("");

  // 구글 로그인은 서버 연결 전이라 안내만 띄움
  const google = () => showDialog({ icon: "clock", title: "구글 로그인 준비 중", message: "곧 구글 계정으로도 시작할 수 있어요. 지금은 카카오로 시작해 주세요." });

  return (
    <Screen scroll contentStyle={{ flexGrow: 1, justifyContent: "space-between", paddingBottom: 12 }}>
      {/* 배경에 흩어진 옅은 공학 아이콘 */}
      <EngineeringBackdrop />
      <View style={{ flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 28 }}>
        {/* 로고 타일: 뒤 받침 타일을 기울여 겹친 모양 */}
        <View style={{ width: tile * 1.3, height: tile * 1.2, alignItems: "center", justifyContent: "center", marginBottom: 22 }}>
          <View
            style={{
              position: "absolute", width: tile * 1.05, height: tile * 1.05, borderRadius: tile * 0.26,
              backgroundColor: c.line, opacity: dark ? 0.9 : 0.75, transform: [{ rotate: "-10deg" }, { translateX: -tile * 0.08 }, { translateY: tile * 0.05 }],
            }}
          />
          <View
            style={{
              width: tile, height: tile, borderRadius: tile * 0.24, backgroundColor: c.paper,
              borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", ...shadow(c, 3),
            }}
          >
            <Image
              source={dark ? require("../../assets/logo-mark-dark.png") : require("../../assets/logo-mark.png")}
              accessibilityLabel={`${APP_NAME} 로고`}
              style={{ width: markH * (404 / 360), height: markH }}
              resizeMode="contain"
            />
          </View>
        </View>
        {/* 앱 이름: 크고 굵게 + 아래로 겹치는 금색 그림자로 로고 글자처럼 */}
        <T
          size={58}
          weight="bold"
          center
          style={{
            color: c.navy, letterSpacing: -2, lineHeight: 70,
            textShadowColor: c.gold, // Android는 반경 0이면 그림자를 안 그려서 1로 둠
            textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 1,
          }}
        >
          {APP_NAME}
        </T>
        <T size={18} weight="medium" color="ink2" center style={{ marginTop: 4, letterSpacing: -0.3 }}>{APP_SUBTITLE}</T>
      </View>

      {/* 시작 버튼 카드 */}
      <View
        style={{
          backgroundColor: c.paper, borderRadius: radius.lg + 6, borderWidth: 1, borderColor: c.line,
          paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16, gap: 12, ...shadow(c, 2),
        }}
      >
        <KakaoButton label="카카오로 시작하기" onError={setErr} />
        {/* 또는 구분선 */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
          <T size={13} color="muted">또는</T>
          <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
        </View>
        <GoogleButton onPress={google} />
        {err ? <T color="accent" center>{err}</T> : null}
        <T size={11} color="muted" center>
          시작하면 만 14세 이상이며 이용약관과{"\n"}개인정보 수집·이용에 동의한 것으로 봐요.
        </T>
      </View>
    </Screen>
  );
}
