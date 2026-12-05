import { TOWER_REWARDS } from "@/lib/tower";

// 같은 처마의 수평선을 기준으로 자른 그림이다. 높이는 원본 폭 728에 대한 비율이다.
export const art = {
  sky: require("../../../assets/tower/ascent-sky.webp"),
  stars: require("../../../assets/tower/celestial-sky.webp"),
  summit: require("../../../assets/tower/summit-festival.webp"),
  record: require("../../../assets/tower/expedition-record.webp"),
  openChest: require("../../../assets/tower/open-chest.webp"),
  deck: require("../../../assets/tower/lift-deck.webp"),
  room: require("../../../assets/tower/reading-room.webp"),
  dome: require("../../../assets/tower/dome.webp"),
  foundation: require("../../../assets/tower/foundation.webp"),
  lift: require("../../../assets/tower/lift.webp"),
  cheer: require("../../../assets/tower/cheer.webp"),
  sad: require("../../../assets/tower/sad.webp"),
};

const entrance = { dark: require("../../../assets/tower/entrance.webp"), lit: require("../../../assets/tower/entrance-lit.webp"), height: 423 };
const vault = { dark: require("../../../assets/tower/vault.webp"), lit: require("../../../assets/tower/vault-lit.webp"), height: 305 };
const bays = [
  { dark: require("../../../assets/tower/pipes.webp"), lit: require("../../../assets/tower/pipes-lit.webp"), height: 250 },
  { dark: require("../../../assets/tower/garden.webp"), lit: require("../../../assets/tower/garden-lit.webp"), height: 263 },
  { dark: require("../../../assets/tower/star.webp"), lit: require("../../../assets/tower/star-lit.webp"), height: 230 },
];

export function floorArt(floor: number) {
  if (floor === 1) return entrance;
  if (TOWER_REWARDS[floor]) return vault;
  return bays[(floor - 2) % bays.length];
}

