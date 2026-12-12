# Phase 34.8 — Next.js App Router Architecture

## 1. Framework & Build Configuration
- **Framework:** Next.js `15.5.29` (App Router) with React `19.0.0`, TypeScript `~5.7.0`, Tailwind CSS v4 (`@tailwindcss/postcss`), and ESLint 9 (`eslint.config.mjs`).
- **External Runtime Compilation:** `experimental.externalDir: true` and `webpack.resolve.extensionAlias` in `apps/web/next.config.ts` compile shared TypeScript modules from `../../runtime/*` cleanly without duplicating runtime code.
- **View Component Relocation:** React view components previously in `apps/web/src/pages/` were moved to `apps/web/src/views/` so Next.js does not misinterpret them as Pages Router routes.

## 2. Client/Server Isolation
- `apps/web/src/app/ClientAppBoundary.tsx` wraps `App.tsx` with `next/dynamic(..., { ssr: false })` and injects legacy browser runtime scripts (`/linux.js`, `/jitcache.js`, `/display.js`, `/gpu-exec.js`, `/vdec.js`, `/hostopen.js`, `/audio.js`, `/background.js`) post-hydration with `async = false`.
- `apps/web/src/app/layout.tsx` preserves `#rv-host` (`canvas#screen` + `#display`) with `suppressHydrationWarning` so `display.js` DOM additions never trigger React #418 hydration errors.
- No Linux execution, WebAssembly instantiation, OPFS, or Worker logic runs during SSR.

## 3. Cross-Origin Isolation, Range Requests & PWA
- `apps/web/next.config.ts` applies `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, and `Cross-Origin-Resource-Policy: cross-origin` across `/:path*`, plus `Service-Worker-Allowed: /` on `/sw.js` and `application/manifest+json` on `/manifest.webmanifest`.
- `apps/web/src/app/disk/[...path]/route.ts` serves `public/disk/` and `D:\weblinux-disks\` (with path-traversal protection, `Accept-Ranges: bytes`, `206 Partial Content`, `Content-Range`, `application/wasm`, and upstream fallback caching).
