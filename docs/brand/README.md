# Diviso brand

| File | Use |
|---|---|
| `diviso-logo-original.png` | The official logo artwork as supplied (source of truth) |
| `diviso-logo.svg`, `diviso-logo-512.png` | The "D" alone, wine `#641532`, transparent background |
| `diviso-mark.svg`, `diviso-mark-512.png` | The D on its pale pink tile `#F4E8EC` (favicon, app icon, avatar) |
| `diviso-keeper.svg`, `diviso-keeper-512.png` | Diviso Keeper agent icon (mark + check badge), used as the ERC-8004 agent image |

The SVG "D" is a vector trace of the original (99.8% pixel overlap at 1254 px). The app draws the same path in
`app/src/components/Logo.tsx`; the files served by the site are in `app/public/`.

In the app the logo is used as a lockup: the bare "D" (no tile), **Diviso** in bold dark text and the line
"tUSD8 payouts on Aevum" in grey beneath it (`Wordmark` in `Logo.tsx`). On wine backgrounds the D is pale pink and
the text white. The tiled mark is only for icons (favicon, home-screen icon, agent image).

Colours: wine `#641532`, tile `#F4E8EC`. Type: Manrope (headings, wordmark), Inter (text).
