"""Original soundtrack + sound effects for the Diviso launch film, synthesised from scratch (no samples).

120 BPM, A minor (Am - F - C - G), 34 s. Event times match launch.html. Writes a 44.1 kHz stereo WAV.
Usage: python3 soundtrack.py out.wav
"""
import sys, wave
import numpy as np

SR = 44100
DUR = 34.6
N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)          # dry bus
VL = np.zeros(N); VR = np.zeros(N)        # reverb send
duck = np.ones(N)                          # sidechain envelope (kick)
BEAT = 0.5


def add(sig, t0, gain=1.0, pan=0.0, verb=0.0):
    i = int(t0 * SR)
    if i >= N or i + len(sig) <= 0:
        return
    s = sig[: max(0, N - i)] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(s)] += s * l * 1.414; R[i:i + len(s)] += s * r * 1.414
    if verb:
        VL[i:i + len(s)] += s * l * verb; VR[i:i + len(s)] += s * r * verb


def tt(d):
    return np.arange(int(d * SR)) / SR


def lowpass(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / np.sqrt(1 + (f / fc) ** 4), len(x))


def bandpass(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * ((f > lo) & (f < hi)), len(x))


def hz(note):  # midi -> Hz
    return 440 * 2 ** ((note - 69) / 12)


# ---------------- instruments ----------------
def kick():
    t = tt(0.5); f = 42 + 95 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * 6.5)
    s[: int(0.004 * SR)] += rng.normal(0, 0.5, int(0.004 * SR))
    return np.tanh(s * 1.6)


def clap():
    t = tt(0.32); n = bandpass(rng.normal(0, 1, len(t)), 900, 5000)
    env = np.exp(-t * 18)
    for d in (0.0, 0.011, 0.022):
        env += 0.6 * np.exp(-np.clip(t - d, 0, None) * 140) * (t >= d)
    return n * env * 0.5


def hat(open_=False):
    t = tt(0.25 if open_ else 0.06); n = rng.normal(0, 1, len(t)); n = np.diff(n, prepend=0)
    return n * np.exp(-t * (14 if open_ else 70)) * 0.25


def bass(f, d):
    t = tt(d); s = sum(np.sin(2 * np.pi * f * k * t) / k * np.exp(-k * 0.35) for k in range(1, 7))
    env = np.minimum(1, t / 0.005) * np.exp(-t * 3.0) * np.minimum(1, (d - t) / 0.02)
    return s * env * 0.55


def pad(freqs, d):
    t = tt(d); s = np.zeros(len(t))
    for f in freqs:
        for det in (-0.004, 0, 0.0045):
            ff = f * (1 + det)
            s += np.sin(2 * np.pi * ff * t) + 0.3 * np.sin(4 * np.pi * ff * t) + 0.12 * np.sin(6 * np.pi * ff * t)
    env = np.minimum(1, t / 0.35) * np.minimum(1, (d - t) / 0.4)
    return s * env / (len(freqs) * 3) * 0.5


def pluck(f, d=0.22):
    t = tt(d); return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 16) * 0.3


def bell(f, d=1.2):
    t = tt(d); return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * k) for m, a, k in ((1, 1, 3), (2.76, 0.4, 5), (5.4, 0.2, 8))) * 0.25


def whoosh(d=0.55, up=True):
    t = tt(d); n = rng.normal(0, 1, len(t))
    n = bandpass(n, 300, 7000) if up else lowpass(n, 1500)
    x = t / d; env = (np.sin(np.pi * x ** (0.6 if up else 1.4))) ** 2
    return n * env * 0.35


def riser(d):
    t = tt(d); x = t / d
    n = np.diff(rng.normal(0, 1, len(t)), prepend=0) * x ** 2.2 * 0.25
    sw = np.sin(2 * np.pi * np.cumsum(180 + 1400 * x ** 2) / SR) * x ** 2 * 0.12
    return n + sw


def impact(d=2.0):
    t = tt(d); f = 34 + 70 * np.exp(-t * 9)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.2)
    noise = lowpass(rng.normal(0, 1, len(t)), 2500) * np.exp(-t * 5) * 0.6
    return np.tanh((boom + noise) * 1.4) * 0.9


def click():
    t = tt(0.03); return (rng.normal(0, 1, len(t)) * np.exp(-t * 600) * 0.6 + np.sin(2 * np.pi * 3200 * t) * np.exp(-t * 300) * 0.4)


def tick(f):
    t = tt(0.05); return np.sin(2 * np.pi * f * t) * np.exp(-t * 90) * 0.35


def pop():
    t = tt(0.12); f = 420 + 700 * (1 - np.exp(-t * 40))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 28) * 0.5


# ---------------- arrangement ----------------
CHORDS = [  # (bass midi, chord midis) per 2 s bar: Am F C G
    (45, (57, 60, 64)), (41, (53, 57, 60)), (48, (60, 64, 67)), (43, (55, 59, 62)),
]
bars = int(np.ceil(DUR / 2))
K = kick(); C = clap()

def section(t):
    if t < 2.75: return "intro"
    if t < 7.0: return "pulse"
    if t < 10.5: return "break"
    if t < 32.5: return "groove"
    return "end"

for b in range(bars):
    t0 = b * 2.0; bn, ch = CHORDS[b % 4]
    sec = section(t0 + 0.01)
    if t0 < 32.5:
        lvl = {"intro": 0.7, "pulse": 0.55, "break": 0.85, "groove": 0.6}[sec]
        add(pad([hz(m) for m in ch] + [hz(ch[0] + 12)], 2.05), t0, lvl, 0, 0.6)
    for s in range(16):  # 16ths
        t = t0 + s * 0.125
        if t >= 32.5: break
        sec = section(t)
        if sec in ("pulse", "groove") and s % 4 == 0:
            add(K, t, 0.95); i = int(t * SR); e = 1 - 0.65 * np.exp(-tt(0.4) * 9); duck[i:i + len(e)] = np.minimum(duck[i:i + len(e)], e[: max(0, N - i)])
        if sec == "groove" and s in (4, 12):
            add(C, t, 0.8, 0.05, 0.35)
        if sec in ("pulse", "groove") and s % 2 == 0:
            add(hat(), t, 0.7 if s % 4 else 0.4, 0.3)
        if sec == "pulse" and t > 5.0 and s % 2 == 1:
            add(hat(), t, 0.45, -0.3)
        if sec == "groove" and s % 4 == 2:
            add(hat(True), t, 0.45, -0.2)
        if sec in ("pulse", "groove") and s % 2 == 0:
            f = hz(bn - 12 if s % 4 == 0 else bn)
            add(bass(f, 0.23), t, 0.9 if sec == "groove" else 0.6)
        if sec in ("intro", "groove", "break") and (sec != "break" or t < 8.5):
            arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24, ch[2] + 12, ch[0] + 24, ch[1] + 12, ch[2] + 12]
            g = 0.22 if sec == "intro" else (0.3 if sec == "groove" else 0.15)
            add(pluck(hz(arp[s % 8])), t, g, 0.45 * (1 if s % 2 else -1), 0.5)

# ---------------- sound effects (times from launch.html) ----------------
add(impact(1.4), 1.4, 0.7)                                     # "onchain?" slam
for t in (2.75, 12.45, 16.5, 19.95, 20.85, 21.75, 22.65, 23.5, 26.95, 29.5):
    add(whoosh(0.55), t - 0.18, 0.9, -0.6 if t % 1 else 0.6)
for k in range(1, 51):                                         # transfer cards
    add(tick(1500 + 900 * rng.random()), 3.2 + 2.35 * (k / 50) ** 0.62, 0.5, rng.uniform(-0.7, 0.7))
for t in (5.6, 5.82, 6.04):                                    # error chips
    add(pop(), t, 0.7, rng.uniform(-0.5, 0.5))
add(whoosh(0.7, up=False), 6.35, 1.0)                          # cards fall
for i in range(3):                                             # words of "Then Diviso enters."
    add(tick(900 + 200 * i), 7.05 + 0.22 * i, 0.5)
add(click(), 8.8, 1.0, 0.2)                                    # select + click
add(riser(1.75), 8.55, 1.0, 0, 0.3)                            # zoom into the D -> logo
add(impact(2.4), 10.3, 1.0, 0, 0.3); add(bell(hz(81), 2.0), 10.3, 0.5, 0, 0.8)
for i in range(len("One payment, divided.")):                  # typing
    add(click(), 11.65 + i * (0.65 / 21), 0.18, 0.1)
for t, n in ((12.6, 76), (13.95, 79), (15.3, 84)):             # steps
    add(bell(hz(n)), t, 0.55, 0, 0.6)
for k in range(3):                                             # checks on recipients
    add(pop(), 18.62 + k * 0.1, 0.6, (k - 1) * 0.6)
for t, n in ((20.45, 76), (21.35, 79), (22.25, 83), (23.15, 84)):   # counters land
    add(pop(), t, 0.6); add(bell(hz(n), 0.8), t, 0.35, 0, 0.5)
for i, t in enumerate((24.6, 25.2, 25.8, 26.4)):               # keeper releases
    add(click(), t, 0.6, 0.4); add(bell(hz((76, 79, 83, 88)[i]), 0.9), t, 0.4, 0.3, 0.5)
add(impact(1.2), 29.6, 0.55); add(impact(1.2), 30.1, 0.55)     # "Pay everyone." / "In One Move."
add(riser(1.0), 31.5, 0.6, 0, 0.3)
add(click(), 32.45, 1.0, 0.2)                                  # "Coming soon" click
add(impact(2.2), 32.5, 1.0, 0, 0.4)
for n in (69, 72, 76, 81):                                     # final chord
    add(bell(hz(n), 1.8), 32.5, 0.35, 0, 0.9)
add(pad([hz(m) for m in (57, 60, 64, 69)], 2.0), 32.5, 0.7, 0, 0.8)

# ---------------- mix ----------------
ir_t = tt(1.8)
irL = rng.normal(0, 1, len(ir_t)) * np.exp(-ir_t * 3.2); irR = rng.normal(0, 1, len(ir_t)) * np.exp(-ir_t * 3.2)
def conv(x, ir):
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
wetL, wetR = conv(VL, irL), conv(VR, irR)
wetL *= 0.25 / (np.abs(wetL).max() + 1e-9) * np.abs(VL).max(); wetR *= 0.25 / (np.abs(wetR).max() + 1e-9) * np.abs(VR).max()
outL, outR = (L + wetL) * duck ** 0.35, (R + wetR) * duck ** 0.35
t = np.arange(N) / SR
fade = np.clip((DUR - t) / 1.0, 0, 1) * np.clip(t / 0.05, 0, 1)
outL, outR = outL * fade, outR * fade
peak = max(np.abs(outL).max(), np.abs(outR).max())
outL, outR = np.tanh(outL / peak * 1.3) * 0.89, np.tanh(outR / peak * 1.3) * 0.89
pcm = (np.stack([outL, outR], 1) * 32767).astype("<i2")
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("wrote", sys.argv[1], f"{DUR}s")
