import { Icon } from "@/components/Icon";
import { ProfileArt, SHOP_ART } from "@/components/ShopArt";
import { ShopFrame } from "@/components/ShopHeader";
import { ShopTile, ShopTiles } from "@/components/ShopTile";
import { Screen } from "@/components/ui";
import { useApp } from "@/lib/app-state";

/** 프로필 상점: 프로필 꾸미기 · 칭호 */
export default function ProfileShop() {
  const { gears } = useApp();
  return (
    <Screen>
      <ShopFrame title="프로필 상점" gears={gears}>
        <ShopTiles>
          <ShopTile to="/profile-edit" title="프로필" art={<ProfileArt />} />
          <ShopTile to="/titles" title="칭호" art={<Icon name="medal" size={SHOP_ART - 8} />} />
        </ShopTiles>
      </ShopFrame>
    </Screen>
  );
}
