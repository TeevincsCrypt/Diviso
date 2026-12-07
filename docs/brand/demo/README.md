# Diviso product demo

Two cuts:

- `diviso-demo-long-1080p.mp4`: **4:52**, the full walkthrough for judging (the challenge asks the top 5 for 3–5 minutes).
  Captions: `diviso-demo-long.en.srt`. Built from `long/` (see below).
- `diviso-demo-1080p.mp4`: 2:16, the short cut for social posts.

## Short cut

`diviso-demo-1080p.mp4`: 2:16, 1920×1080, 30 fps, H.264 + AAC. `diviso-demo.en.srt`: the same captions as a
separate file, for YouTube or X uploads.

## What it shows

Everything in it is a real transaction on QDay Aevum testnet (chain 44005), recorded in the live app at
https://usediviso.vercel.app on 7 Dec 2026, and checked on chain (see [TESTNET_PROOF.md](../../TESTNET_PROOF.md)):

| Moment | Transaction |
|---|---|
| Pay now: 1 tUSD8 to 4 recipients, 0.25 each, in one transaction | `0xbba328cb…7d41b5` (block 5,107,365) |
| Schedule #3 created: 0.4 tUSD8 to the same 4 people, due 12:24:00 UTC | `0x426259a1…8fe97c` (block 5,110,847) |
| Diviso Keeper (ERC-8004 agent #0) releases it at 12:24:16 UTC, 16 s after it was due | `0x3742dd79…d747a8` (block 5,110,896) |

Fast-forwarded parts carry a "▶▶ N×" badge. Nothing is re-enacted or mocked.

## How it was made

- **Footage:** two screen recordings of the live app (Rabby wallet). Browser tabs and the taskbar are cropped out.
- **Voice:** [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), voice `af_heart`, run locally
  through `kokoro-onnx`. The script is `script.json` (some words are spelled out so they're pronounced right; the
  captions show the normal spelling).
- **Music and sound effects:** original, synthesised from scratch with numpy (`build_audio.py`), no samples.
  The music ducks under the voice. Loudness normalised to −16 LUFS.
- **Edit, captions, title cards:** `build_video.py` (Python + Pillow + ffmpeg), using the brand fonts (Manrope,
  Inter; OFL) and the Diviso mark.

The raw recordings are not in the repo. The two scripts expect them at the paths set at the top of each file.

## Long cut (4:52)

Same recordings, voice, music and pipeline as the short cut, with longer narration (so the footage plays slower) and
these extra sections:

| Section | What's on screen |
|---|---|
| The problem | A card: paying 4 people means 4 transfers, 4 fees, no shared receipt |
| Keeper release on the explorer | Screenshot of the Aevum explorer page for `0x3742dd79…d747a8`: from the keeper wallet `0xBcAF…49Ea` to the DivisoScheduler, 4 × 0.1 tUSD8 (checked against the tx receipt logs) |
| Schedule #3 in Diviso | Screenshot of https://usediviso.vercel.app/s/3: Completed, 1 of 1 paid, 0 in escrow, released by the Diviso Keeper |
| Keeper profile | Screenshot of https://usediviso.vercel.app/agent: ERC-8004 agent #0, track record, 5.00/5 from 2 ratings |
| Safety, under the hood | Cards with the contract properties and test results from [SECURITY.md](../../SECURITY.md) and [TESTING.md](../../TESTING.md) |

The three page screenshots were taken on 7 Dec 2026 with `long/shoot.cjs` and `long/shoot2.cjs` (Playwright) and
are in `long/pages/`. The camera moves over them; they are not edited.
