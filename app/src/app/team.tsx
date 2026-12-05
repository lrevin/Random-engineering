import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { FriendAvatar } from "@/components/FriendAvatar";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/ProfileLook";
import { SectionTitle } from "@/components/StatTile";
import { Badge, Btn, Card, Row, Screen, T, tap } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { FREE_AVATARS, useProfileLook, type AvatarId } from "@/lib/profile-look";
import { weekXp } from "@/lib/report";
import { getFriends, socialEnabled, type Friend } from "@/lib/social";
import {
  TEAM_MAX, TEAM_MIN, TEAM_MIN_CONTRIBUTION, claimTeamReward, createTeam, getTeam, inviteFriends, leaveTeam, previewTeam, respondInvite,
  teamMessage, type TeamMember, type TeamMode, type TeamState,
} from "@/lib/team";
import { radius, shadow, useColors } from "@/theme";

const short = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
/** 팀원 그림: 나는 내가 고른 캐릭터. 다른 팀원이 고른 캐릭터는 서버가 알려 주지 않아 무료 캐릭터를 겹치지 않게 정해 줌 */
function teamAvatars(members: TeamMember[], mine: AvatarId): AvatarId[] {
  const used = new Set<AvatarId>([mine]);
  return members.map((m) => {
    if (m.me) return mine;
    let i = [...(m.uid ?? m.nickname)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % FREE_AVATARS.length;
    while (used.has(FREE_AVATARS[i])) i = (i + 1) % FREE_AVATARS.length;
    used.add(FREE_AVATARS[i]);
    return FREE_AVATARS[i];
  });
}

/** 스터디 팀: 2~4명 (주제 상관없음). 친구를 먼저 모으고 빈자리는 랜덤으로 채우거나, 친구끼리만. 주간 목표를 채우면 보상 */
export default function Team() {
  const { mode, prefs, records } = useApp();
  const c = useColors();
  const member = mode === "user";
  const [state, setState] = useState<TeamState | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [friends, setFriends] = useState<Friend[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState<TeamMode | null>(null);
  const [inviting, setInviting] = useState(false);
  const look = useProfileLook();
  const myWeekXp = useMemo(() => weekXp(records), [records]);

  const load = useCallback(async () => {
    if (!member) return;
    try { setState(await getTeam()); setNotice(""); } catch (e) { setNotice(teamMessage(e)); }
    if (socialEnabled) getFriends().then((s) => setFriends(s.friends)).catch(() => {});
  }, [member]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const s = member ? state : previewTeam(prefs.nickname, myWeekXp, previewMode);

  const act = async (fn: () => Promise<TeamState>, done?: string) => {
    tap(); setBusy(true);
    try { setState(await fn()); setNotice(done ?? ""); setPicked([]); } catch (e) { setNotice(teamMessage(e)); } finally { setBusy(false); }
  };
  /** 둘러보기에서는 예시 팀으로 */
  const start = (m: TeamMode) => {
    if (!member) { tap(); setPreviewMode(m); return; }
    void act(() => createTeam(m), m === "friends" ? "친구끼리 팀을 꾸렸어요." : "팀에 들어갔어요.");
  };

  const header = (
    <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
      <T size={26} weight="bold">스터디 팀</T>
      <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
        <Icon name="close" size={24} color={c.muted} />
      </Pressable>
    </Row>
  );

  if (!s) {
    return (
      <Screen scroll>
        {header}
        {notice ? <T color="accent">{notice}</T> : <ActivityIndicator color={c.accent} style={{ marginTop: 40 }} />}
        {notice ? <Btn title="다시 시도" onPress={() => void load()} /> : null}
      </Screen>
    );
  }

  const team = s.team;
  const outgoing = s.invites.outgoing;
  const accepted = outgoing.filter((i) => i.status === "accepted").length;
  const open = outgoing.filter((i) => i.status !== "declined").length;
  const waitingLeader = s.invites.incoming.find((i) => i.status === "accepted");
  const room = team ? TEAM_MAX - team.members.length : TEAM_MAX - 1;
  const canInvite = room - open;
  const avatars = team ? teamAvatars(team.members, look.avatar) : [];
  const me = team?.members.find((m) => m.me);

  const openInvite = () => { setNotice(""); setPicked([]); setInviting(true); };
  // 이미 우리 팀이거나 초대 중인 친구는 뺌
  const candidates = friends.filter((f) => !team?.members.some((m) => m.uid === f.uid) && !outgoing.some((o) => o.uid === f.uid && o.status !== "declined"));
  /** 친구 초대 창 (팀 꾸리기 전 · 팀에 빈자리가 있을 때) */
  const inviteSheet = (
    <Modal visible={inviting} transparent animationType="fade" onRequestClose={() => setInviting(false)} statusBarTranslucent>
      <Pressable onPress={() => setInviting(false)} style={{ flex: 1, backgroundColor: "rgba(10,14,26,0.55)", justifyContent: "center", padding: 20 }}>
        <Pressable onPress={() => {}} style={{ backgroundColor: c.paper, borderRadius: radius.lg, padding: 22, gap: 14, borderTopWidth: 5, borderTopColor: c.gold, maxWidth: 400, maxHeight: "80%", width: "100%", alignSelf: "center", ...shadow(c, 3) }}>
          <Row style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
            <T size={20} weight="bold">친구 초대하기</T>
            <Pressable onPress={() => setInviting(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
              <Icon name="close" size={22} color={c.muted} />
            </Pressable>
          </Row>
          {notice ? <T size={14} color="accent" weight="semibold">{notice}</T> : null}
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
            {outgoing.map((inv) => (
              <Row key={inv.id} gap={10} style={{ flexWrap: "nowrap", paddingHorizontal: 12, paddingVertical: 6 }}>
                <FriendAvatar name={inv.nickname} uid={inv.uid ?? inv.id} size={40} />
                <View style={{ flex: 1 }}>
                  <T size={15} weight="semibold" numberOfLines={1}>{inv.nickname}</T>
                  <T size={12} color={inv.status === "accepted" ? "success" : "muted"}>{{ pending: "응답 기다리는 중", accepted: "같이 해요", declined: "거절했어요" }[inv.status]}</T>
                </View>
                {inv.status !== "declined" && <Pressable disabled={busy} onPress={() => act(() => respondInvite(inv.id, "cancel"))} hitSlop={12} accessibilityRole="button"><T size={13} color="muted">취소</T></Pressable>}
              </Row>
            ))}
            {canInvite > 0 && candidates.map((f) => {
              const on = picked.includes(f.uid), off = !on && picked.length >= canInvite;
              return (
                <Pressable key={f.uid} disabled={off} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: off }} accessibilityLabel={f.nickname}
                  onPress={() => { tap(); setPicked((p) => (on ? p.filter((x) => x !== f.uid) : [...p, f.uid])); }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1.5,
                    borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : c.paper, opacity: off ? 0.45 : 1 }}>
                  <FriendAvatar name={f.nickname} uid={f.uid} size={40} online={f.online} />
                  <T size={15} weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{f.nickname}</T>
                  <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 1.5, borderColor: c.line2, backgroundColor: on ? c.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {on ? <Icon name="check" size={16} color={c.accentInk} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          {canInvite > 0 && candidates.length ? (
            <Btn title={picked.length ? `${picked.length}명 초대하기` : "초대하기"} variant="accent" disabled={!picked.length || busy} onPress={() => act(() => inviteFriends(picked), "초대를 보냈어요.")} />
          ) : canInvite > 0 ? (
            <Btn title="친구 추가하러 가기" onPress={() => { setInviting(false); router.push("/friends"); }} />
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );

  return (
    <Screen scroll>
      {header}
      {s.preview ? null : inviteSheet}
      {s.preview ? <Row><Badge label="미리 보기" /></Row> : null}
      {notice ? <T color="accent" weight="semibold">{notice}</T> : null}

      {!team ? (
        <>
          {waitingLeader ? (
            <Card style={{ gap: 6 }}>
              <T size={15} weight="bold">{waitingLeader.nickname}님 팀에 같이 가기로 했어요</T>
              <Btn title="같이 가기 취소" size="sm" onPress={() => act(() => respondInvite(waitingLeader.id, "decline"))} />
            </Card>
          ) : null}

          {s.invites.incoming.filter((i) => i.status === "pending").map((inv) => (
            <Card key={inv.id} style={{ gap: 8 }}>
              <T size={15} weight="bold">{inv.nickname}님이 스터디 팀에 초대했어요</T>
              <Row gap={8} style={{ flexWrap: "nowrap" }}>
                <Btn title="거절" size="sm" onPress={() => act(() => respondInvite(inv.id, "decline"))} style={{ flex: 1 }} />
                <Btn title="같이 하기" size="sm" variant="accent" onPress={() => act(() => respondInvite(inv.id, "accept"), "수락했어요.")} style={{ flex: 1 }} />
              </Row>
            </Card>
          ))}

          {!waitingLeader ? (
            <>
              {s.preview ? null : <Btn title={open ? `친구 초대하기 · 초대 ${open}명` : "친구 초대하기"} onPress={openInvite} />}

              <SectionTitle title="팀 시작하기" />
              <Pressable onPress={() => start("open")} disabled={busy} accessibilityRole="button" accessibilityLabel="빈자리는 랜덤으로 채우기"
                style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
                <Card style={{ gap: 6 }}>
                  <Row gap={10} style={{ flexWrap: "nowrap" }}>
                    <Icon name="dice" size={40} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={17} weight="bold">빈자리는 랜덤으로 채우기</T>
                      {accepted ? <T size={13} color="ink2">나 + 친구 {accepted}명</T> : null}
                    </View>
                  </Row>
                </Card>
              </Pressable>
              <Pressable onPress={() => start("friends")} disabled={busy || (member && accepted < 1)} accessibilityRole="button" accessibilityLabel="친구끼리만 팀 꾸리기"
                style={({ pressed }) => ({ opacity: member && accepted < 1 ? 0.5 : pressed ? 0.85 : 1 })}>
                <Card style={{ gap: 6 }}>
                  <Row gap={10} style={{ flexWrap: "nowrap" }}>
                    <Icon name="handshake" size={40} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T size={17} weight="bold">친구끼리만</T>
                      {member && accepted < 1 ? <T size={13} color="ink2">수락한 친구가 필요해요</T> : null}
                    </View>
                  </Row>
                </Card>
              </Pressable>
            </>
          ) : null}
        </>
      ) : (
        <>
          {/* 우리 팀: 언덕 위에 모인 팀원 */}
          <View style={{ height: 188, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: c.line, backgroundColor: c.goldSoft,
            experimental_backgroundImage: `linear-gradient(180deg, ${c.accentSoft} 0%, ${c.goldSoft} 100%)`, padding: 18, gap: 18, ...shadow(c, 1) }}>
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 76 }}><Svg width="100%" height={76} viewBox="0 0 340 76" preserveAspectRatio="none">
              <Path d="M0 4 C90 -6 190 8 270 36 L340 60 V76 H0 Z" fill={c.accent} opacity={0.2} />
              <Path d="M10 76 C30 36 110 24 180 26 C250 28 300 40 340 48 V76 Z" fill={c.accent} opacity={0.28} />
            </Svg></View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <T size={16} weight="bold">우리 팀   {team.members.length} / {TEAM_MAX}</T>
              <T size={13} color="ink2">{team.mode === "friends" ? "친구끼리" : "빈자리 자동 매칭"}</T>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around" }}>
              {Array.from({ length: TEAM_MAX }, (_, i) => {
                const m = team.members[i];
                return m ? (
                  <View key={i} accessible accessibilityLabel={m.nickname} style={{ borderRadius: 40, ...shadow(c, 2) }}><Avatar id={avatars[i]} name={m.nickname} size={62} /></View>
                ) : (
                  <View key={i} accessible accessibilityLabel="빈자리" style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.muted, backgroundColor: c.paper + "99", alignItems: "center", justifyContent: "center" }}>
                    <T size={20} color="ink2" style={{ lineHeight: 26 }}>+</T>
                  </View>
                );
              })}
            </View>
          </View>

          {/* 주간 목표 */}
          <Card style={{ gap: 12 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <T size={17} weight="bold">이번 주 팀 목표</T>
              <T size={13} color="muted">{short(s.week.start)} – {short(s.week.end)}</T>
            </Row>
            <Row style={{ justifyContent: "space-between" }}>
              {team.progress.done ? <T size={28} weight="bold" color="accent">완료</T> : <T size={28} weight="bold">{team.progress.total}<T size={14} weight="semibold" color="ink2">  / {team.progress.goal} XP</T></T>}
              {!team.progress.active ? (
                <View style={{ backgroundColor: c.accentSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <T size={12} weight="bold" color="accent">{TEAM_MIN}명부터 시작</T>
                </View>
              ) : null}
            </Row>
            <View style={{ height: 9, borderRadius: 5, backgroundColor: c.chip, overflow: "hidden" }}>
              <View style={{ width: `${Math.min(100, (team.progress.total / team.progress.goal) * 100)}%`, height: "100%", borderRadius: 5, backgroundColor: c.accent, ...(c.grad.accent ? { experimental_backgroundImage: c.grad.accent } : null) }} />
            </View>
            <Btn variant="accent" loading={busy && team.canClaim} disabled={!team.canClaim}
              title={me?.claimed ? "이번 주 보상 받음" : team.progress.done && !team.canClaim && !s.preview ? `내 XP ${TEAM_MIN_CONTRIBUTION}부터 보상` : `보상${team.canClaim ? " 받기" : ""} · 톱니바퀴 ${team.reward.gears} + ${team.reward.xp} XP`}
              onPress={() => act(claimTeamReward, "보상을 받았어요!")} />
          </Card>

          {/* 팀원 기여도 + 친구 초대 */}
          <Card style={{ gap: 12 }}>
            <T size={17} weight="bold">이번 주 팀원 기여도</T>
            {team.members.map((m, i) => (
              <Row key={i} gap={10} style={{ flexWrap: "nowrap" }}>
                <Avatar id={avatars[i]} name={m.nickname} size={34} />
                <T size={15} numberOfLines={1} style={{ flex: 1 }}>{m.nickname}<T size={13} color="muted">{m.leader ? "  팀장" : ""}{m.me ? "  나" : ""}</T></T>
                <T size={15} weight="bold">{m.weekXp} XP</T>
              </Row>
            ))}
            {room > 0 && !s.preview ? (
              <>
                <Btn title={`친구 초대하기 · 빈자리 ${room}`} onPress={openInvite} />
              </>
            ) : null}
          </Card>

          <Btn title="팀 나가기" variant="ghost" size="sm" onPress={() => (member ? act(leaveTeam, "팀에서 나왔어요.") : setPreviewMode(null))} />
        </>
      )}
      <View style={{ height: radius.md }} />
    </Screen>
  );
}
