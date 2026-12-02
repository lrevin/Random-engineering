import { useState } from "react";
import { Modal, View } from "react-native";
import { RESTORE_COST_PER_DAY } from "@/lib/economy";
import { useApp } from "@/lib/app-state";
import { inset, radius, shadow, useColors } from "@/theme";
import { GearCount } from "./TimeUpSheet";
import { Btn, T } from "./ui";
import { Icon } from "./Icon";

const md = (k: string) => `${Number(k.slice(5, 7))}월 ${Number(k.slice(8, 10))}일`;

/**
 * 앱을 열었을 때 연속 기록이 끊기기 직전이면 뜨는 창 (듀오링고 방식).
 * 마지막 공부 다음 날부터 최대 이틀이 비었으면 보호권을 쓸지 묻고, 보호권이 모자란 날은 톱니바퀴로 복구할 수 있음.
 * 사흘 이상 비었으면 이 창은 뜨지 않고 연속 기록은 처음부터 시작.
 */
export function StreakSheet() {
  const { rescue, protectStreak, restoreStreak, dismissRescue, gears, walletBusy } = useApp();
  const c = useColors();
  const [busy, setBusy] = useState(false);
  if (!rescue) return null;
  const missed = [...rescue.auto, ...rescue.restore];
  const cost = rescue.restore.length * RESTORE_COST_PER_DAY;
  const enough = gears >= cost;
  const run = async (f: () => Promise<boolean>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismissRescue} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "rgba(10,14,26,0.55)", justifyContent: "center", padding: 24 }}>
        <View style={{
          backgroundColor: c.paper, borderRadius: radius.lg, padding: 22, gap: 14, maxWidth: 420, width: "100%", alignSelf: "center",
          borderTopWidth: 5, borderTopColor: c.flame, ...shadow(c, 3),
        }}>
          <View style={{ alignItems: "center", gap: 6 }}>
            <Icon name="shield" size={60} style={{ marginBottom: 4 }} />
            <T size={21} weight="bold" center>{rescue.streak}일 연속 기록이 끊기기 직전이에요</T>
            <T size={14} color="ink2" center>
              {missed.map(md).join(", ")}에 공부하지 않았어요.{"\n"}
              {rescue.restore.length === 0
                ? `보호권 ${rescue.auto.length}개를 쓰면 연속 기록이 그대로 이어져요.`
                : rescue.auto.length
                  ? `보호권 ${rescue.auto.length}개를 쓰고, 모자란 ${rescue.restore.length}일은 톱니바퀴로 채우면 이어져요.`
                  : `보호권이 없어서 톱니바퀴로 ${rescue.restore.length}일을 채우면 이어져요.`}
            </T>
            <T size={12} color="muted" center>공부하지 않은 날이 사흘이 되면 더는 지킬 수 없어요.</T>
          </View>

          {rescue.restore.length > 0 && (
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: c.chip, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, ...inset(c) }}>
              <T size={14} color="ink2">내 톱니바퀴</T>
              <GearCount n={gears} target={false} />
            </View>
          )}

          <View style={{ gap: 10 }}>
            {rescue.restore.length === 0 ? (
              <Btn title={`보호권 ${rescue.auto.length}개 쓰기`} variant="primary" size="lg" icon={<Icon name="shield" size={22} />}
                onPress={() => run(protectStreak)} loading={busy} disabled={walletBusy} />
            ) : (
              <>
                <Btn
                  title={rescue.auto.length ? `보호권 ${rescue.auto.length}개 + 톱니바퀴 ${cost}개로 지키기` : `톱니바퀴 ${cost}개로 지키기`}
                  variant="accent" size="lg" icon={<Icon name="gear" size={22} />}
                  onPress={() => run(restoreStreak)} loading={busy} disabled={!enough || walletBusy}
                />
                {!enough && <T size={13} color="accent" center>톱니바퀴가 {cost - gears}개 부족해요</T>}
              </>
            )}
            <Btn title="안 쓸게요 (처음부터 다시 시작)" variant="outline" size="lg" onPress={dismissRescue} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
