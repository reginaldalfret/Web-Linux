# Phase 31 — Browser Compatibility Report

## 1. Tested Environment

- **Primary Browser (Live E2E & 6-Distro Regression):** Microsoft Edge (Chromium) on Windows 11 (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`), viewport `1600x906`.
- **Capabilities Verified Live:**
  - Service Worker registration, activation, `navigator.serviceWorker.controller`, and offline reload.
  - `crossOriginIsolated === true` and `SharedArrayBuffer` available both online and offline.
  - WebGPU display backend (`webgpu`) + `vrend` VirGL worker execution on NVIDIA GeForce RTX 2050 (`ANGLE Direct3D11`).
  - `navigator.storage.estimate()`, `navigator.storage.persisted()`, and OPFS directory enumeration.
  - `manifest.webmanifest` served with `application/manifest+json`.

## 2. Untested Browsers on This Host

- **Mozilla Firefox:** Not installed on this Windows test host; live Firefox E2E was not executed and is not claimed.
- **Standalone Installed Window (`display: standalone`):** Configured in `manifest.webmanifest` (`display: standalone`, `start_url: "./"`, `scope: "./"`) and verified for installability readiness (`beforeinstallprompt` hook in `usePwaManager.ts`), while Playwright automated runs execute in standard Edge Chromium contexts.
