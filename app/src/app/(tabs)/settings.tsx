import Ionicons from "@expo/vector-icons/Ionicons";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, Platform, Pressable, Switch, View } from "react-native";
import { showDialog } from "@/components/Dialog";
import { MembershipSheet } from "@/components/MembershipSheet";
import { SectionTitle } from "@/components/StatTile";
import { TimeStepper } from "@/components/TimeStepper";
import { Btn, Card, Row, Screen, Segment, T, tap } from "@/components/ui";
import { interestName } from "@/data";
import { useApp } from "@/lib/app-state";
import { useProfileLook } from "@/lib/profile-look";
import { Avatar } from "@/components/ProfileLook";
import { FREE_MAX_STUDY_MIN, PREMIUM_MAX_STUDY_MIN, studyMinutesFor } from "@/lib/economy";
import { notificationsSupported, requestNotificationPermission, rescheduleReminders } from "@/lib/notify";
import { NOTIFY_KINDS, loadNotifyOff, readNotifyOff, setNotifyOff, type NotifyKind } from "@/lib/notify-prefs";
import { authErrorMessage, mysqlAuth } from "@/lib/auth";
import { radius, raised, shadow, useColors } from "@/theme";
import { Icon, type IconName } from "@/components/Icon";
import { HomeIntro } from "@/components/HomeIntro";
import { homeWidgetSupported, pinHomeWidget } from "@/lib/home-widget";
import { userLevel } from "@/lib/rank";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <SectionTitle title={title} />
      <Card style={{ paddingVertical: 4, paddingHorizontal: 16 }}>{children}</Card>
    </View>
  );
}

function Item({ label, sub, right, onPress, last }: { label: string; sub?: string; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => { tap(); onPress?.(); }}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", paddingVertical: 12, gap: 12,
        borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line,
        backgroundColor: pressed ? c.chip : "transparent", marginHorizontal: -16, paddingHorizontal: 16,
      })}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <T size={16} weight="semibold">{label}</T>
        {sub ? <T size={12} color="muted" numberOfLines={1}>{sub}</T> : null}
      </View>
      {right ?? (onPress ? (
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      ) : null)}
    </Pressable>
  );
}

/** 내 학습의 큰 버튼 (세 개 나란히) */
function BigButton({ icon, tint, label, onPress }: { icon: IconName; tint: string; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1, alignItems: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 6,
        borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.paper,
        ...raised(c.paperEdge, pressed, 4), ...(!pressed ? shadow(c, 1) : null),
      })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: tint, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={28} />
      </View>
      <T size={14} weight="bold" center numberOfLines={1} adjustsFontSizeToFit>{label}</T>
    </Pressable>
  );
}

function Minutes({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  const c = useColors();
  const btn = (label: string, d: number) => {
    const off = d > 0 ? value >= max : value <= min;
    return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={d > 0 ? "늘리기" : "줄이기"}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => { tap(); onChange(Math.min(max, Math.max(min, value + d))); }}
      style={({ pressed }) => ({ opacity: off ? 0.3 : 1, width: 36, height: 36, borderRadius: radius.sm, borderWidth: 1.5, borderColor: c.line2, backgroundColor: c.paper, alignItems: "center", justifyContent: "center", ...raised(c.paperEdge, pressed, 3), ...(!pressed ? shadow(c, 1) : null) })}
    >
      <T size={18} weight="semibold">{label}</T>
    </Pressable>
    );
  };
  return (
    <Row gap={8} style={{ flexWrap: "nowrap" }}>
      {btn("−", -1)}
      <T size={16} weight="semibold" style={{ minWidth: 44, textAlign: "center" }}>{value}분</T>
      {btn("+", 1)}
    </Row>
  );
}

const confirm = (title: string, msg: string, ok: string, run: () => void) =>
  showDialog({ title, message: msg, buttons: [{ text: "취소", style: "cancel" }, { text: ok, style: "destructive", onPress: run }] });

export default function Settings() {
  const { prefs, updatePrefs, mode, signOut, signOutAll, deleteAccount, premium, xp, uid, premiumTickets, records } = useApp();
  const c = useColors();
  const look = useProfileLook();
  const [notice, setNotice] = useState("");
  const [membership, setMembership] = useState(false);
  const [intro, setIntro] = useState(false);

  /** 알림을 켤 수 있는지 (권한이 없으면 안내) */
  const canNotify = async () => {
    if (!notificationsSupported) {
      setNotice(Platform.OS === "web" ? "웹에서는 알림을 보낼 수 없어요." : "Expo Go(안드로이드)에서는 알림을 시험할 수 없어요. 실제 설치한 앱에서는 작동해요.");
      return true;
    }
    if (!(await requestNotificationPermission())) {
      setNotice("알림 권한이 꺼져 있어요. 휴대폰 설정에서 알림을 허용해 주세요.");
      Linking.openSettings().catch(() => {});
      return false;
    }
    setNotice("");
    return true;
  };
  const toggleReminder = async (on: boolean) => {
    if (on && !(await canNotify())) return;
    updatePrefs({ reminderEnabled: on }).catch((e) => setNotice(authErrorMessage(e)));
  };

  // 알림 골라 받기: 먼저 이 휴대폰 값을 보여 주고, 회원이면 계정에 저장된 값으로 맞춤
  const [off, setOff] = useState<NotifyKind[]>([]);
  useEffect(() => {
    let alive = true;
    readNotifyOff().then((v) => alive && setOff(v));
    if (mode === "user") loadNotifyOff().then((v) => alive && setOff(v)).catch(() => {});
    return () => { alive = false; };
  }, [mode]);
  const toggleKind = async (kind: NotifyKind, on: boolean) => {
    if (on && !(await canNotify())) return;
    const before = off;
    setOff(on ? off.filter((k) => k !== kind) : [...off, kind]);
    try {
      await setNotifyOff(kind, !on, mode === "user");
      if (kind === "review") await rescheduleReminders(prefs, records);
    } catch (e) {
      setOff(before);
      setNotice(authErrorMessage(e));
    }
  };
  const kinds = NOTIFY_KINDS.filter((k) => mode === "user" || !k.member);
  const alarmTime = prefs.reminderEnabled || !off.includes("review");

  const interestNames = prefs.interests.map(interestName);

  return (
    <Screen edges={["top"]} scroll>
      <T size={26} weight="bold">설정</T>
      {notice ? <T size={14} color="accent">{notice}</T> : null}

      {/* 내 프로필 (홈의 오늘의 주제 칸과 같은 짙은 색) */}
      <Pressable
        onPress={() => { tap(); router.push("/profile"); }}
        accessibilityRole="button"
        accessibilityLabel="내 프로필 보기"
        style={({ pressed }) => ({
          flexDirection: "row", alignItems: "center", gap: 14, padding: 16, paddingTop: premium ? 24 : 16, borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.slot,
          ...(c.grad.hero ? { experimental_backgroundImage: c.grad.hero } : null),
          ...(premium ? { borderWidth: 2, borderColor: c.gold } : c.mode === "dark" ? { borderWidth: 1, borderColor: c.line2 } : null),
          ...raised(c.slotEdge, pressed, 4),
        })}
      >
        {[220, 150].map((d) => (
          <View key={d} pointerEvents="none" style={{ position: "absolute", right: 30 - d / 2, top: 10 - d / 2, width: d, height: d, borderRadius: d / 2, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.04)" }} />
        ))}
        <View style={{ borderRadius: 31, borderWidth: 3, borderColor: premium ? c.gold : "#ffe1a0" }}>
          <Avatar id={look.avatar} name={prefs.nickname || "나"} size={56} />
          {/* 프리미엄이면 글 대신 왕관만 얹음 */}
          {premium && (
            <View pointerEvents="none" style={{ position: "absolute", top: -22, left: 0, right: 0, alignItems: "center" }}>
              <Icon name="crown" size={30} />
            </View>
          )}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={19} weight="bold" numberOfLines={1} style={{ color: "#fffaf0" }}>{prefs.nickname || "나"}</T>
          <T size={13} numberOfLines={1} style={{ color: "rgba(255,250,240,0.8)" }}>{userLevel(xp).level}레벨 · @{uid}</T>
        </View>
        <T size={14} weight="semibold" style={{ color: "#fffaf0" }}>프로필 ›</T>
      </Pressable>

      {mode !== "user" && (
        <Section title="계정">
          <Item label="회원가입" sub="지금은 둘러보기 중" onPress={() => router.push("/signup")} last />
        </Section>
      )}

      <Section title="공부 설정">
        <Item label="관심 분야" sub={interestNames.length > 3 ? `${interestNames.slice(0, 3).join(", ")} 외 ${interestNames.length - 3}개` : interestNames.join(", ")} onPress={() => router.push("/interests")} />
        <View style={{ paddingVertical: 13, gap: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <T size={16} weight="semibold">기본 난이도</T>
          <Segment<"0" | "1" | "2" | "3">
            fill
            value={String(prefs.level) as "0" | "1" | "2" | "3"}
            onChange={(v) => updatePrefs({ level: Number(v) as 0 | 1 | 2 | 3 })}
            options={[{ value: "0", label: "전체" }, { value: "1", label: "Lv.1 기초" }, { value: "2", label: "Lv.2 중급" }, { value: "3", label: "Lv.3 심화" }]}
          />
        </View>
        <Item label="공부 시간" sub={`${premium ? "뽑공 Plus" : "무료"} · 최대 ${premium ? PREMIUM_MAX_STUDY_MIN : FREE_MAX_STUDY_MIN}분`} right={<Minutes value={studyMinutesFor(prefs.studyMinutes, premium)} min={1} max={premium ? PREMIUM_MAX_STUDY_MIN : FREE_MAX_STUDY_MIN} onChange={(v) => updatePrefs({ studyMinutes: v })} />} last />
      </Section>

      {homeWidgetSupported && (
        <Section title="홈 화면 위젯">
          <Item label="위젯 추가" onPress={() => { if (!pinHomeWidget()) showDialog({ title: "위젯 추가", message: "홈 화면을 길게 눌러 위젯 목록에서 뽑공을 골라 주세요." }); }} last />
        </Section>
      )}

      <Section title="알림">
        <Item
          label="공부"
          right={<Switch accessibilityLabel="공부 알림" value={prefs.reminderEnabled} onValueChange={toggleReminder} trackColor={{ true: c.accent, false: c.line2 }} thumbColor="#ffffff" />}
        />
        {kinds.map((k, i) => (
          <Item
            key={k.id}
            label={k.label}
            right={<Switch accessibilityLabel={`${k.label} 알림`} value={!off.includes(k.id)} onValueChange={(on) => toggleKind(k.id, on)} trackColor={{ true: c.accent, false: c.line2 }} thumbColor="#ffffff" />}
            last={i === kinds.length - 1 && !alarmTime}
          />
        ))}
        {alarmTime && (
          <View style={{ paddingVertical: 14, gap: 10 }}>
            <T size={16} weight="semibold">공부 · 복습 알림 시간</T>
            <TimeStepper value={prefs.reminderTime} onChange={(v) => updatePrefs({ reminderTime: v })} />
          </View>
        )}
      </Section>

      <View style={{ gap: 10 }}>
        <SectionTitle title="내 학습" />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <BigButton icon="calendar" tint={c.accentSoft} label="공부 기록" onPress={() => router.push("/history")} />
          <BigButton icon="tree" tint={c.successSoft} label="로드맵" onPress={() => router.push("/roadmap")} />
          <BigButton icon="medal" tint={c.goldSoft} label="자격증" onPress={() => router.push("/certs")} />
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle title="멤버십" />
        <Pressable
          onPress={() => { tap(); if (mode === "user") setMembership(true); else router.push("/premium"); }}
          accessibilityRole="button"
          accessibilityLabel="멤버십 관리"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.gold, backgroundColor: c.goldSoft, ...raised(c.goldDeep, pressed, 4) })}
        >
          <Icon name={premium ? "crown" : "ticket"} size={34} />
          <View style={{ flex: 1, gap: 1 }}>
            <T size={16} weight="bold">{premium ? "뽑공 Plus 멤버십" : "무료 멤버십"}</T>
            {mode === "user" ? <T size={13} color="ink2" numberOfLines={1}>뽑공 Plus 티켓 {premiumTickets}장</T> : null}
          </View>
          <T size={14} weight="semibold">관리 ›</T>
        </Pressable>
      </View>
      <MembershipSheet open={membership} onClose={() => setMembership(false)} />

      <HomeIntro open={intro} onClose={() => setIntro(false)} />
      <Section title="도움말 · 앱 정보">
        <Item label="사용법 다시 보기" onPress={() => setIntro(true)} />
        <Item label="개인정보처리방침" onPress={() => router.push("/privacy")} />
        <Item label="이용약관" onPress={() => router.push("/privacy?doc=terms")} />
        <Item label="버전" right={<T color="muted">{Constants.expoConfig?.version ?? "-"}</T>} last />
      </Section>

      {mode === "user" && mysqlAuth.hasPassword() && (
        <Section title="계정">
          <Item label="비밀번호 바꾸기" onPress={() => router.push("/change-password")} last />
        </Section>
      )}

      <View style={{ gap: 6, marginTop: 4 }}>
        {/* 로그아웃: 가운데 창에서 이 휴대폰만 · 모든 기기 중 고름 */}
        {mode === "user" && (
          <Btn title="로그아웃" onPress={() => showDialog({
            title: "로그아웃할까요?",
            message: "기록은 계정에 남아 있어요.",
            buttons: [
              { text: "로그아웃", style: "destructive", onPress: signOut },
              { text: "모든 기기에서 로그아웃", style: "destructive", onPress: () => { signOutAll().catch((e) => showDialog({ title: "로그아웃하지 못했어요", message: authErrorMessage(e), buttons: [{ text: "확인" }] })); } },
              { text: "취소", style: "cancel" },
            ],
          })} />
        )}
        <Btn
          title={mode === "user" ? "회원 탈퇴" : "둘러보기 데이터 지우기"}
          variant="ghost"
          onPress={() =>
            confirm(
              mode === "user" ? "회원 탈퇴" : "데이터 지우기",
              mode === "user" ? "즉시 이용이 중지되고 30일 후 서버 데이터가 모두 삭제돼요. 30일 안에 다시 로그인하면 탈퇴가 취소돼요. 구독 중이면 다음 결제부터 멈춰요. 이 기기의 데이터는 신청 후 지워져요." : "이 휴대폰의 기록과 설정이 모두 지워져요.",
              mode === "user" ? "탈퇴하기" : "지우기",
              () => deleteAccount().catch((e) => setNotice(authErrorMessage(e))),
            )
          }
        />
      </View>
    </Screen>
  );
}
