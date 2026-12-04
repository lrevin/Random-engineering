"""그림 뽑기 기계(쿠지 · 캡슐 · 사탕)를 테마 색으로 칠하기 (slot_recolor.py와 같은 방식).
- 남색 몸통 → 테마 몸통색, 빨간 부분(간판 · 뚜껑 · 다이얼 · 사탕 기계 몸통) → 테마 강조색
- LAB 색공간에서 밝기 비율 · 색상 각도 · 채도 비율만 옮김 → 명암 · 빛 반사는 그대로
- 안에 든 쿠지 종이 · 캡슐 · 알사탕(경품)과 금색 테두리 · 크림색은 건드리지 않음 (기계마다 경품 자리를 빼고 칠함)
사용: python scripts/machine_recolor.py  (app/assets/machines/<기계>.webp → <기계>-<테마>.webp)"""
import os, sys
import cv2, numpy as np

ROOT = os.path.join(os.path.dirname(__file__), "..", "app", "assets", "machines")
# 테마별 [몸통색, 강조색]: 몸통은 slot_recolor.py TARGET(슬롯머신 몸통)과 같음, 강조는 themes.ts accent
TARGET = {
    "honey": ("#7d5429", "#d45d0e"), "sunset": ("#7a4596", "#e94e63"), "aurora": ("#158f8c", "#1b7fc4"),
    "mocha": ("#7a5540", "#b8794a"), "vermilion": ("#7a2412", "#ff5a1f"), "ocean": ("#3b74d6", "#2f7cf6"),
    "matcha": ("#6a9a55", "#d94c76"), "prism": ("#5a35b8", "#7b3ff2"), "obsidian": ("#3a3224", "#e2b04a"),
    "midnight": ("#2e3486", "#7c6cf2"), "eclipse": ("#5c1a2e", "#ff4d5e"),
}
S = 3  # 그림은 장면 좌표(347 × 372)의 3배

def lab(hexc):
    c = np.uint8([[[int(hexc[5:7], 16), int(hexc[3:5], 16), int(hexc[1:3], 16)]]])
    l, a, b = cv2.cvtColor(c, cv2.COLOR_BGR2LAB)[0, 0].astype(float)
    return l, a - 128, b - 128

def regions(kind, shape):
    """칠해도 되는 자리 (장면 좌표): (남색 자리, 빨강 자리). 경품이 보이는 창 · 유리 구슬 · 종이 칸은 뺌"""
    h, w = shape
    yy, xx = np.mgrid[0:h, 0:w] / S
    every = np.ones((h, w), bool)
    if kind == "kuji":   # 빨강은 위 간판만 (첫 줄 종이 머리가 빨강이라)
        return every, yy < 88
    if kind == "capsule":  # 캡슐이 든 창은 빼고
        window = (xx > 68) & (xx < 279) & (yy > 58) & (yy < 236)
        return ~window, ~window
    # 사탕: 유리 구슬(알사탕) 자리는 빼고 꼭지 · 몸통만
    body = (yy < 45) | (yy > 225)
    return body, body

def weight(h, s, lo, hi, smin):
    hue = np.clip(1 - np.maximum(0, np.maximum(lo - h, h - hi)) / 6, 0, 1)
    return hue * np.clip((s - smin) / 25, 0, 1)

def shift(L, src, dst):
    l0, a0, b0 = src; l1, a1, b1 = lab(dst)
    rot = np.arctan2(b1, a1) - np.arctan2(b0, a0); k = np.hypot(a1, b1) / max(1e-6, np.hypot(a0, b0))
    a, b = L[:, :, 1] - 128, L[:, :, 2] - 128
    na = (a * np.cos(rot) - b * np.sin(rot)) * k; nb = (a * np.sin(rot) + b * np.cos(rot)) * k
    nl = np.clip(L[:, :, 0] * (l1 / l0) ** 0.85, 0, 255)
    out = np.dstack([nl, np.clip(na + 128, 0, 255), np.clip(nb + 128, 0, 255)]).astype(np.uint8)
    return cv2.cvtColor(out, cv2.COLOR_LAB2BGR).astype(float)

def ref(L, m):
    """칠할 자리의 평균색 (LAB)"""
    sel = L[m > 0.8]
    return sel[:, 0].mean(), sel[:, 1].mean() - 128, sel[:, 2].mean() - 128

def recolor(kind, img, body, accent):
    bgr, alpha = img[:, :, :3], img[:, :, 3]
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(float)
    h, s = hsv[:, :, 0], hsv[:, :, 1]
    navy_ok, red_ok = regions(kind, h.shape)
    wn = weight(h, s, 100, 132, 35) * navy_ok * (alpha > 0)
    hr = np.where(h > 90, h - 180, h)  # 빨강은 0을 사이에 둠
    wr = weight(hr, s, -12, 10, 70) * red_ok * (alpha > 0)
    L = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB).astype(float)
    res = bgr.astype(float)
    for w, dst in ((wn, body), (wr, accent)):
        if w.max() <= 0: continue
        out = shift(L, ref(L, w), dst)
        res = out * w[:, :, None] + res * (1 - w[:, :, None])
    return np.dstack([res.astype(np.uint8), alpha])

if __name__ == "__main__":
    only = sys.argv[1:] or TARGET.keys()
    for kind in ("kuji", "capsule", "candy"):
        src = cv2.imread(os.path.join(ROOT, f"{kind}.webp"), cv2.IMREAD_UNCHANGED)
        for t in only:
            cv2.imwrite(os.path.join(ROOT, f"{kind}-{t}.webp"), recolor(kind, src, *TARGET[t]), [cv2.IMWRITE_WEBP_QUALITY, 88])
        print(kind)
