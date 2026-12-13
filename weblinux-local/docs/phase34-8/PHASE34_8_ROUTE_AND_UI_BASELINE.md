# Phase 34.8 — Route Inventory & UI/UX Baseline

## 1. Route Inventory (Preserved in Next.js App Router)

All WebLinux application views are preserved with identical layout, styling, and interactive behavior under Next.js 15 App Router (`apps/web/src/app/`):

| Route | Next.js File | Initial View (`App.tsx`) | Status |
|---|---|---|---|
| `/` | `apps/web/src/app/page.tsx` | `landing` | Verified (HTTP 200) |
| `/compatibility` | `apps/web/src/app/compatibility/page.tsx` | `compatibility` | Verified (HTTP 200) |
| `/distributions` | `apps/web/src/app/distributions/page.tsx` | `distributions` | Verified (HTTP 200) |
| `/desktops` | `apps/web/src/app/desktops/page.tsx` | `desktops` | Verified (HTTP 200) |
| `/storage` | `apps/web/src/app/storage/page.tsx` | `storage` | Verified (HTTP 200) |
| `/backup` | `apps/web/src/app/backup/page.tsx` | `backup` | Verified (HTTP 200) |
| `/docs` | `apps/web/src/app/docs/page.tsx` | `docs` | Verified (HTTP 200) |
| `/wasm32` | `apps/web/src/app/wasm32/page.tsx` | `wasm32` | Verified (HTTP 200) |
| `/disk/[...path]` | `apps/web/src/app/disk/[...path]/route.ts` | Dynamic Range/Disk Route Handler | Verified (`206 Partial Content`) |
| `/precache-manifest.json` | `apps/web/src/app/precache-manifest.json/route.ts` | PWA Precache Manifest | Verified (HTTP 200) |

## 2. Baseline Captures (`docs/phase34-8/ui-baseline/`)

- `vite-landing-desktop.png` (1440x900, Microsoft Edge)
- `vite-landing-tablet.png` (768x1024, Microsoft Edge)
- `vite-landing-mobile.png` (390x844, Microsoft Edge)
- `vite-docs-desktop.png` (1440x900, Microsoft Edge)
- `vite-wasm32-debian-desktop.png` (1440x900, Microsoft Edge)
