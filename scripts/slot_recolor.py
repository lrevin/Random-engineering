"""슬롯머신 그림(노을 피치 보라색)을 테마 색으로 바꿔 칠하기.
보라색 몸통 픽셀만 골라 LAB 색공간에서 밝기 차이 · 색상 각도 · 채도 비율을 옮김 → 명암 · 빛 번짐 · 반사는 그대로, 색만 바뀜.
금색 테두리 · 크림색 창 · 빨간 손잡이 · 불빛은 건드리지 않음.
사용: python scripts/slot_recolor.py  (app/assets/slot/sunset-body.webp → <테마>-body.webp)"""
import os, sys
import cv2, numpy as np

ROOT = os.path.join(os.path.dirname(__file__), "..", "app", "assets", "slot")
SRC_REF = "#7a4596"  # 노을 피치 슬롯머신 몸통 기준색 (themes.ts hero 첫 색)
# 테마별 몸통 기준색 (themes.ts 의 hero 첫 색, 없으면 slot 색을 밝힌 값)
TARGET = {
    "classic": "#34437a", "aurora": "#158f8c", "honey": "#7d5429", "midnight": "#2e3486",
    "matcha": "#6a9a55", "obsidian": "#3a3224", "prism": "#5a35b8", "eclipse": "#5c1a2e",
    "ocean": "#3b74d6", "mocha": "#7a5540", "vermilion": "#e0532a",
}

def lab(hexc):
    c = np.uint8([[[int(hexc[5:7], 16), int(hexc[3:5], 16), int(hexc[1:3], 16)]]])
    l, a, b = cv2.cvtColor(c, cv2.COLOR_BGR2LAB)[0, 0].astype(float)
    return l, a - 128, b - 128

def recolor(img, target):
    bgr, alpha = img[:, :, :3], img[:, :, 3]
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(float)
    h, s = hsv[:, :, 0], hsv[:, :, 1]
    # 보라색(색상 120~170)이면서 채도가 있는 곳만, 경계는 부드럽게
    hue_w = np.clip(1 - np.maximum(0, np.abs(h - 143) - 22) / 8, 0, 1)
    sat_w = np.clip((s - 4) / 16, 0, 1)
    w = (hue_w * sat_w)[:, :, None]
    L = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(float)
    l0, a0, b0 = lab(SRC_REF); l1, a1, b1 = lab(target)
    c0, c1 = np.hypot(a0, b0), np.hypot(a1, b1)
    rot = np.arctan2(b1, a1) - np.arctan2(b0, a0)
    a, b = L[:, :, 1] - 128, L[:, :, 2] - 128
    k = c1 / c0
    na = (a * np.cos(rot) - b * np.sin(rot)) * k
    nb = (a * np.sin(rot) + b * np.cos(rot)) * k
    nl = np.clip(L[:, :, 0] * (l1 / l0) ** 0.85, 0, 255)
    out = np.dstack([nl, np.clip(na + 128, 0, 255), np.clip(nb + 128, 0, 255)]).astype(np.uint8)
    out = cv2.cvtColor(out, cv2.COLOR_LAB2BGR).astype(float)
    res = (out * w + bgr.astype(float) * (1 - w)).astype(np.uint8)
    return np.dstack([res, alpha])

if __name__ == "__main__":
    src = cv2.imread(os.path.join(ROOT, "sunset-body.webp"), cv2.IMREAD_UNCHANGED)
    only = sys.argv[1:] or TARGET.keys()
    for t in only:
        cv2.imwrite(os.path.join(ROOT, f"{t}-body.webp"), recolor(src, TARGET[t]), [cv2.IMWRITE_WEBP_QUALITY, 92])
        print(t)
