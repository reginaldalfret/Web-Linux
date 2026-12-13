# Phase 34.2 — Browser E2E Report (Edge & Chrome)

- **Test Script:** [e2e-browser-qualification.mjs](file:///E:/Web-Linux/weblinux-local/tests/phase34-2/e2e-browser-qualification.mjs) executed against `http://127.0.0.1:3000/`.
- **Journeys Verified (`E2E-001`..`E2E-010`):**
  - **Microsoft Edge:** `existingDistrosOk: true`, `persistedAfterRestart: true`, `persistedAfterRefresh: true`, `pageErrors: []`.
  - **Google Chrome:** `existingDistrosOk: true`, `persistedAfterRestart: true`, `persistedAfterRefresh: true`, `pageErrors: []`.
- **Captured Evidence Screenshots (`docs/phase34-2/evidence/`):**
  `01-landing-before-boot.png`, `02-wasm32-selected.png`, `04-kernel-boot.png`, `05-shell-ready.png`, `06-uname-and-commands.png`, `07-file-created.png`, `08-persisted-after-refresh.png`, `09-stopped.png`, `10-restarted-and-persisted.png`, `11-existing-distros-preserved.png`.
- **Machine-Readable Output:** [browser-matrix.json](file:///E:/Web-Linux/weblinux-local/docs/phase34-2/results/browser-matrix.json).
