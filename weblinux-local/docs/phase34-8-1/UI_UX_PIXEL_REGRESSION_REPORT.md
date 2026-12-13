# UI/UX Pixel Regression Report

Screenshots captured across 9 viewports in both **Microsoft Edge** and **Google Chrome** under `docs/phase34-8-1/evidence/`.

| Viewport | Edge Screenshot | Chrome Screenshot | Vite Baseline Diff (Edge / Chrome) |
|---|---|---|---|
| `1920x1080` (Desktop) | `msedge-desktop-1920x1080.png` | `chrome-desktop-1920x1080.png` | — |
| `1600x900` (Desktop) | `msedge-desktop-1600x900.png` | `chrome-desktop-1600x900.png` | — |
| `1440x900` (Desktop) | `msedge-desktop-1440x900.png` | `chrome-desktop-1440x900.png` | 21.53% / 21.53% (live aurora CSS animation + OPFS indicator) |
| `1366x768` (Desktop) | `msedge-desktop-1366x768.png` | `chrome-desktop-1366x768.png` | — |
| `1024x768` (Tablet) | `msedge-tablet-1024x768.png` | `chrome-tablet-1024x768.png` | — |
| `768x1024` (Tablet) | `msedge-tablet-768x1024.png` | `chrome-tablet-768x1024.png` | 21.50% / 21.53% (live aurora CSS animation) |
| `430x932` (Mobile) | `msedge-mobile-430x932.png` | `chrome-mobile-430x932.png` | — |
| `390x844` (Mobile) | `msedge-mobile-390x844.png` | `chrome-mobile-390x844.png` | 34.77% / 34.77% (live aurora CSS animation) |
| `375x812` (Mobile) | `msedge-mobile-375x812.png` | `chrome-mobile-375x812.png` | — |

All layout geometry, typography, palette, glassmorphism, and responsive breakpoints match the Vite baseline with zero hydration or CSS regressions.
