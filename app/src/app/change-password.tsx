import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { showDialog } from "@/components/Dialog";
import { Btn, Field, Screen, T } from "@/components/ui";
import { authErrorMessage, mysqlAuth } from "@/lib/auth";
import { currentPushToken } from "@/lib/social";

/** 비밀번호 바꾸기 (로그인한 상태). 다른 기기는 모두 로그아웃됨 */
export default function ChangePassword() {
  const [old, setOld] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    if (!old) return setErr("지금 비밀번호를 입력해 주세요.");
    if ([...pw].length < 8) return setErr("새 비밀번호는 8자 이상으로 정해 주세요.");
    if (pw !== pw2) return setErr("새 비밀번호가 서로 달라요.");
    setBusy(true); setErr("");
    try {
      await mysqlAuth.changePassword(old, pw, currentPushToken());
      showDialog({ title: "비밀번호를 바꿨어요", message: "다른 기기에서는 로그아웃됐어요." });
      router.back();
    } catch (e) { setErr(authErrorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen scroll>
        <T size={28} weight="bold" style={{ marginTop: 12 }}>비밀번호 바꾸기</T>
        <Field label="지금 비밀번호" value={old} onChangeText={setOld} secureTextEntry autoComplete="current-password" textContentType="password" />
        <Field label="새 비밀번호 (8자 이상)" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Field label="새 비밀번호 확인" value={pw2} onChangeText={setPw2} secureTextEntry autoComplete="new-password" textContentType="newPassword" onSubmitEditing={save} />
        {err ? <T color="accent">{err}</T> : null}
        <Btn title="바꾸기" variant="primary" size="lg" onPress={save} loading={busy} />
        <Btn title="닫기" variant="ghost" size="sm" onPress={() => router.back()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
