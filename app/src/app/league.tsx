import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { showDialog } from "@/components/Dialog";
import { Icon } from "@/components/Icon";
import { Badge, Btn, Card, Screen, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { claimLeague, getLeague, LEAGUE_REWARDS, leagueMessage, type League } from "@/lib/league";
import { radius, useColors } from "@/theme";

const COIN = ["#f7b500", "#b9c2d3", "#c98a5a"];

/** 남은 시간: 하루보다 많으면 일, 아니면 시간 */
const leftText = (endsAt: string) => {
  const h = Math.max(0, (Date.parse(endsAt) - Date.now()) / 3600e3);
  return h >= 24 ? `${Math.floor(h / 24)}일 남음` : h >= 1 ? `${Math.floor(h)}시간 남음` : "곧 끝나요";
};

/** 주간 리그: 레벨이 비슷한 최대 20명이 이번 주 XP로 등수를 겨룸 */
export default function LeagueScreen() {
  const { mode, refreshWallet } = useApp();
  const c = useColors();
  const [league, setLeague] = useState<League | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError("");
    try { setLeague(await getLeague()); } catch (e) { setError(leagueMessage(e)); }
  }, []);
  useFocusEffect(useCallback(() => { if (mode === "user") void load(); }, [mode, load]));

  const claim = async () => {
    setBusy(true);
    try { setLeague(await claimLeague()); await refreshWallet().catch(() => {}); }
    catch (e) { showDialog({ title: "받지 못했어요", message: leagueMessage(e) }); }
    finally { setBusy(false); }
  };
  const last = league?.last;

  return (
    <Screen scroll>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T size={26} weight="bold" style={{ flex: 1 }}>주간 리그</T>
        {league && <T size={14} weight="semibold" color="accent">{leftText(league.endsAt)}</T>}
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
          <Icon name="close" size={24} color={c.muted} />
        </Pressable>
      </View>

      {mode !== "user" ? (
        <Card style={{ gap: 14, alignItems: "center", paddingVertical: 26 }}>
          <Icon name="trophy" size={56} />
          <T size={16} weight="bold" center>로그인하면 참가할 수 있어요</T>
          <Btn title="회원가입 · 로그인" variant="accent" onPress={() => router.push("/signup")} style={{ alignSelf: "stretch" }} />
        </Card>
      ) : !league ? (
        <Card style={{ alignItems: "center", gap: 14, paddingVertical: 28 }}>
          {error ? <><T color="muted" center>{error}</T><Btn title="다시 시도" onPress={() => { void load(); }} /></> : <ActivityIndicator color={c.accent} />}
        </Card>
      ) : (
        <>
          {last && last.gears > 0 && !last.claimed && (
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, borderColor: c.gold, borderWidth: 2, backgroundColor: c.goldSoft }}>
              <Icon name="trophy" size={38} />
              <T size={17} weight="bold" style={{ flex: 1 }}>지난주 {last.rank}등</T>
              <Btn title={`받기 +${last.gears}`} icon={<Icon name="gear" size={18} />} size="sm" variant="accent" loading={busy} onPress={() => { void claim(); }} />
            </Card>
          )}
          <View style={{ flexDirection: "row", gap: 10 }}>
            {LEAGUE_REWARDS.map((gears, i) => (
              <View key={i} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: c.chip }}>
                <T size={14} weight="bold" style={{ color: c.ink }}>{i + 1}등</T>
                <Icon name="gear" size={18} />
                <T size={14} weight="bold">{gears}</T>
              </View>
            ))}
          </View>
          <Card style={{ paddingVertical: 4 }}>
            {league.entries.map((e, i) => {
              const medal = e.value > 0 ? COIN[e.rank - 1] : undefined;
              return (
                <View key={i} style={{
                  flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.line,
                  ...(e.me ? { backgroundColor: c.accentSoft, marginHorizontal: -10, paddingHorizontal: 10, borderRadius: radius.sm } : null),
                }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: medal ?? "transparent" }}>
                    <T size={15} weight="bold" style={{ color: medal ? "#1d2742" : c.muted }}>{e.rank}</T>
                  </View>
                  <T size={16} weight={e.me ? "bold" : "semibold"} numberOfLines={1} style={{ flexShrink: 1 }}>{e.nickname}</T>
                  {e.me && <Badge label="나" tone="accent" />}
                  <View style={{ flex: 1 }} />
                  <T size={15} weight="bold" color="ink2">{e.value.toLocaleString()} XP</T>
                </View>
              );
            })}
          </Card>
        </>
      )}
    </Screen>
  );
}
