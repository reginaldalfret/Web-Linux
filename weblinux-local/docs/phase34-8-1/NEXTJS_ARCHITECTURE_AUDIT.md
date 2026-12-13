# Next.js Architecture Audit

- **Authoritative Production Frontend:** Next.js `15.5.29` App Router (`apps/web/src/app/`), built via `next build` and served via `next start`. No hidden Vite server, iframe proxy, or dual router exists in production.
- **External Runtime Sharing:** `apps/web/next.config.ts` enables `experimental.externalDir: true` and `webpack.resolve.extensionAlias` so `apps/web/src/` imports `../../runtime/*` directly.
- **Client/Server Isolation:** `apps/web/src/app/ClientAppBoundary.tsx` wraps `App.tsx` in `next/dynamic(..., { ssr: false })` and injects the 8 legacy runtime scripts (`/linux.js`, `/jitcache.js`, `/display.js`, `/gpu-exec.js`, `/vdec.js`, `/hostopen.js`, `/audio.js`, `/background.js`) post-hydration.
- **Build & Lint Verification:** `npx.cmd tsc --noEmit`, `npm.cmd run lint`, and `npm.cmd run build` all pass with exit code `0`.
