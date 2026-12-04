/**
 * 직접 확인용: (뽑공 Plus 전용 테마를 뺀) 모든 테마 · 뽑기 기계 · 뽑기 배경을 무료로 바로 씀 (서버 구매 · 장착 안 거침, 이 휴대폰에만 저장)
 * 기본은 꺼짐. 켜려면 app/.env.local에 EXPO_PUBLIC_FREE_PREVIEW=1 (저장소에 올라가지 않음)
 */
export const FREE_PREVIEW = process.env.EXPO_PUBLIC_FREE_PREVIEW === "1";
