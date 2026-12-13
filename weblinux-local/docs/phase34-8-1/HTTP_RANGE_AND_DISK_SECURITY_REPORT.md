# HTTP Range and Disk Security Report

Source: `apps/web/src/app/disk/[...path]/route.ts` and `docs/phase34-8-1/results/routes-visual-security.json`.

## 1. Path Traversal & Symlink Protection
All 5 traversal payloads tested against `next start -p 3103` were blocked:
- `/disk/../../etc/passwd` -> HTTP `404`
- `/disk/%2e%2e/%2e%2e/etc/passwd` -> HTTP `404`
- `/disk/..%5c..%5cpackage.json` -> HTTP `400`
- `/disk/C:/Windows/System32/drivers/etc/hosts` -> HTTP `400`
- `/disk/alpine-kde%00/integrity.json` -> HTTP `400`
`validateSegments` rejects `.`/`..`, null bytes, backslashes, slashes, drive colons, and malformed URI encoding; `safeResolveRealFile` verifies `fs.realpathSync` containment inside authorized roots (`public/disk` and `WEBLINUX_DISK_ROOT`).

## 2. Streaming, Portability & Range Handling
- **Streaming:** Local & cached disk reads use `fs.createReadStream` (`Readable.toWeb`) rather than loading multi-megabyte blobs into RAM.
- **Portability:** Configurable `WEBLINUX_DISK_ROOT` (or `WEBLINUX_DISK_DIR`) with `process.platform === 'win32'` dev default and safe `null` disablement on Linux when unset.
- **Range Verification (`/disk/alpine-kde/integrity.json`):**
  - Full `GET` -> `200`, `Accept-Ranges: bytes`, length `220`
  - `HEAD` -> `200`, `Content-Length: 220`
  - `Range: bytes=0-63` -> `206`, `Content-Range: bytes 0-63/220`, `exactMatch: true`
  - `Range: bytes=-16` -> `206`, `Content-Range: bytes 204-219/220`, `exactMatch: true`
  - `Range: bytes=999999-9999999` -> `416 Range Not Satisfiable`
