"""Diviso demo: cuts the two screen recordings, adds zooms, a branded frame, captions and title cards.

Writes video.mp4 (silent) and timeline.json (section times, VO starts, SFX events) for the audio mix.
"""
import glob, json, math, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

D = "/tmp/claude-0/s/683746152864/scratchpad/demo2"
FD = "/tmp/claude-0/s/683746152864/scratchpad/fonts"
UP = "/root/.claude/uploads/62e0a5ab-cf36-571d-8baa-e836ead2b34f"
SRC = {"A": glob.glob(f"{UP}/40d6813d*.mp4")[0], "B": glob.glob(f"{UP}/5c17c94e*.mp4")[0]}
FPS, W, H = 30, 1920, 1080
VX, VY, VW, VH = 160, 108, 1600, 728      # viewport on the canvas
CW, CH, CY = 1280, 582, 38                 # crop of the 1280x720 recording (no tabs, no taskbar)
FULL = (0, 0, CW, CH)
PREVIEW = "--preview" in sys.argv          # only render a few stills

WINE, ROSE, CREAM, INK = (100, 21, 50), (233, 201, 211), (244, 232, 236), (24, 10, 16)


def font(fam, w, s):
    return ImageFont.truetype(f"{FD}/{fam}-{w}.ttf", s)


VO = json.load(open(f"{D}/vo/durations.json"))
TEXT = dict(json.load(open(f"{D}/script.json")))

# Caption text as written (the TTS text spells some things out so they are pronounced right).
CAPFIX = [("Q Day", "QDay"), ("one T U S D eight", "1 tUSD8"), ("T U S D eight", "tUSD8"), ("E R C eight thousand four", "ERC-8004"),
          ("Twenty five percent", "25%"), ("zero point two five", "0.25"), ("fifty", "50"), ("sixteen seconds", "16 seconds"),
          ("agent number zero", "agent #0"), ("eighty four", "84"), ("twenty four", "24"), ("five out of five", "5 out of 5"),
          ("one of one", "1 of 1"), ("zero point one", "0.1"), ("on chain", "onchain"), ("Part one", "Part 1"), ("Part three", "Part 3"), ("on chain keeper", "onchain keeper"), ("live on chain", "live onchain"), ("four people", "four people")]

R_REVIEW = (232, 132, 800, 364)
R_RECEIPT = (222, 124, 820, 373)
R_EXPL = (10, 82, 900, 409)
R_TL = (252, 143, 760, 345)
R_BADGE = (285, 175, 690, 314)

# kind, chapter, clips [(src, a, b)], speed (None = fit to the voice), vo_at, zooms [(t, rect)], facts [(t0, t1, text)]
SECTIONS = [
    dict(key="intro", kind="card", T=4.8, vo_at=0.7),
    dict(key="problem", kind="card", T=6.0, vo_at=0.6),
    dict(key="landing", chapter="Overview", clips=[("B", 0.5, 27.0)]),
    dict(key="connect", chapter="Connect", clips=[("B", 27.5, 49.0)]),
    dict(key="form", chapter="Pay now · set up", clips=[("B", 55.5, 75.0)]),
    dict(key="addrs", chapter="Pay now · recipients", clips=[("B", 75.0, 134.0)], cap=10.0),
    dict(key="labels", chapter="Pay now · shares", clips=[("B", 134.0, 171.0)]),
    dict(key="review", chapter="Pay now · review", clips=[("B", 172.0, 196.0)],
         zooms=[(0.0, FULL), (0.8, R_REVIEW), (6.0, R_REVIEW), (7.0, (180, 220, 900, 409)), (99, (180, 220, 900, 409))]),
    dict(key="wallet", chapter="Pay now · sign", clips=[("B", 196.0, 230.0)]),
    dict(key="receipt", chapter="Receipt", clips=[("B", 231.0, 241.0)], speed=1.25,
         zooms=[(0.0, FULL), (0.9, R_RECEIPT), (99, R_RECEIPT)], facts=[(1.2, 99, "1 tUSD8 to 4 recipients · 0.25 each · one transaction")], sfx=[(0.3, "chime")]),
    dict(key="explorer", chapter="Aevum explorer", clips=[("B", 253.5, 268.0)],
         zooms=[(0.0, FULL), (1.2, R_EXPL), (99, R_EXPL)], facts=[(1.0, 99, "Tx 0xbba328cb…7d41b5 · block 5,107,365 · Success")], sfx=[(1.6, "tick")]),
    dict(key="part2", kind="card", T=3.4, vo_at=0.7),
    dict(key="sched", chapter="Schedule", clips=[("A", 7.0, 45.0)]),
    dict(key="deposit", chapter="Schedule · deposit", clips=[("A", 45.0, 76.0)],
         facts=[(2.0, 99, "Deposit held by the DivisoScheduler contract 0x2B11…9f47")]),
    dict(key="wait", chapter="Hands off", clips=[("A", 76.0, 121.0)], vo_at=3.0,
         facts=[(0.5, 99, "Payment 1 due 12:24:00 UTC · nobody presses Pay")]),
    dict(key="paid", chapter="Diviso Keeper", clips=[("A", 121.0, 124.8), ("A", 126.0, 127.5)], speed=1.25, vo_at=2.2,
         zooms=[(0.0, FULL), (3.3, FULL), (4.2, R_TL), (99, R_TL)],
         facts=[(2.3, 99, "Released 12:24:16 UTC · 16 seconds after it was due")], sfx=[(2.2, "chime")]),
    dict(key="agent", chapter="Diviso Keeper · ERC-8004 agent #0", clips=[], hold=True, speed=1.0, vo_at=0.3,
         zooms=[(0.0, R_TL), (10.0, R_BADGE), (99, R_BADGE)],
         facts=[(0.3, 99, "Keeper tx 0x3742dd79…d747a8 · block 5,110,896 · signed by 0xBcAF…49Ea")]),
    dict(key="kexpl", chapter="Aevum explorer · keeper release", still="expl", vo_at=0.5,
         zooms=[(0.0, (0, 240, 1600, 728)), (2.2, (0, 240, 1600, 728)), (3.6, (20, 560, 1200, 546)), (6.6, (20, 560, 1200, 546)), (8.0, (20, 790, 1000, 455)), (99, (20, 790, 1000, 455))],
         facts=[(3.8, 99, "From keeper 0xBcAF…49Ea · to DivisoScheduler 0x2B11…9f47 · 4 × 0.1 tUSD8")], sfx=[(3.8, "tick")]),
    dict(key="spage", chapter="Schedule #3 in Diviso", still="s3", vo_at=0.5,
         zooms=[(0.0, (0, 0, 1600, 728)), (1.2, (0, 0, 1600, 728)), (2.6, (300, 110, 1000, 455)), (7.0, (300, 110, 1000, 455)), (8.6, (330, 560, 900, 409)), (99, (330, 560, 900, 409))]),
    dict(key="apage", chapter="Diviso Keeper · public profile", still="agent", vo_at=0.5,
         zooms=[(0.0, (0, 0, 1600, 728)), (1.2, (0, 0, 1600, 728)), (2.6, (300, 130, 1000, 455)), (6.8, (300, 130, 1000, 455)), (8.2, (300, 640, 1000, 455)), (11.2, (300, 640, 1000, 455)), (12.6, (300, 930, 1000, 455)), (99, (300, 930, 1000, 455))],
         facts=[(1.0, 99, "ERC-8004 agent #0 · Identity 0x8506…b268 · Reputation 0xA5E1…22A2")]),
    dict(key="part3", kind="card", T=3.4, vo_at=0.7),
    dict(key="safety", kind="card", T=6.0, vo_at=0.6),
    dict(key="tech", kind="card", T=6.0, vo_at=0.6),
    dict(key="outro", kind="card", T=9.5, vo_at=0.6),
]
PRE_POST = 0.45, 1.05


# ---------------------------------------------------------------- timeline
def plan():
    t = 0.0
    for s in SECTIONS:
        s.setdefault("kind", "video"); s.setdefault("vo_at", PRE_POST[0]); s.setdefault("zooms", [(0, FULL)])
        s.setdefault("facts", []); s.setdefault("sfx", [])
        vo = VO[s["key"]]
        need = s["vo_at"] + vo + PRE_POST[1]
        if s["kind"] == "card":
            s["T"] = max(s["T"], need)
        elif s.get("still"):
            s["speed"] = 1.0; s["L"] = 0.0; s["T"] = need
            s["img"] = Image.open(f"{D}/pages/{s['still']}.png").convert("RGB")
        else:
            src_len = sum(b - a for _, a, b in s["clips"])
            if s.get("speed") is None:
                s["speed"] = min(s.get("cap", 6.0), max(1.0, src_len / need))
            s["L"] = src_len / s["speed"]
            s["T"] = max(s["L"], need)
        s["start"] = t
        s["N"] = int(round(s["T"] * FPS))
        t += s["N"] / FPS
    return t


TOTAL = plan()


# ---------------------------------------------------------------- static art
def vgrad(w, h, top, bot):
    a = np.linspace(0, 1, h)[:, None, None]
    g = (np.array(top)[None, None, :] * (1 - a) + np.array(bot)[None, None, :] * a)
    return np.repeat(g, w, axis=1)


def background():
    g = vgrad(W, H, (52, 10, 27), (28, 6, 15))
    yy, xx = np.mgrid[0:H, 0:W]
    glow = np.exp(-(((xx - 300) / 900) ** 2 + ((yy - 80) / 520) ** 2))[..., None]
    g = g + glow * np.array([70, 18, 40]) * 0.55
    g += np.random.default_rng(1).normal(0, 1.6, g.shape)
    return Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).convert("RGBA")


BG = background()
# soft shadow under the viewport
sh = Image.new("L", (W, H), 0)
ImageDraw.Draw(sh).rounded_rectangle((VX, VY + 18, VX + VW, VY + VH + 18), 22, fill=150)
sh = sh.filter(ImageFilter.GaussianBlur(28))
BG_V = BG.copy()
BG_V.paste(Image.new("RGBA", (W, H), (0, 0, 0, 255)), (0, 0), sh)
MASK = Image.new("L", (VW, VH), 0)
ImageDraw.Draw(MASK).rounded_rectangle((0, 0, VW - 1, VH - 1), 18, fill=255)
MARK_L = Image.open(f"{D}/assets/mark-light.png").convert("RGBA")


def mark(size, light=True):
    return MARK_L.resize((size, size), Image.LANCZOS)


def pill(text, f, fg, bg, padx=18, pady=10, radius=None, dot=None):
    tw = int(f.getlength(text)); asc, desc = f.getmetrics()
    w = tw + 2 * padx + (22 if dot else 0); h = asc + desc + 2 * pady
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius or h // 2, fill=bg)
    x = padx
    if dot:
        d.ellipse((padx, h / 2 - 5, padx + 10, h / 2 + 5), fill=dot); x += 22
    d.text((x, pady), text, font=f, fill=fg)
    return im


F_HDR = font("manrope", 800, 30)
F_CHIP = font("inter", 600, 19)
F_CAP = font("inter", 600, 38)
F_FACT = font("inter", 600, 22)
F_BADGE = font("inter", 700, 20)

HEADER = Image.new("RGBA", (W, 90), (0, 0, 0, 0))
_m = mark(40); HEADER.alpha_composite(_m, (VX, 30))
ImageDraw.Draw(HEADER).text((VX + 52, 31), "Diviso", font=F_HDR, fill=CREAM)
_net = pill("Live on QDay Aevum testnet · chain 44005 · real transactions", F_CHIP, CREAM, (255, 255, 255, 26), dot=(74, 222, 128))
HEADER.alpha_composite(_net, (VX + VW - _net.width, 30))
_chip_cache = {}


def chapter_chip(text):
    if text not in _chip_cache:
        _chip_cache[text] = pill(text.upper(), font("inter", 700, 16), ROSE, (255, 255, 255, 18), padx=14, pady=8)
    return _chip_cache[text]


def badge_ff(speed):
    label = f"{speed:.1f}×" if speed < 3 else f"{round(speed)}×"
    f = F_BADGE; tw = int(f.getlength(label)); h = 36; w = tw + 58
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), 18, fill=(20, 8, 14, 200))
    for k in (0, 1):  # two triangles = fast-forward
        x0 = 14 + k * 11; d.polygon([(x0, 11), (x0 + 11, 18), (x0, 25)], fill=CREAM)
    d.text((44, 6), label, font=f, fill=CREAM)
    return im


def fact_card(text):
    f = F_FACT; tw = int(f.getlength(text)); h = 52; w = tw + 64
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), 14, fill=(36, 9, 21, 232))
    d.rounded_rectangle((0, 0, 7, h - 1), 3, fill=(74, 222, 128))
    d.text((28, 12), text, font=f, fill=(255, 255, 255))
    return im


# ---------------------------------------------------------------- captions
def cap_text(key):
    t = TEXT[key]
    for a, b in CAPFIX:
        t = t.replace(a, b)
    return t


def chunks(text, maxlen=74):
    parts, cur = [], ""
    import re
    for sent in re.split(r"(?<=[.!?])\s+", text):
        for piece in re.split(r"(?<=[,:])\s+", sent) if len(sent) > maxlen else [sent]:
            if cur and len(cur) + 1 + len(piece) <= maxlen:
                cur += " " + piece
            else:
                if cur: parts.append(cur)
                cur = piece
        if cur: parts.append(cur); cur = ""
    return parts


CUES = []  # (t0, t1, text)
for s in SECTIONS:
    t0 = s["start"] + s["vo_at"]; dur = VO[s["key"]]
    ps = chunks(cap_text(s["key"]))
    total = sum(len(p) + 6 for p in ps)
    for p in ps:
        d = dur * (len(p) + 6) / total
        CUES.append((t0 - 0.08, t0 + d, p)); t0 += d
_cap_cache = {}


def caption_img(text):
    if text not in _cap_cache:
        f = F_CAP; maxw = 1500
        words, lines, cur = text.split(), [], ""
        for wd in words:
            if f.getlength((cur + " " + wd).strip()) <= maxw: cur = (cur + " " + wd).strip()
            else: lines.append(cur); cur = wd
        lines.append(cur)
        lh = 50; h = lh * len(lines) + 10
        im = Image.new("RGBA", (W, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
        for i, ln in enumerate(lines):
            x = (W - f.getlength(ln)) / 2
            d.text((x + 2, 4 + i * lh + 2), ln, font=f, fill=(0, 0, 0, 120))
            d.text((x, 4 + i * lh), ln, font=f, fill=(255, 255, 255, 255))
        _cap_cache[text] = im
    return _cap_cache[text]


# ---------------------------------------------------------------- cards
F_BIG = font("manrope", 800, 150); F_TAG = font("manrope", 700, 54); F_SMALL = font("inter", 500, 26)
F_H2 = font("manrope", 800, 96); F_EYE = font("inter", 700, 22); F_ROW = font("inter", 600, 30); F_MONO = font("inter", 500, 24)


def ease(x):
    x = min(1, max(0, x)); return x * x * (3 - 2 * x)


def ctext(d, y, text, f, fill, alpha=1.0, dy=0):
    x = (W - f.getlength(text)) / 2
    c = fill + (int(255 * alpha),) if len(fill) == 3 else fill
    d.text((x, y + dy), text, font=f, fill=c)


def check(d, x, y, s, fill):
    d.line([(x, y + s * 0.55), (x + s * 0.38, y + s * 0.9), (x + s, y + s * 0.12)], fill=fill, width=max(3, s // 7), joint="curve")


def kw_time(key, word, sec_vo_at):
    """When the narrator reaches `word` in this section (proportional to characters)."""
    txt = TEXT[key]; i = txt.find(word); assert i >= 0, (key, word)
    return sec_vo_at + VO[key] * i / len(txt)


SAFETY = [("No admin keys", "No owner, no fees, not upgradeable", "no owner"),
          ("Exact approvals", "Never an unlimited allowance", "Approvals"),
          ("Hard caps", "50 recipients · 24 payments", "capped"),
          ("Cancel any time", "Instant refund of the unpaid part", "cancel"),
          ("Keeper can't steal", "Only releases payments that are due", "keeper can only"),
          ("Full audit trail", "Events and stored executions, onchain", "audit trail")]
TECH = [("Contracts", "Solidity 0.8.24 · Foundry · no owner, not upgradeable", "Solidity"),
        ("Tests", "84 Foundry tests · fuzz + invariants · 4 fork tests on real tUSD8", "eighty four"),
        ("Security scan", "Slither · 0 High · 0 Medium", "Slither"),
        ("App", "React · wagmi · viem · RainbowKit · 50 unit tests · browser E2E", "React"),
        ("Keeper", "Bun + viem · GitHub Actions · started by cron-job.org", "GitHub Actions"),
        ("Source", "Open source, MIT · github.com/TeevincsCrypt/Diviso", "open source")]


def wrap(text, f, maxw):
    lines, cur = [], ""
    for wd in text.split():
        if f.getlength((cur + " " + wd).strip()) <= maxw: cur = (cur + " " + wd).strip()
        else: lines.append(cur); cur = wd
    return lines + [cur]


def header_block(d, t, out, eyebrow, title):
    a = ease(t / 0.5) * out
    d.text((VX, 120), eyebrow, font=F_EYE, fill=ROSE + (int(255 * a),))
    d.text((VX, 158 + 14 * (1 - ease(t / 0.6))), title, font=font("manrope", 800, 72), fill=CREAM + (int(255 * a),))


def card(key, t, T):
    im = BG.copy(); lay = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    out = 1 - ease((t - (T - 0.45)) / 0.45) if key != "outro" else 1.0
    if key == "intro":
        a = ease(t / 0.7) * out; m = mark(int(200 + 14 * ease(t / 1.2)))
        m2 = m.copy(); m2.putalpha(m.getchannel("A").point(lambda v: int(v * a)))
        lay.alpha_composite(m2, ((W - m.width) // 2, 230 - (m.width - 200) // 2))
        ctext(d, 470, "Diviso", F_BIG, CREAM, ease((t - 0.25) / 0.6) * out, 20 * (1 - ease((t - 0.25) / 0.6)))
        ctext(d, 665, "Pay everyone. In one move.", F_TAG, ROSE, ease((t - 0.6) / 0.6) * out, 16 * (1 - ease((t - 0.6) / 0.6)))
        ctext(d, 960, "Product demo · QDay Aevum testnet (chain 44005) · every transaction shown is real", F_SMALL, CREAM, 0.75 * ease((t - 1.0) / 0.6) * out)
    elif key == "part2":
        a = ease(t / 0.5) * out
        ctext(d, 380, "PART 2", F_EYE, ROSE, a)
        ctext(d, 430, "Payroll that pays itself.", F_H2, CREAM, a, 18 * (1 - ease(t / 0.6)))
        ctext(d, 590, "Scheduled payments, released by the Diviso Keeper", F_SMALL, CREAM, 0.8 * ease((t - 0.3) / 0.5) * out)
    elif key == "part3":
        a = ease(t / 0.5) * out
        ctext(d, 380, "PART 3", F_EYE, ROSE, a)
        ctext(d, 430, "Built to be trusted.", F_H2, CREAM, a, 18 * (1 - ease(t / 0.6)))
        ctext(d, 590, "Safety, and what's under the hood", F_SMALL, CREAM, 0.8 * ease((t - 0.3) / 0.5) * out)
    elif key == "problem":
        header_block(d, t, out, "THE PROBLEM", "Paying a team, one transfer at a time.")
        t_rows = kw_time("problem", "Four people", 0.6)
        for i in range(4):
            ai = ease((t - t_rows - i * 0.7) / 0.45) * out; y = 330 + i * 96 + 12 * (1 - ai)
            d.rounded_rectangle((VX, y, VX + VW, y + 80), 18, fill=(255, 255, 255, int(16 * ai)))
            d.text((VX + 32, y + 20), f"Transfer {i + 1} of 4", font=F_ROW, fill=(255, 255, 255, int(255 * ai)))
            d.text((VX + 420, y + 22), f"0.25 tUSD8 to Recipient {i + 1}", font=font("inter", 500, 28), fill=CREAM + (int(230 * ai),))
            fee = pill("sign + pay gas", font("inter", 600, 22), (255, 255, 255, int(255 * ai)), (233, 120, 90, int(90 * ai)))
            lay.alpha_composite(fee, (VX + VW - fee.width - 28, int(y + 18)))
        ab = ease((t - kw_time("problem", "And nobody", 0.6)) / 0.5) * out
        sm = pill("4 transactions · 4 fees · 4 chances to get it wrong · no shared receipt", font("inter", 700, 26),
                  (255, 255, 255, int(255 * ab)), (100, 21, 50, int(255 * ab)), padx=30, pady=14)
        lay.alpha_composite(sm, ((W - sm.width) // 2, 726))
    elif key in ("safety", "tech"):
        if key == "safety":
            header_block(d, t, out, "SAFETY", "Built to be trusted with payroll.")
            tw, th, gap = (VW - 2 * 24) // 3, 220, 24
            for i, (ti, sub, kw) in enumerate(SAFETY):
                ai = ease((t - kw_time(key, kw, 0.6) + 0.15) / 0.45) * out
                x = VX + (i % 3) * (tw + gap); y = 330 + (i // 3) * (th + gap) + 12 * (1 - ai)
                d.rounded_rectangle((x, y, x + tw, y + th), 22, fill=(255, 255, 255, int(16 * ai)))
                d.ellipse((x + 30, y + 30, x + 78, y + 78), fill=(74, 222, 128, int(255 * ai)))
                check(d, x + 41, y + 43, 26, (20, 60, 30, int(255 * ai)))
                d.text((x + 30, y + 100), ti, font=font("manrope", 800, 36), fill=(255, 255, 255, int(255 * ai)))
                for j, ln in enumerate(wrap(sub, font("inter", 500, 24), tw - 60)):
                    d.text((x + 30, y + 152 + j * 32), ln, font=font("inter", 500, 24), fill=ROSE + (int(230 * ai),))
        else:
            header_block(d, t, out, "UNDER THE HOOD", "Tested, open source, reproducible.")
            for i, (lab, val, kw) in enumerate(TECH):
                ai = ease((t - kw_time(key, kw, 0.6) + 0.15) / 0.45) * out; y = 320 + i * 82 + 10 * (1 - ai)
                d.rounded_rectangle((VX, y, VX + VW, y + 68), 16, fill=(255, 255, 255, int(16 * ai)))
                d.text((VX + 30, y + 17), lab.upper(), font=font("inter", 700, 22), fill=ROSE + (int(255 * ai),))
                d.text((VX + 300, y + 15), val, font=font("inter", 600, 28), fill=(255, 255, 255, int(255 * ai)))
    elif key == "outro":
        a = ease(t / 0.6)
        m = mark(84); m2 = m.copy(); m2.putalpha(m.getchannel("A").point(lambda v: int(v * a)))
        lay.alpha_composite(m2, (VX, 120)); d.text((VX + 104, 124), "Diviso", font=font("manrope", 800, 72), fill=CREAM + (int(255 * a),))
        d.text((VX, 260), "What you just saw, all on Aevum testnet:", font=F_EYE, fill=ROSE + (int(255 * a),))
        rows = [
            ("1 tUSD8 paid to 4 people in one transaction", "0xbba328cb…7d41b5 · block 5,107,365"),
            ("Scheduled payment released by the Diviso Keeper, 16 s after due", "0x3742dd79…d747a8 · block 5,110,896"),
            ("The keeper is ERC-8004 agent #0, rated 5/5 onchain", "Identity 0x8506…b268 · Reputation 0xA5E1…22A2"),
        ]
        for i, (title, sub) in enumerate(rows):
            ai = ease((t - 0.6 - i * 0.45) / 0.5); y = 320 + i * 130 + 14 * (1 - ai)
            d.rounded_rectangle((VX, y, VX + VW, y + 108), 20, fill=(255, 255, 255, int(16 * ai)))
            d.ellipse((VX + 28, y + 28, VX + 80, y + 80), fill=(74, 222, 128, int(255 * ai)))
            check(d, VX + 40, y + 42, 28, (20, 60, 30, int(255 * ai)))
            d.text((VX + 108, y + 18), title, font=F_ROW, fill=(255, 255, 255, int(255 * ai)))
            d.text((VX + 108, y + 62), sub, font=F_MONO, fill=ROSE + (int(220 * ai),))
        ab = ease((t - 2.4) / 0.6)
        url = pill("usediviso.vercel.app", font("manrope", 800, 44), (255, 255, 255, int(255 * ab)), (100, 21, 50, int(255 * ab)), padx=36, pady=18)
        lay.alpha_composite(url, ((W - url.width) // 2, 760))
        ctext(d, 1010, "Free test tokens at faucet.qday.info · open source (MIT) · built on the Aevum Starter Kit (PQA Labs)", font("inter", 500, 22), CREAM, 0.6 * ab)
    im.alpha_composite(lay)
    return im


# ---------------------------------------------------------------- video frames
def read_clips(s):
    for src, a, b in s["clips"]:
        vf = f"crop={CW}:{CH}:0:{CY},setpts=(PTS-STARTPTS)/{s['speed']},fps={FPS}"
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{a}", "-t", f"{b - a}", "-i", SRC[src], "-vf", vf, "-an",
                              "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        n = CW * CH * 3
        while True:
            buf = p.stdout.read(n)
            if len(buf) < n: break
            yield Image.frombuffer("RGB", (CW, CH), buf, "raw", "RGB", 0, 1)
        p.wait()


def zoom_rect(zooms, t):
    if t <= zooms[0][0]: return zooms[0][1]
    for (t0, r0), (t1, r1) in zip(zooms, zooms[1:]):
        if t0 <= t <= t1:
            k = ease((t - t0) / max(1e-6, t1 - t0))
            return tuple(r0[i] + (r1[i] - r0[i]) * k for i in range(4))
    return zooms[-1][1]


def compose_video(s, img, t):
    x, y, w, h = zoom_rect(s["zooms"], t)
    view = img.transform((VW, VH), Image.EXTENT, (x, y, x + w, y + h), Image.BICUBIC)
    fr = BG_V.copy(); fr.paste(view, (VX, VY), MASK)
    fr.alpha_composite(HEADER, (0, 0))
    chip = chapter_chip(s["chapter"]); fr.alpha_composite(chip, (VX + 156, 36))
    if s["speed"] >= 1.5 and t < s["L"]:
        b = badge_ff(s["speed"]); fr.alpha_composite(b, (VX + VW - b.width - 18, VY + 18))
    for t0, t1, text in s["facts"]:
        if t0 <= t <= min(t1, s["T"]):
            fc = fact_card(text); a = ease((t - t0) / 0.35)
            fc2 = fc.copy(); fc2.putalpha(fc.getchannel("A").point(lambda v: int(v * a)))
            fr.alpha_composite(fc2, (VX + 24, int(VY + VH - fc.height - 24 + 10 * (1 - a))))
    return fr


def add_captions(fr, gt):
    cur = [text for t0, t1, text in CUES if t0 <= gt <= t1 + 0.12]
    if cur:   # only the newest cue, so two never overlap at a handover
        im = caption_img(cur[-1])
        fr.alpha_composite(im, (0, VY + VH + 26 + (0 if im.height < 70 else -4)))
    return fr


def frames():
    prev = None; last_img = None
    for s in SECTIONS:
        src = read_clips(s) if s["kind"] == "video" and not s.get("still") else None
        last = last_img if s.get("hold") else None
        for i in range(s["N"]):
            t = i / FPS; gt = s["start"] + t
            if s.get("still"):
                fr = compose_video(s, s["img"], t)
            elif src is not None:
                if t < s["L"] - 0.5 / FPS:
                    nxt = next(src, None)
                    if nxt is not None: last = nxt
                fr = compose_video(s, last, t)
            else:
                fr = card(s["key"], t, s["T"])
            if s["key"] not in ("intro", "part2", "part3"):
                fr = add_captions(fr, gt)
            arr = np.asarray(fr.convert("RGB"))
            if prev is not None and i < 8 and s["kind"] == "video" and not s.get("hold"):   # short dissolve into each new section
                k = ease((i + 1) / 8); arr = (arr * k + prev * (1 - k)).astype(np.uint8)
            if i == s["N"] - 1:
                prev = arr.astype(np.float32)
                if src is not None: last_img = last
            yield gt, arr
        if src is not None:
            for _ in src: pass


if __name__ == "__main__":
    print(f"total {TOTAL:.2f}s")
    for s in SECTIONS:
        extra = f" speed {s['speed']:.2f} L {s['L']:.2f}" if s["kind"] == "video" else ""
        print(f"{s['key']:9s} start {s['start']:6.2f} T {s['T']:5.2f} vo {VO[s['key']]:5.2f}{extra}")
    json.dump({"total": TOTAL, "sections": [{k: s[k] for k in ("key", "kind", "start", "T", "vo_at", "sfx")} | {"still": bool(s.get("still"))} | {"speed": s.get("speed")} for s in SECTIONS],
               "cues": CUES}, open(f"{D}/timeline.json", "w"), indent=1)
    if PREVIEW:
        want = [float(x) for x in sys.argv[sys.argv.index("--preview") + 1].split(",")]
        for gt, arr in frames():
            if any(abs(gt - w) < 0.5 / FPS for w in want):
                Image.fromarray(arr).save(f"{D}/prev_{gt:06.2f}.png"); print("still", gt)
            if gt > max(want): break
        sys.exit()
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", f"{D}/video.mp4"],
                           stdin=subprocess.PIPE)
    n = 0
    for gt, arr in frames():
        enc.stdin.write(arr.tobytes()); n += 1
        if n % 300 == 0: print(f"{gt:6.1f}s", flush=True)
    enc.stdin.close(); enc.wait(); print("frames", n)
