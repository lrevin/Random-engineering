import { useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { ShopFrame } from "@/components/ShopHeader";
import { Btn, Screen, T } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { BATTLE_TICKET_COST, EXAM_TICKET_COST, FREEZE_COST, MAX_BOUGHT_TICKETS, MAX_EXAM_TICKETS, MAX_FREEZES } from "@/lib/economy";
import { addExamTicket, readExamStore } from "@/lib/exam";
import { changeGuestItem, ITEMS, useItems, type ItemId } from "@/lib/items";
import { addBoost, BOOST_COST, BOOST_MIN, canStackBoost, fmtLeft, useBoost } from "@/lib/booster";
import { radius, shadow, useColors } from "@/theme";

/** 정사각형 아이템 칸: 그림 + 개수 + 이름 + 버튼 하나 (한 줄에 두 개) */
function ItemTile({ icon, count, countTone = "ink2", title, cost, state, gears, onBuy, busy }: {
  icon: ReactNode; count: string; countTone?: "ink2" | "success"; title: string; cost: number;
  /** buy: 살 수 있음 · full: 가득 참 · unlimited: 프리미엄 무제한 · soon: 서버 준비 중 · login: 회원만 */
  state: "buy" | "full" | "unlimited" | "soon" | "login"; gears: number; onBuy: () => void; busy?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{
      width: "48%", aspectRatio: 1, gap: 6, padding: 10, borderRadius: radius.lg, borderWidth: 2, borderColor: c.line,
      borderBottomWidth: 5, borderBottomColor: c.paperEdge, backgroundColor: c.paper, alignItems: "center", ...shadow(c, 1),
    }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}>
        {icon}
        <T size={13} weight="bold" color={countTone}>{count}</T>
      </View>
      <T size={15} weight="bold" center numberOfLines={1} adjustsFontSizeToFit>{title}</T>
      {state === "buy" ? (
        <Btn title={`${cost}`} size="sm" variant="accent" icon={<Icon name="gear" size={16} />} onPress={onBuy}
          disabled={busy || gears < cost} style={{ alignSelf: "stretch" }} />
      ) : (
        <View style={{ alignSelf: "stretch", height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.chip }}>
          <T size={13} color={state === "unlimited" ? "success" : "muted"} weight="semibold" numberOfLines={1} adjustsFontSizeToFit>{{ unlimited: "뽑공 Plus 무제한", full: "가득 찼어요", soon: "준비 중", login: "로그인하면 살 수 있어요" }[state]}</T>
        </View>
      )}
    </View>
  );
}

/** 아이템 상점: 톱니바퀴로 사는 보호권 · 이용권 · 부스터 · 힌트권 · 배틀 보험 */
export default function Items() {
  const { mode, walletBusy, walletNotice, gears, freezes, buyFreeze, premium, spendGears, memberAssets, purchaseItem, refreshWallet, battleTickets, boughtTickets, buyBattleTicket } = useApp();
  const [notice, setNotice] = useState("");
  const full = freezes >= MAX_FREEZES;
  // 모의고사 1회권 (모의고사 화면에서 쓰고 오면 다시 읽음)
  const [guestExamTickets, setExamTickets] = useState(0);
  const examTickets = mode === "user" ? (memberAssets?.examTickets ?? 0) : guestExamTickets;
  useFocusEffect(useCallback(() => { if (mode === "user") void refreshWallet().catch(() => {}); else void readExamStore().then((s) => setExamTickets(s.tickets)); }, [mode, refreshWallet]));
  const examFull = examTickets >= MAX_EXAM_TICKETS;
  const buyExamTicket = async () => {
    if (examFull) return;
    if (mode === "user") { if (!await purchaseItem("exam_ticket")) return; }
    else { if (!await spendGears(EXAM_TICKET_COST)) return; setExamTickets((await addExamTicket()).tickets); }
    setNotice("모의고사 1회권을 1개 샀어요");
  };
  const boost = useBoost();
  const boostFull = !canStackBoost();
  const buyBoost = async () => {
    if (boostFull) return;
    if (mode === "user") { if (!await purchaseItem("xp_boost")) return; }
    else { if (!await spendGears(BOOST_COST)) return; addBoost(); }
    setNotice(`부스터를 켰어요. ${BOOST_MIN}분 동안 퀴즈 경험치가 2배예요`);
  };
  const ticketsFull = boughtTickets >= MAX_BOUGHT_TICKETS;
  // 변형 문제권 · 힌트권 · 배틀 보험
  const items = useItems();
  const tile = (id: ItemId, icon: IconName, title: string) => {
    const { price, max } = ITEMS[id];
    const n = items?.[id] ?? 0;
    const unlimited = id === "review_ticket" && premium;
    const state = unlimited ? "unlimited" : id === "battle_shield" && mode !== "user" ? "login" : !items ? "soon" : n >= max ? "full" : "buy";
    return (
      <ItemTile
        icon={<Icon name={icon} size={56} />} count={unlimited ? "무제한" : `${n} / ${max}개`} title={title}
        cost={price} state={state} gears={gears} busy={walletBusy}
        onBuy={async () => {
          if (mode === "user") { if (!await purchaseItem(id)) return; }
          else { if (!await spendGears(price)) return; changeGuestItem(id, 1); }
          setNotice(`${title}을 1개 샀어요`);
        }}
      />
    );
  };
  const buy = async () => {
    if (await buyFreeze()) setNotice("보호권을 1개 샀어요");
  };

  return (
    <Screen>
      <ShopFrame title="아이템 상점" gears={gears}>
      {walletNotice ? <T color="accent" center>{walletNotice}</T> : notice ? <T size={14} color="success" weight="semibold" center>{notice}</T> : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>
        <ItemTile
          icon={<Icon name="shield" size={56} />} count={`${freezes} / ${MAX_FREEZES}개`} title="연속 기록 보호권"
          cost={FREEZE_COST} state={full ? "full" : "buy"} gears={gears} onBuy={buy}
        />
        <ItemTile
          icon={<Icon name="ticket" size={56} />} count={premium ? "무제한" : `${battleTickets}개`} title="배틀권"
          cost={BATTLE_TICKET_COST} state={premium ? "unlimited" : ticketsFull ? "full" : "buy"} gears={gears}
          onBuy={async () => { if (await buyBattleTicket()) setNotice("배틀권을 1개 샀어요"); }}
        />
        <ItemTile
          icon={<Icon name="medal" size={56} />} count={premium ? "무제한" : `${examTickets} / ${MAX_EXAM_TICKETS}개`} title="모의고사 1회권"
          cost={EXAM_TICKET_COST} state={premium ? "unlimited" : examFull ? "full" : "buy"} gears={gears} onBuy={buyExamTicket} busy={walletBusy}
        />
        <ItemTile
          icon={<Icon name="bolt" size={56} />} count={boost.active ? fmtLeft(boost.left) : "꺼짐"} countTone={boost.active ? "success" : "ink2"} title="경험치 2배 부스터"
          cost={BOOST_COST} state={boostFull ? "full" : "buy"} gears={gears} onBuy={buyBoost} busy={walletBusy}
        />
        {tile("review_ticket", "remix", "변형 문제권")}
        {tile("hint", "bulb", "힌트권")}
        {tile("battle_shield", "umbrella", "배틀 보험")}
      </View>
      </ShopFrame>
    </Screen>
  );
}
