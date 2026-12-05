# Diviso launch film

`diviso-launch-1080p.mp4`: 34 s, 1920×1080, 30 fps, H.264 + AAC, about 8 MB. Ends on "Coming soon" (no website yet).

Everything is original: the animation is drawn in `launch.html`, the music and sound effects are synthesised by
`soundtrack.py` (no samples, no third-party audio). On-screen claims are product facts only (up to 50 recipients,
1 transaction, up to 24 scheduled payments, no admin keys, ERC-8004 keeper, built on QDay Aevum); amounts are examples.

| Time | Scene |
|---|---|
| 0–3 s | "Paying your team onchain?" |
| 3–7 s | Fifty transfer cards pile up; "Wrong address?", "Out of gas.", "Who's missing?" |
| 7–9.5 s | "Then Diviso enters." Cursor selects "Diviso", clicks, zooms into the D |
| 9.5–12.5 s | Logo drawn and revealed, "One payment, divided." |
| 12.5–16.5 s | Steps: add up to 50 people · sign once · everyone's paid |
| 16.5–20 s | 1,000.00 splits into 400 / 350 / 250. "Exact amounts. One transaction." |
| 20–23.5 s | Up to 50 recipients · 1 transaction · up to 24 scheduled payments · 0 admin keys |
| 23.5–27 s | "Payroll on autopilot." The Diviso Keeper marks weekly payments paid |
| 27–29.5 s | "Built on QDay Aevum." |
| 29.5–34 s | "Pay everyone. In One Move." Logo, "Coming soon" button clicked |

Rebuild (needs Node + Playwright with Chromium, Python 3 + numpy, ffmpeg):

```bash
cd docs/brand/launch
python3 soundtrack.py /tmp/music.wav
ffmpeg -y -i /tmp/music.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 /tmp/music_norm.wav
node render.mjs /tmp/frames 30
ffmpeg -y -framerate 30 -i /tmp/frames/f%05d.jpg -i /tmp/music_norm.wav -c:v libx264 -preset slow -crf 18 \
  -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k -af "afade=t=out:st=33.4:d=0.6" -t 34 diviso-launch-1080p.mp4
```

Open `launch.html` in a browser and press Space to preview the animation (silent) in real time.
