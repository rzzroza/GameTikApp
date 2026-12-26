# Meme Battle design direction

Reading this as: live TikTok voting game overlay and host panel for Indonesian viewers and a solo streamer, in a risograph sticker-zine poster style. Dial: ENERGY 3 / RHYTHM 2 / MOTION 2.

## Palette (2 core + 1 accent)

| Token | Value | Why |
|---|---|---|
| Paper | `#F4E8D7` | Warm paper stands out against TikTok's dark live UI; the overlay reads like a pasted poster on the video. |
| Paper light | `#FFF9EF` | One step above paper so cards and panels sit forward without blur or glow. |
| Ink | `#17131F` | All text, outlines and hard offset shadows. Gives the printed zine identity and high contrast everywhere. |
| Accent | `#FF5B45` | Reserved for one key moment at a time: the last 5 seconds, the winning card, and the active result. |

Text is ink on paper (15:1) or ink on accent (5.95:1). Accent is never used as text on paper (2.82:1).

## Typography

- Display: Bricolage Grotesque 700/800. Expressive, slightly irregular, and readable at 32px+ on the 1080-wide stage; fits the pasted-sticker look.
- Body and UI: Plus Jakarta Sans 500/700/800. Made in Indonesia, clean at small sizes on the host panel.

## Identity motif

- Sticker zine: thick ink border, hard offset shadow (no blur), slight tilt on tags and the gift note. Every surface is flat matte.
- No background pattern: the paper color and ink frame already carry the identity, so no dot grid or gradient.
- Overlay content stays in the safe zone: x 100 to 980, y 250 to 1250 (above TikTok's comment feed). The bottom fullscreen button is a temporary streamer control that hides after first use.
- Cards are the focal point. The number badge carries identity; all cards share one paper surface so the winner's accent fill means something. Content `color` is ignored on purpose to keep the palette at three colors.

## Motion

- Card deal: 420 ms staggered entrance when cards are dealt or shuffled (including Rose). Confirms new cards arrived.
- Vote bump: 260 ms scale on the vote chip only when that card's count rises. Confirms the vote landed.
- Winner: winner card switches to accent and its vote chip reads "N suara · MENANG"; losers step back with a smaller shadow, still fully readable.
- Ranking rows: 340 ms staggered slide-in when the final ranking appears. Signals the match is over.
- Timer: progress bar drains every tick; the timer chip pulses only in the last 5 seconds.
- All motion is skipped under `prefers-reduced-motion: reduce`. Motion uses CSS and the Web Animations API only: 0 KB of extra libraries.

## Fixed palette reason

The overlay is a live broadcast surface, so its paper-and-ink identity is fixed to stay readable on a phone and consistent with the stream. A light/dark toggle would split that identity; the host panel uses the same fixed palette.
