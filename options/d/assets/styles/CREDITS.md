# Style library credits (option D)

All 9 style cut-outs are hair cut from **AI-generated portraits of fictional people** made for this demo
(no real people, no third-party photos). The hair was separated with the MediaPipe hair segmenter and
saved as transparent WebP. Nothing here is licensed from a stock library.

| Style | File | Source |
|---|---|---|
| Pixie | pixie.webp | AI-generated portrait (fictional) |
| Bob | bob.webp | AI-generated portrait (fictional) |
| Long waves | waves.webp | AI-generated portrait (fictional) |
| Curls | curls.webp | AI-generated portrait (fictional) |
| Braids | braids.webp | AI-generated portrait (fictional) |
| Bangs | bangs.webp | AI-generated portrait (fictional) |
| Updo | updo.webp | AI-generated portrait (fictional) |
| Afro | afro.webp | AI-generated portrait (fictional) |
| Buzz / fade | buzz.webp | AI-generated portrait (fictional) |

`styles.json` stores each style's face frame (origin, axes, face width, nose offset, pitch) and a cheek-skin
reference used for light / white-balance matching.

"Upload a photo": the visitor's photo is processed in the browser only (face landmarks + hair segmenter)
and never uploaded anywhere.
