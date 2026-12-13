# Production Portability Report

- **Disk Root Configuration:** `apps/web/src/app/disk/[...path]/route.ts` uses `WEBLINUX_DISK_ROOT` (with `WEBLINUX_DISK_DIR` fallback) instead of assuming `D:\weblinux-disks\` on Linux servers; when unset on non-Windows hosts, it safely disables the host-drive lookup and serves `public/disk/` or upstream fallback.
- **Path & Stream Portability:** Uses `path.resolve`, `fs.realpathSync`, `fs.createReadStream`, and `Readable.toWeb` (standard Node.js 18+/22 APIs).
- **Remote VPS Deployment:** Not executed (`BLOCKED` — no remote VPS host or SSH credentials configured in this local environment). Local production server (`next start -p 3103`) verified end-to-end.
