# 사용법: python scripts/make_machine_sfx.py app/assets/sfx  (numpy 필요)
"""그림 뽑기 기계(쿠지 · 캡슐 · 사탕) 효과음: 앱의 3.15초 연출(components/machines/PpopMachine.tsx)과 같은 시간표로 직접 합성
- 0.08~0.83초 손잡이 한 바퀴(드르륵) · 기계 흔들림 / 0.84초 배출 / 0.84~1.95초 굴러 나와 떠오름 / 1.96~2.46초 열림 / 2.22초 결과 카드
- 외부 소리 파일 없이 만들어 저작권 문제 없음
"""
import numpy as np, wave, os, sys
SR = 22050
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)
DUR = 3.3

def tt(d): return np.arange(int(SR * d)) / SR
def smooth(n): return n * n * (3 - 2 * n)
def note(n): return 440 * 2 ** ((n - 69) / 12)
def bp(x, f, q):
    """2차 대역 통과 필터"""
    w0 = 2 * np.pi * f / SR; al = np.sin(w0) / (2 * q)
    b0, b2 = al, -al; a0, a1, a2 = 1 + al, -2 * np.cos(w0), 1 - al
    b0, b2, a1, a2 = b0 / a0, b2 / a0, a1 / a0, a2 / a0
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        o = b0 * v + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o; y[i] = o
    return y
def lp(x, k):
    for _ in range(k): x = np.convolve(x, np.ones(4) / 4, mode="same")
    return x
def decay(n, r, a=0.001):
    e = np.exp(-np.arange(n) / (SR * r)); na = max(1, int(SR * a)); e[:na] *= np.linspace(0, 1, na); return e
def click(f, q=6, d=0.03, r=0.006, g=1.0):
    """딸깍: 짧은 잡음을 한 음역으로 걸러 낸 소리"""
    n = int(SR * d); return bp(rng.standard_normal(n), f, q) * decay(n, r) * g
def knock(f, d=0.09, r=0.025, g=1.0):
    """톡/쿵: 낮게 떨어지는 사인 + 짧은 잡음"""
    t = tt(d); fr = f * (1 + 0.6 * np.exp(-t * 60))
    return sm(np.sin(2 * np.pi * np.cumsum(fr) / SR) * decay(len(t), r), click(f * 3, 3, d, r * 0.4, 0.5)) * g
def bell(f, d=0.5, r=0.14, g=1.0):
    t = tt(d); ph = 2 * np.pi * f * t
    return (np.sin(ph) + 0.35 * np.sin(2.76 * ph) * np.exp(-t * 14) + 0.15 * np.sin(5.4 * ph) * np.exp(-t * 26)) * decay(len(t), r, 0.002) * g
def whoosh(d, f0, f1, g=1.0):
    """휙: 잡음 대역이 f0→f1로 움직이며 커졌다 작아짐"""
    n = int(SR * d); x = rng.standard_normal(n); y = np.zeros(n); seg = 256
    for i in range(0, n, seg):
        f = f0 + (f1 - f0) * i / n
        y[i:i + seg] = bp(x[max(0, i - 512):i + seg], f, 1.4)[-len(x[i:i + seg]):]
    return y * np.sin(np.pi * np.linspace(0, 1, n)) ** 1.5 * g
def sm(*xs):
    """길이가 다른 소리 더하기"""
    y = np.zeros(max(len(x) for x in xs))
    for x in xs: y[:len(x)] += x
    return y
def mix(parts, d=DUR):
    y = np.zeros(int(SR * d) + SR)
    for s, x in parts: i = int(s * SR); y[i:i + len(x)] += x[:len(y) - i]
    return y[:int(SR * d)]
def save(name, y, gain=0.75):
    y = y / (np.max(np.abs(y)) + 1e-9) * gain
    f = int(SR * 0.01); y[-f:] *= np.linspace(1, 0, f)
    with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((y * 32767).astype(np.int16).tobytes())

def crank_times(teeth, a=0.08, b=0.83):
    """손잡이 한 바퀴(앱과 같은 smooth 곡선)에서 톱니가 걸리는 때: 처음엔 느리게 · 가운데 빠르게 · 끝에 느리게"""
    ts = np.linspace(a, b, 4000); ang = smooth((ts - a) / (b - a)) * teeth
    return [ts[np.argmax(ang >= k)] for k in range(1, teeth)]
def rattle(a, b, count, f_lo, f_hi, g, q=5, r=0.004):
    """안에서 부딪히는 소리 (흔들림이 센 가운데일수록 많고 큼)"""
    out = []
    for _ in range(count):
        s = rng.uniform(a, b); shake = np.sin(np.pi * (s - a) / (b - a))
        out.append((s, click(rng.uniform(f_lo, f_hi), q, 0.03, r, g * (0.3 + 0.7 * shake) * rng.uniform(0.5, 1))))
    return out
def win(t0):
    """결과 카드: 반짝이는 종소리 세 음"""
    return [(t0 + i * 0.07, bell(note(n), 0.6, 0.16, (0.5 - i * 0.08) * 0.45)) for i, n in enumerate([84, 88, 91])]

# 캡슐 뽑기: 다이얼 드르륵 + 안에서 플라스틱 캡슐이 달그락 → 캡슐이 툭 떨어져 배출구에서 통통 → 뽁 열림
cap = []
cap += [(s, sm(click(1500, 4, 0.04, 0.007, 1.0), click(420, 3, 0.04, 0.012, 0.6))) for s in crank_times(14)]  # 다이얼 톱니
cap += rattle(0.1, 0.92, 70, 1800, 3600, 0.55, q=4, r=0.005)  # 캡슐끼리 달그락
cap += [(s, lp(rng.standard_normal(int(SR * 0.05)), 3) * decay(int(SR * 0.05), 0.02) * 0.35) for s in np.arange(0.12, 0.85, 0.045)]  # 굴러다니는 낮은 소리
cap += [(0.84, knock(260, 0.12, 0.03, 0.9)), (1.06, knock(300, 0.1, 0.02, 0.6)), (1.31, knock(220, 0.14, 0.035, 1.0)), (1.58, knock(330, 0.08, 0.018, 0.45))]
cap += [(1.6, whoosh(0.36, 600, 2200, 0.25))]  # 떠오름
pop = np.sin(2 * np.pi * np.cumsum(np.linspace(1100, 320, int(SR * 0.09))) / SR) * decay(int(SR * 0.09), 0.025)
cap += [(1.97, sm(pop, click(2500, 2, 0.09, 0.004, 0.6)))]  # 뽁
cap += win(2.2)
save("mc_capsule", mix(cap))

# 사탕 뽑기: 손잡이 끼릭끼릭(쇠) + 유리 구슬 안 알사탕이 차르륵 → 배출구 쇠판에 딱 · 통 → 뿅 떠오름
can = []
can += [(s, sm(click(2400, 8, 0.05, 0.01, 1.6), click(700, 5, 0.05, 0.015, 1.0))) for s in crank_times(10)]  # 쇠 톱니
can += rattle(0.1, 0.92, 110, 3500, 6500, 0.8, q=7, r=0.003)  # 알사탕이 유리에 부딪힘
can += [(0.84, sm(click(2000, 3, 0.06, 0.01, 0.7), knock(520, 0.08, 0.015, 0.5)))]  # 빠져나옴
can += [(1.27, sm(knock(900, 0.1, 0.02, 0.6), bell(1800, 0.2, 0.05, 0.3))), (1.65, sm(knock(1000, 0.08, 0.015, 0.55), bell(2000, 0.15, 0.04, 0.2)))]  # 쇠판에 딱 · 통
can += [(1.6, whoosh(0.4, 700, 2600, 0.25))]
can += win(2.2)
save("mc_candy", mix(can))

# 쿠지 뽑기: 고르는 동안 종이 칸을 훑는 톡톡 → 종이가 찍 뜯김 → 휙 날아옴 → 종이 펼치는 사락
kuji = []
kuji += [(s, sm(click(3800, 3, 0.03, 0.004, 1.0), click(1200, 2, 0.03, 0.006, 0.5))) for s in np.arange(0.134, 0.84, 1 / 15)]  # 칸 훑기
kuji += rattle(0.1, 0.9, 40, 4000, 7000, 0.25, q=2, r=0.006)  # 판이 흔들리며 종이가 팔랑
n = int(SR * 0.16)
tear = bp(rng.standard_normal(n), 3200, 1.0) * (0.5 + 0.5 * (rng.random(n) > 0.82)) * decay(n, 0.06)
kuji += [(0.84, tear * 0.8), (0.84, knock(400, 0.05, 0.01, 0.3))]  # 찍
kuji += [(1.0, whoosh(0.75, 900, 2600, 0.45))]  # 휙
n = int(SR * 0.45)
rustle = bp(rng.standard_normal(n), 2600, 0.9) * (0.4 + 0.6 * (rng.random(n) > 0.9)) * np.sin(np.pi * np.linspace(0, 1, n)) ** 0.7
kuji += [(1.96, rustle * 0.6)]  # 사락 펼침
kuji += win(2.2)
save("mc_kuji", mix(kuji))
print("machine sfx ok")
