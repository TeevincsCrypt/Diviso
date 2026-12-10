# Diviso announcement film

`diviso-announce-1080p.mp4`: 30 s, 1920×1080, 30 fps, H.264 + AAC, about 7 MB. Announces that Diviso is live on QDay
Aevum testnet and submitted to the DoraHacks Aevum Builder Challenge, and ends on https://usediviso.vercel.app.

Same style as the launch film ([../launch](../launch/README.md)): `announce.html` draws every frame (several launch
scenes are reused with a time offset), and `soundtrack.py` synthesises the music and sound effects (no samples).

| Time | Scene |
|---|---|
| 0–3 s | "Diviso is now live." |
| 3–6 s | Logo reveal, "Pay everyone. In one move." |
| 6–9 s | "Now live on QDay Aevum testnet." · LIVE · chain 44005 |
| 9–12.5 s | Up to 50 recipients · 1 transaction · up to 24 scheduled payments · 0 admin keys |
| 12.5–16 s | "Payroll on autopilot." The Diviso Keeper marks payments paid (illustration) |
| 16–18 s | "16 seconds after due." The real keeper release of schedule #3, tx `0x3742dd79…d747a8` ([TESTNET_PROOF.md](../../TESTNET_PROOF.md)) |
| 18–22.5 s | Submission card: live app, open source, demo video, onchain proof → Submit → "Submitted to DoraHacks. Aevum Builder Challenge" |
| 22.5–30 s | "Pay everyone. In One Move.", logo, `usediviso.vercel.app` button clicked, faucet and GitHub links |

Rebuild (needs Node + Playwright with Chromium, Python 3 + numpy, ffmpeg):

```bash
cd docs/brand/announce
python3 soundtrack.py /tmp/music.wav
ffmpeg -y -i /tmp/music.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 44100 /tmp/music_norm.wav
node render.mjs /tmp/frames 30
ffmpeg -y -framerate 30 -i /tmp/frames/f%05d.jpg -i /tmp/music_norm.wav -c:v libx264 -preset slow -crf 18 \
  -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k -af "afade=t=out:st=29.4:d=0.6" -t 30 diviso-announce-1080p.mp4
```

Open `announce.html` in a browser and press Space to preview the animation (silent) in real time.
