import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Share, TextInput, View } from "react-native";
import { askChallenge, confirmChallenge } from "@/components/challenge";
import { showDialog } from "@/components/Dialog";
import { FriendAvatar } from "@/components/FriendAvatar";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/ProfileLook";
import { Btn, Card, FONT, Screen, T, tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { useProfileLook } from "@/lib/profile-look";
import { userLevel } from "@/lib/rank";
import { weekStart, weekXp } from "@/lib/report";
import {
  getFriendInfo, getFriends, getInbox, removeFriend, requestFriend, respondChallenge, respondFriend, socialEnabled, socialMessage,
  type Challenge, type Friend, type FriendsState,
} from "@/lib/social";
import { radius, shadow, useColors } from "@/theme";

const EMPTY: FriendsState = { friends: [], incoming: [], outgoing: [] };
type Tab = "list" | "requests" | "rank";

/** 순위표 카드 색 (테마와 상관없이 고정) */
const BOARD = { bg: "#1f4f40", ink: "#f4fbf6", sub: "#a9cdbd", ring: "rgba(255,255,255,0.08)" };
const PODIUM = [
  { place: 2, color: "#8fb8a4", deep: "#6f9784", h: 70 },
  { place: 1, color: "#e9bd4c", deep: "#c99a2a", h: 96 },
  { place: 3, color: "#b89276", deep: "#94735a", h: 54 },
];

/** 이번 주 (한국 시간 월요일 ~ 일요일) 날짜 글자 */
function weekLabel(now = new Date()) {
  const start = weekStart(now);
  const end = new Date(start.getTime() + 6 * 86400000);
  const f = (d: Date) => {
    const k = new Date(d.getTime() + 9 * 3600000);
    return `${String(k.getUTCMonth() + 1).padStart(2, "0")}.${String(k.getUTCDate()).padStart(2, "0")}`;
  };
  return `${f(start)} – ${f(end)}`;
}

/**
 * 친구 탭: 위쪽(제목 · 친구 추가 · 내 UID · 탭)은 고정, 아래 내용만 스크롤.
 * 내 친구 목록 · 받은 신청 · 이번 주 친구 순위. 친구 줄 오른쪽에 정보 · 배틀 · 삭제 버튼.
 */
export default function Friends() {
  const { uid, prefs, xp, records } = useApp();
  const look = useProfileLook();
  const c = useColors();
  const [state, setState] = useState<FriendsState>(EMPTY);
  const [tab, setTab] = useState<Tab>("list");
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [challenges, setChallenges] = useState<{ incoming: Challenge[]; outgoing: Challenge[] }>({ incoming: [], outgoing: [] });
  const [now, setNow] = useState(() => Date.now());
  /** 친구별 이번 주 XP (순위 탭을 열 때 받아 옴) */
  const [weekly, setWeekly] = useState<Record<string, number>>({});

  const refresh = useCallback(() => {
    if (!socialEnabled) return;
    getFriends().then((s) => { setState(s); setOffline(false); }).catch(() => setOffline(true));
    getInbox().then((i) => setChallenges({ incoming: i.incoming ?? [], outgoing: i.outgoing ?? [] })).catch(() => {});
  }, []);

  // 이 탭을 보는 동안 5초마다 새로고침 (접속 중 표시 · 새 친구 신청)
  useFocusEffect(useCallback(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    const s = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(t); clearInterval(s); };
  }, [refresh]));

  // 순위 탭: 친구마다 이번 주 XP 받아 오기
  const friendIds = state.friends.map((f) => f.uid).join(",");
  useEffect(() => {
    if (tab !== "rank" || !friendIds) return;
    let alive = true;
    Promise.all(friendIds.split(",").map((id) => getFriendInfo(id).then((i) => [id, i.weekXp] as const).catch(() => [id, 0] as const)))
      .then((list) => { if (alive) setWeekly(Object.fromEntries(list)); });
    return () => { alive = false; };
  }, [tab, friendIds]);

  /** 친구 정보 화면 · 배틀 신청 */
  const openInfo = (f: Friend) => { tap(); router.push({ pathname: "/friend", params: { uid: f.uid } }); };
  const battle = (f: Friend) => { tap(); confirmChallenge(f, refresh); };
  const left = (ch: Challenge) => {
    const sec = Math.max(0, Math.round((Date.parse(ch.expiresAt) - now) / 1000));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };

  const run = async (fn: () => Promise<FriendsState>, ok: string) => {
    setBusy(true);
    setNotice(null);
    try {
      setState(await fn());
      setNotice({ text: ok, ok: true });
      return true;
    } catch (e) {
      setNotice({ text: socialMessage(e), ok: false });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const v = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(v)) return setNotice({ text: "UID는 영어 대문자와 숫자 8자리예요.", ok: false });
    if (await run(() => requestFriend(v), "친구 신청을 보냈어요. 상대가 수락하면 친구가 돼요.")) setCode("");
  };
  const askRemove = (f: Friend) =>
    showDialog({
      icon: "warning",
      title: `${f.nickname}님을 친구에서 뺄까요?`,
      message: "다시 친구가 되려면 UID로 새로 신청해야 해요.",
      buttons: [
        { text: "취소", style: "cancel" },
        { text: "친구 끊기", style: "destructive", onPress: () => run(() => removeFriend(f.uid), `${f.nickname}님을 친구에서 뺐어요.`) },
      ],
    });
  const shareUid = () => {
    tap();
    Share.share({ message: `뽑공에서 같이 공부해요! 제 UID는 ${uid} 예요.` }).catch(() => {});
  };

  const myName = prefs.nickname || "나";
  const myLevel = userLevel(xp).level;
  const online = state.friends.filter((f) => f.online);
  const friends = useMemo(() => [...state.friends].sort((a, b) => Number(b.online) - Number(a.online) || a.nickname.localeCompare(b.nickname, "ko")), [state.friends]);
  const ranking = useMemo(() => [
    { uid, nickname: myName, level: myLevel, online: true, me: true, week: weekXp(records) },
    ...state.friends.map((f) => ({ ...f, me: false, week: weekly[f.uid] ?? 0 })),
  ].sort((a, b) => b.week - a.week || b.level - a.level || Number(b.me) - Number(a.me)), [uid, myName, myLevel, records, state.friends, weekly]);

  const face = (f: { uid: string; nickname: string; online?: boolean; me?: boolean }, size: number, dot = true) =>
    f.me ? <Avatar id={look.avatar} name={myName} size={size} /> : <FriendAvatar name={f.nickname} uid={f.uid} size={size} online={dot ? f.online : undefined} />;

  const tabs: { id: Tab; label: string }[] = [
    { id: "list", label: `내 친구 ${state.friends.length}` },
    { id: "requests", label: `받은 신청 ${state.incoming.length}` },
    { id: "rank", label: "순위" },
  ];

  return (
    <Screen edges={["top"]}>
      {/* 고정 머리 */}
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <T size={26} weight="bold" style={{ flex: 1 }}>친구</T>
          <Pressable onPress={() => { tap(); setNotice(null); setAdding(true); }} accessibilityRole="button" accessibilityLabel="친구 추가"
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill,
              backgroundColor: pressed ? c.line : c.chip })}>
            <Icon name="user-plus" size={18} color={c.ink} />
            <T size={13} weight="bold">친구 추가</T>
          </Pressable>
        </View>
        {/* 내 UID (검색창 자리) */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.paper }}>
          <T size={12} color="muted">내 UID</T>
          <T size={18} weight="bold" selectable style={{ flex: 1, letterSpacing: 1.5 }}>{uid}</T>
          <Pressable onPress={shareUid} hitSlop={8} accessibilityRole="button" accessibilityLabel="내 UID 공유" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <T size={13} color="ink2">공유</T>
            <Icon name="share" size={18} color={c.ink2} />
          </Pressable>
        </View>
        {/* 탭 */}
        <View style={{ flexDirection: "row", gap: 20, borderBottomWidth: 1.5, borderBottomColor: c.line }}>
          {tabs.map((t) => {
            const on = tab === t.id;
            return (
              <Pressable key={t.id} onPress={() => { tap(); setTab(t.id); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ paddingVertical: 8, marginBottom: -1.5, borderBottomWidth: 3, borderBottomColor: on ? c.success : "transparent" }}>
                <T size={15} weight={on ? "bold" : "regular"} color={on ? "ink" : "muted"}>{t.label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!socialEnabled ? (
        <Card><T size={15} color="ink2">친구 서버가 아직 연결되지 않았어요. (개발용: app/.env.local 에 EXPO_PUBLIC_SOCIAL_URL)</T></Card>
      ) : (
        <ScrollView style={{ flex: 1, marginHorizontal: -6 }} contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: 24, gap: 14 }} showsVerticalScrollIndicator={false}>
          {offline && <T size={13} color="accent">서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.</T>}
          {notice && !adding && <T size={13} color={notice.ok ? "success" : "accent"}>{notice.text}</T>}

          {/* 1:1 배틀 신청 (받은 것 · 보낸 것) */}
          {challenges.incoming.map((ch) => (
            <Card key={ch.id} accent style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Icon name="swords" size={28} color={c.accent} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="bold" numberOfLines={2}>{ch.friend.nickname}님이 배틀을 신청했어요</T>
                <T size={12} color="muted">{left(ch)} 안에 수락하면 바로 시작</T>
              </View>
              <Btn title="보기" size="sm" variant="accent" onPress={() => askChallenge(ch, refresh)} />
            </Card>
          ))}
          {challenges.outgoing.map((ch) => (
            <Card key={ch.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Icon name="clock" size={26} color={c.ink2} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="bold" numberOfLines={2}>{ch.friend.nickname}님에게 배틀 신청 중</T>
                <T size={12} color="muted">수락을 기다려요 · {left(ch)} 남음</T>
              </View>
              <Btn title="취소" size="sm" variant="ghost" onPress={() => respondChallenge(ch.id, "cancel").then(refresh).catch((e) => setNotice({ text: socialMessage(e), ok: false }))} />
            </Card>
          ))}

          {tab === "list" && (
            <>
              {/* 지금 접속 중 */}
              {online.length > 0 && (
                <View style={{ gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: c.successSoft }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.success }} />
                    <T size={15} weight="bold" style={{ flex: 1 }}>지금 접속 중</T>
                    <T size={13} weight="bold" color="ink2">{online.length}명</T>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18 }}>
                    {online.map((f) => (
                      <Pressable key={f.uid} onPress={() => openInfo(f)} accessibilityRole="button" accessibilityLabel={`${f.nickname}, 접속 중`} style={{ alignItems: "center", gap: 6, width: 60 }}>
                        {face(f, 52)}
                        <T size={13} weight="semibold" numberOfLines={1}>{f.nickname}</T>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              {!friends.length ? (
                <Card style={{ alignItems: "center", gap: 10, paddingVertical: 26 }}>
                  <Icon name="user-plus" size={54} color={c.line2} />
                  <T size={16} weight="bold" center>아직 친구가 없어요</T>
                  <T size={13} color="muted" center>내 UID를 공유하거나 친구 추가로{"\n"}함께 공부할 친구를 찾아보세요.</T>
                  <Btn title="내 UID 공유하기" icon={<Icon name="share" size={20} color={c.ink} />} onPress={shareUid} />
                </Card>
              ) : (
                <View style={{ borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.paper, overflow: "hidden" }}>
                  {friends.map((f, i) => (
                    <View key={f.uid} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingLeft: 16, paddingRight: 12,
                      backgroundColor: c.paper, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                      {face(f, 44)}
                      <View style={{ flex: 1, gap: 2 }}>
                        <T size={16} weight="bold" numberOfLines={1}>{f.nickname}</T>
                        <T size={12} color={f.online ? "success" : "muted"}>레벨 {f.level} · {f.online ? "접속 중" : "오프라인"}</T>
                      </View>
                      {/* 친구 줄 오른쪽 버튼: 정보 · 배틀 · 삭제 */}
                      <RowBtn label="정보" onPress={() => openInfo(f)} />
                      <RowBtn label="배틀" tone="accent" onPress={() => battle(f)} />
                      <RowBtn label="삭제" tone="danger" onPress={() => { tap(); askRemove(f); }} />
                    </View>
                  ))}
                </View>
              )}
            </>
          )}

          {tab === "requests" && (
            <>
              {!state.incoming.length && !state.outgoing.length && (
                <Card style={{ alignItems: "center", gap: 8, paddingVertical: 26 }}>
                  <Icon name="mail" size={48} color={c.line2} />
                  <T size={15} weight="bold" center>받은 친구 신청이 없어요</T>
                </Card>
              )}
              {state.incoming.length > 0 && (
                <View style={{ borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.paper, overflow: "hidden" }}>
                  {state.incoming.map((f, i) => (
                    <View key={f.uid} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.line }}>
                      {face(f, 44, false)}
                      <View style={{ flex: 1 }}>
                        <T size={16} weight="bold" numberOfLines={1}>{f.nickname}</T>
                        <T size={12} color="muted">레벨 {f.level} · {f.uid}</T>
                      </View>
                      <Btn title="거절" size="sm" variant="ghost" onPress={() => run(() => respondFriend(f.uid, false), "신청을 거절했어요.")} />
                      <Btn title="수락" size="sm" variant="accent" onPress={() => run(() => respondFriend(f.uid, true), `${f.nickname}님과 친구가 됐어요!`)} />
                    </View>
                  ))}
                </View>
              )}
              {state.outgoing.length > 0 && (
                <T size={12} color="muted">수락을 기다리는 내 신청: {state.outgoing.map((f) => f.nickname).join(", ")}</T>
              )}
            </>
          )}

          {tab === "rank" && (
            <>
              {/* 이번 주 친구 순위: 시상대 */}
              <View style={{ borderRadius: 22, backgroundColor: BOARD.bg, paddingTop: 18, paddingHorizontal: 18, overflow: "hidden", ...shadow(c, 2) }}>
                <View style={{ position: "absolute", right: -60, top: 30, width: 220, height: 220, borderRadius: 110, borderWidth: 1.5, borderColor: BOARD.ring }} />
                <View style={{ position: "absolute", right: -20, top: 70, width: 140, height: 140, borderRadius: 70, borderWidth: 1.5, borderColor: BOARD.ring }} />
                <T size={22} weight="bold" style={{ color: BOARD.ink }}>이번 주 친구 순위</T>
                <T size={12} style={{ color: BOARD.sub, marginTop: 2 }}>{weekLabel()}</T>
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 8, marginTop: 14 }}>
                  {PODIUM.map((p) => {
                    const f = ranking[p.place - 1];
                    return (
                      <View key={p.place} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                        {f ? (
                          <>
                            {p.place === 1 && <Icon name="crown" size={22} />}
                            <View style={{ borderRadius: 40, borderWidth: 3, borderColor: p.color }}>{face(f, p.place === 1 ? 54 : 46, false)}</View>
                            <T size={13} weight="bold" numberOfLines={1} style={{ color: BOARD.ink }}>{f.me ? `${f.nickname} (나)` : f.nickname}</T>
                          </>
                        ) : <View style={{ height: 46 }} />}
                        <View style={{ alignSelf: "stretch", height: p.h, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: p.color,
                          borderTopWidth: 6, borderTopColor: p.deep, alignItems: "center", justifyContent: "center" }}>
                          <T size={30} weight="bold" style={{ color: "rgba(0,0,0,0.35)" }}>{p.place}</T>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 4 }}>
                <T size={18} weight="bold" style={{ flex: 1 }}>전체 순위</T>
                <T size={12} color="muted">이번 주 획득 XP</T>
              </View>
              <View style={{ borderRadius: radius.lg, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.paper, overflow: "hidden" }}>
                {ranking.map((f, i) => (
                  <Pressable key={f.uid} disabled={f.me} onPress={() => openInfo(f)} accessibilityRole="button"
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 16,
                      backgroundColor: f.me ? c.successSoft : pressed ? c.chip : c.paper, borderTopWidth: i ? 1 : 0, borderTopColor: c.line })}>
                    <T size={14} weight="bold" style={{ width: 24, fontFamily: FONT.bold, color: i < 3 ? "#b07d00" : c.muted }}>{String(i + 1).padStart(2, "0")}</T>
                    {face(f, 38, false)}
                    <View style={{ flex: 1, gap: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <T size={15} weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>{f.nickname}</T>
                        {f.me && <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: c.success }}><T size={10} weight="bold" style={{ color: "#ffffff" }}>나</T></View>}
                      </View>
                      <T size={12} color="muted">레벨 {f.level}</T>
                    </View>
                    <T size={15} weight="bold">{f.week.toLocaleString()} XP</T>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      )}

      {/* 친구 추가 창 */}
      <Modal visible={adding} transparent animationType="fade" onRequestClose={() => setAdding(false)} statusBarTranslucent>
        <Pressable onPress={() => setAdding(false)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 }}>
          <Pressable onPress={() => {}} style={{ gap: 12, padding: 20, borderRadius: radius.lg, backgroundColor: c.paper, ...shadow(c, 3) }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="user-plus" size={22} color={c.ink} />
              <T size={17} weight="bold" style={{ flex: 1 }}>UID로 친구 추가</T>
              <Pressable onPress={() => setAdding(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기"><Icon name="close" size={22} color={c.muted} /></Pressable>
            </View>
            <TextInput
              value={code}
              onChangeText={(t) => setCode(t.toUpperCase())}
              placeholder="예: K7Q3MZP2"
              placeholderTextColor={c.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              autoFocus
              maxLength={12}
              onSubmitEditing={add}
              returnKeyType="send"
              accessibilityLabel="친구 UID"
              style={{ borderWidth: 1.5, borderColor: c.line2, backgroundColor: c.paper, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
                fontSize: 18, letterSpacing: 2, color: c.ink, fontFamily: FONT.semibold }}
            />
            {notice && <T size={13} color={notice.ok ? "success" : "accent"}>{notice.text}</T>}
            <Btn title="신청 보내기" variant="primary" onPress={add} loading={busy} disabled={!code.trim()} />
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

/** 친구 줄 오른쪽 작은 버튼 */
function RowBtn({ label, tone = "plain", onPress }: { label: string; tone?: "plain" | "accent" | "danger"; onPress: () => void }) {
  const c = useColors();
  const fg = tone === "accent" ? c.accentInk : tone === "danger" ? "#c0392b" : c.ink;
  const bg = tone === "accent" ? c.accent : tone === "danger" ? "rgba(192,57,43,0.1)" : c.chip;
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: bg, opacity: pressed ? 0.7 : 1 })}>
      <T size={12} weight="bold" style={{ color: fg }}>{label}</T>
    </Pressable>
  );
}
