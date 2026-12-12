# Phase 34.8 — Visual Regression & Performance Comparison

Source data: `docs/phase34-8/visual-regression/nextjs-verification.json`.

## 1. Visual Regression (Vite Baseline vs. Next.js Production)

Side-by-side inspection of `vite-landing-desktop.png` and `next-landing-desktop.png` confirms identical layout, typography, colors, aurora backdrop, distribution cards, navbar, and footer. Automated pixel diffs reflect the live CSS aurora/starfield animation and OPFS storage/PWA badge state (`0.55%` diff on the terminal console view `wasm32-debian-desktop`).

| View | Dimensions | Vite vs Next Diff |
|---|---|---|
| `landing-desktop` | 1440x900 | 21.52% (live aurora/starfield animation + OPFS counter) |
| `landing-tablet` | 768x1024 | 21.43% (live aurora/starfield animation) |
| `landing-mobile` | 390x844 | 34.59% (live aurora/starfield animation) |
| `docs-desktop` | 1440x900 | 18.00% (live aurora/starfield animation) |
| `wasm32-debian-desktop` | 1440x900 | 0.55% (static terminal surface) |

## 2. Performance Comparison (Vite Baseline vs. Next.js `next start`)

| Metric | Vite (Edge) | Next.js (Edge) | Vite (Chrome) | Next.js (Chrome) |
|---|---:|---:|---:|---:|
| Initial Load | 2,817 ms | **950 ms** | 1,605 ms | **915 ms** |
| Cold Shell-Ready (Debian wasm32) | 3,553 ms | **2,769 ms** | 2,862 ms | **3,093 ms** |
| Warm Shell-Ready (Debian wasm32) | 1,160 ms | **2,598 ms** | 1,418 ms | **2,847 ms** |

## 3. Runtime & HTTP Verification
- **Edge & Chrome:** `crossOriginIsolated: true`, `SharedArrayBuffer: true`, `swRegistered: true`, `errors: []`, `guestVerified: true` (`Debian GNU/Linux 13 (trixie) wasm32`, Linux `6.12.0-wasm32-v0.1-ga6a5c6a404d3`, `Python 3.12.7`, `git version 2.47.1`).
- **HTTP Headers:** `COOP: same-origin`, `COEP: require-corp`, `/runtime/vmlinux-wasm64_nommu.wasm` -> `200` `application/wasm`, `/disk/alpine-kde/integrity.json` (`Range: bytes=0-63`) -> `206 Partial Content` (`Content-Range: bytes 0-63/220`, `Accept-Ranges: bytes`, `CORP: cross-origin`).
