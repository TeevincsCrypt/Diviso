# Diviso announcement video

`diviso-announce-1080p.mp4`: 0:50, 1920×1080, 30 fps, H.264 + AAC, −16 LUFS. Announces that Diviso is live on QDay
Aevum testnet and submitted to the DoraHacks Aevum Builder Challenge, and ends on https://usediviso.vercel.app.

The clips are from the same real recordings as the product demo ([../demo](../demo/README.md)): the review step, the
receipt for `0xbba328cb…7d41b5`, and the Diviso Keeper releasing schedule #3 (`0x3742dd79…d747a8`, 16 s after due).
Voice: Kokoro-82M (`af_heart`). Music and sound effects: synthesised with numpy, no samples.

To show the DoraHacks project link on the "Submitted" card, run `DORA_URL=https://dorahacks.io/buidl/… python3 build_video.py`,
then `build_audio.py`, then mux as in the demo README.
