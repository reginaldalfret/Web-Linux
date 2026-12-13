# Client/Server Boundary Audit

- **No Server-Side Linux Execution:** `apps/web/src/app/ClientAppBoundary.tsx` isolates `App.tsx` behind `next/dynamic(..., { ssr: false })`.
- **Legacy Runtime Scripts:** `/linux.js`, `/jitcache.js`, `/display.js`, `/gpu-exec.js`, `/vdec.js`, `/hostopen.js`, `/audio.js`, and `/background.js` are injected once post-hydration (`__weblinuxLegacyScriptsInjected` guard) with `async = false`.
- **DOM Hydration Safety:** `#rv-host` (`canvas#screen` + `#display`) in `apps/web/src/app/layout.tsx` uses `suppressHydrationWarning`, preventing React #418 mismatches when `display.js` injects `#rv-bar`. Result: `0` hydration or runtime `pageErrors` in Edge and Chrome.
