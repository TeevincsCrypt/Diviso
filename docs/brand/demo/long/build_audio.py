"""Soundtrack for the Diviso demo: original synthesised music bed + sound effects + Kokoro voiceover, ducked and mixed.

Reads timeline.json (from build_video.py) and vo/*.wav. Writes mix.wav (48 kHz stereo).
"""
import json, subprocess, sys
import numpy as np
import soundfile as sf

D = "/tmp/claude-0/s/683746152864/scratchpad/demo2"
SR = 48000
TL = json.load(open(f"{D}/timeline.json"))
DUR = TL["total"] + 0.2
N = int(SR * DUR)
rng = np.random.default_rng(11)
SEC = {s["key"]: s for s in TL["sections"]}

ML = np.zeros(N); MR = np.zeros(N)       # music
XL = np.zeros(N); XR = np.zeros(N)       # sfx
VL = np.zeros(N); VR = np.zeros(N)       # reverb send (music + sfx)


def tt(d): return np.arange(int(d * SR)) / SR
def hz(n): return 440 * 2 ** ((n - 69) / 12)


def lowpass(x, fc):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / np.sqrt(1 + (f / fc) ** 4), len(x))


def bandpass(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X * ((f > lo) & (f < hi)), len(x))


def add(bufs, sig, t0, gain=1.0, pan=0.0, verb=0.0):
    L, R = bufs; i = int(t0 * SR)
    if i >= N or i + len(sig) <= 0: return
    if i < 0: sig = sig[-i:]; i = 0
    s = sig[: N - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414
    L[i:i + len(s)] += s * l; R[i:i + len(s)] += s * r
    if verb: VL[i:i + len(s)] += s * l * verb; VR[i:i + len(s)] += s * r * verb


MUS, SFX = (ML, MR), (XL, XR)

# ---------------------------------------------------------------- instruments
def kick():
    t = tt(0.45); f = 45 + 80 * np.exp(-t * 30)
    return np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7) * 1.4)


def snap():
    t = tt(0.25); n = bandpass(rng.normal(0, 1, len(t)), 1200, 6500)
    return n * np.exp(-t * 26) * 0.45


def hat(open_=False):
    t = tt(0.22 if open_ else 0.05); n = np.diff(rng.normal(0, 1, len(t)), prepend=0)
    return n * np.exp(-t * (16 if open_ else 80)) * 0.2


def epiano(f, d):  # soft FM electric piano
    t = tt(d); mod = np.sin(2 * np.pi * f * 1.0 * t) * 1.6 * np.exp(-t * 3.5)
    s = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 1.4) + 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 4)
    return s * np.minimum(1, t / 0.004) * np.minimum(1, (d - t) / 0.08) * 0.22


def pad(freqs, d):
    t = tt(d); s = np.zeros(len(t))
    for f in freqs:
        for det in (-0.005, 0.0, 0.0052):
            ff = f * (1 + det); s += np.sin(2 * np.pi * ff * t) + 0.25 * np.sin(4 * np.pi * ff * t)
    s = lowpass(s, 2200)
    return s * np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.6) / (len(freqs) * 3) * 0.45


def bass(f, d):
    t = tt(d); s = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t)
    return s * np.minimum(1, t / 0.006) * np.exp(-t * 1.8) * np.minimum(1, (d - t) / 0.03) * 0.5


def pluck(f, d=0.3):
    t = tt(d); return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 11) * 0.2


def bell(f, d=1.4):
    t = tt(d); return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * k) for m, a, k in ((1, 1, 2.6), (2.76, 0.35, 5), (5.4, 0.15, 8))) * 0.25


def whoosh(d=0.6):
    t = tt(d); n = bandpass(rng.normal(0, 1, len(t)), 400, 6000); x = t / d
    return n * np.sin(np.pi * x ** 0.7) ** 2 * 0.3


def riser(d):
    t = tt(d); x = t / d
    return np.diff(rng.normal(0, 1, len(t)), prepend=0) * x ** 2.4 * 0.18 + np.sin(2 * np.pi * np.cumsum(220 + 900 * x ** 2) / SR) * x ** 2 * 0.06


def impact(d=1.8):
    t = tt(d); f = 36 + 60 * np.exp(-t * 9)
    return np.tanh((np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.4) + lowpass(rng.normal(0, 1, len(t)), 2000) * np.exp(-t * 6) * 0.5) * 1.3) * 0.8


def click():
    t = tt(0.025); return rng.normal(0, 1, len(t)) * np.exp(-t * 700) * 0.4 + np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 350) * 0.3


def chime(base=76):  # success: two bright notes
    s = np.zeros(int(1.6 * SR)); a = bell(hz(base), 1.4); b = bell(hz(base + 7), 1.3)
    s[: len(a)] += a; s[int(0.11 * SR): int(0.11 * SR) + len(b)] += b * 0.9
    return s


# ---------------------------------------------------------------- music: 96 BPM, | Fmaj7 | G6 | Em7 | Am7 |
BPM = 96; BEAT = 60 / BPM; BAR = 4 * BEAT
CH = [(41, (57, 60, 64, 65)), (43, (55, 59, 62, 64)), (40, (55, 59, 62, 64)), (45, (55, 57, 60, 64))]
p2 = SEC["part2"]["start"]; p3 = SEC["part3"]["start"]; outro = SEC["outro"]["start"]; paid = SEC["paid"]["start"] + SEC["paid"]["vo_at"]


def energy(t):
    """0 = pads only, 1 = light groove, 2 = full groove."""
    if t < SEC["landing"]["start"]: return 0
    if p2 - 0.3 <= t < p2 + SEC["part2"]["T"]: return 0
    if p3 - 0.3 <= t < p3 + SEC["part3"]["T"]: return 0
    if t >= outro + 5.5: return 0
    if t < p2 or t >= p3: return 1
    return 2


K, S = kick(), snap()
nbars = int(np.ceil(DUR / BAR))
for b in range(nbars):
    t0 = b * BAR; bn, ch = CH[b % 4]
    add(MUS, pad([hz(m) for m in ch], BAR + 0.1), t0, 0.9, 0, 0.5)
    for s in range(16):
        t = t0 + s * BEAT / 4
        if t >= DUR - 1.5: break
        e = energy(t)
        if e >= 1 and s % 8 == 0: add(MUS, K, t, 0.75)
        if e >= 2 and s in (6, 14) and b % 2: add(MUS, K, t, 0.45)
        if e >= 1 and s in (4, 12): add(MUS, S, t, 0.55 if e == 2 else 0.35, 0.05, 0.3)
        if e >= 1 and s % 2 == 0: add(MUS, hat(), t, 0.5 if s % 4 else 0.25, 0.25)
        if e >= 2 and s % 4 == 2: add(MUS, hat(True), t, 0.25, -0.25)
        if e >= 1 and s in (0, 6, 10):
            add(MUS, bass(hz(bn), BEAT * (1.4 if s == 0 else 0.9)), t, 0.8)
        if s in (0, 7, 10) or (e == 0 and s == 0):
            for m in ch: add(MUS, epiano(hz(m), BEAT * 2.2), t + 0.006 * (m % 3), 0.55, (m % 5 - 2) * 0.15, 0.35)
        if e >= 2 and s % 3 == 0:
            arp = [ch[0] + 12, ch[2] + 12, ch[1] + 12, ch[3] + 12, ch[2] + 24, ch[1] + 12]
            add(MUS, pluck(hz(arp[(s // 3 + b) % 6])), t, 0.5, 0.5 * (1 if s % 2 else -1), 0.45)
# final resolve on the outro
for m in (53, 57, 60, 64, 69): add(MUS, bell(hz(m + 12), 3.0), outro + 5.5, 0.22, (m % 5 - 2) * 0.2, 0.8)
add(MUS, pad([hz(m) for m in (53, 57, 60, 64)], 4.0), outro + 5.5, 1.0, 0, 0.6)

# ---------------------------------------------------------------- sound effects
add(SFX, impact(1.6), 0.55, 0.55, 0, 0.3)                                   # logo lands
add(SFX, bell(hz(81), 1.8), 0.55, 0.35, 0, 0.6)
for s in TL["sections"]:
    st = s["start"]
    if s["key"] in ("part2", "part3", "outro"):
        add(SFX, riser(1.2), st - 1.15, 0.7, 0, 0.3); add(SFX, whoosh(0.7), st - 0.2, 0.9)
    elif s["key"] not in ("agent", "landing"):
        add(SFX, whoosh(0.45), st - 0.12, 0.35, rng.uniform(-0.5, 0.5))
    for t, kind in s.get("sfx", []):
        if kind == "chime": add(SFX, click(), st + t - 0.02, 0.6, 0.2); add(SFX, chime(79), st + t, 0.55, 0, 0.5)
        if kind == "tick": add(SFX, bell(hz(88), 0.6), st + t, 0.3, 0.3, 0.4)
add(SFX, whoosh(0.6), SEC["landing"]["start"] - 0.25, 0.6)
# wallet confirmations: soft clicks during the "sign" section and the schedule deposit
for key, fr in (("wallet", (0.35, 0.7)), ("deposit", (0.3, 0.62))):
    s = SEC[key]
    for f in fr: add(SFX, click(), s["start"] + s["T"] * f, 0.55, 0.3)
add(SFX, impact(1.4), outro + 0.05, 0.35, 0, 0.3)
for i in range(3):                                                           # outro rows appear
    add(SFX, bell(hz((76, 79, 83)[i]), 0.9), outro + 0.6 + i * 0.45, 0.25, (i - 1) * 0.4, 0.5)

# ---------------------------------------------------------------- voice
vo = np.zeros(N)
for s in TL["sections"]:
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", f"{D}/vo/{s['key']}.wav", "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True)
    x = np.frombuffer(p.stdout, np.float32).astype(np.float64)
    i = int((s["start"] + s["vo_at"]) * SR); vo[i:i + len(x)] += x[: N - i]
# gentle high-pass + presence
X = np.fft.rfft(vo); f = np.fft.rfftfreq(N, 1 / SR)
X *= 1 / np.sqrt(1 + (70 / np.maximum(f, 1)) ** 4); X *= 1 + 0.25 * np.exp(-((f - 3500) / 1800) ** 2)
vo = np.fft.irfft(X, N)
vo = vo / (np.abs(vo).max() + 1e-9) * 0.9

# ducking envelope from the voice
win = int(0.03 * SR); env = np.sqrt(np.convolve(vo ** 2, np.ones(win) / win, "same"))
env = env / (env.max() + 1e-9)
att, rel = np.exp(-1 / (0.03 * SR)), np.exp(-1 / (0.45 * SR)); g = np.zeros(N); y = 0.0
envs = env[::48]; gs = np.zeros(len(envs)); a48, r48 = att ** 48, rel ** 48
for k, v in enumerate(envs):
    y = a48 * y + (1 - a48) * v if v > y else r48 * y + (1 - r48) * v; gs[k] = y
g = np.interp(np.arange(N), np.arange(len(gs)) * 48, gs)
duck = 1 - 0.62 * np.clip(g * 3.0, 0, 1)

# reverb for music/sfx
ir_t = tt(2.0)
def conv(x, ir):
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir)))); return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
irL = rng.normal(0, 1, len(ir_t)) * np.exp(-ir_t * 3.0); irR = rng.normal(0, 1, len(ir_t)) * np.exp(-ir_t * 3.0)
wL, wR = conv(VL, irL), conv(VR, irR); k = 0.22 * np.abs(VL).max() / (np.abs(wL).max() + 1e-9); wL *= k; wR *= k

t = np.arange(N) / SR
fade = np.clip((DUR - t) / 1.6, 0, 1) * np.clip(t / 0.1, 0, 1)
mpk = max(np.abs(ML).max(), np.abs(MR).max())
music_l, music_r = ML / mpk * 0.30 * duck * fade, MR / mpk * 0.30 * duck * fade
xpk = max(np.abs(XL).max(), np.abs(XR).max())
sfx_l, sfx_r = (XL + wL) / xpk * 0.42, (XR + wR) / xpk * 0.42
L = music_l + sfx_l + vo * 0.95; R = music_r + sfx_r + vo * 0.95
pk = max(np.abs(L).max(), np.abs(R).max())
L, R = np.tanh(L / pk * 1.15) * 0.9, np.tanh(R / pk * 1.15) * 0.9
sf.write(f"{D}/mix.wav", np.stack([L, R], 1).astype(np.float32), SR, subtype="PCM_24")
sf.write(f"{D}/music_only.wav", np.stack([music_l, music_r], 1).astype(np.float32), SR, subtype="PCM_24")
print("mix.wav", round(DUR, 2), "s")
