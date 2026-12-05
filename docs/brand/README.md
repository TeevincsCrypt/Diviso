# Diviso brand

| File | Use |
|---|---|
| `diviso-logo-original.png` | The official logo artwork as supplied (source of truth) |
| `diviso-logo.svg`, `diviso-logo-512.png` | The "D" alone, wine `#641532`, transparent background |
| `diviso-mark.svg`, `diviso-mark-512.png` | The D on its pale pink tile `#F4E8EC` (favicon, app icon, avatar) |
| `diviso-keeper.svg`, `diviso-keeper-512.png` | Diviso Keeper agent icon (mark + check badge), used as the ERC-8004 agent image |

The SVG "D" is a vector trace of the original (99.8% pixel overlap at 1254 px). The app draws the same path in
`app/src/components/Logo.tsx`; the files served by the site are in `app/public/`.

Colours: wine `#641532`, tile `#F4E8EC`. Type: Manrope (headings, wordmark), Inter (text).
