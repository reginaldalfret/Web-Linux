# Interaction Regression Report

Source: `docs/phase34-8-1/results/routes-visual-security.json` & `six-distros-and-perf.json`.

- **Distribution Mode Toggle:** Clicking `Legacy RISC-V (KDE Plasma)` and switching back to `Linux 6.12 (wasm32 Native)` updated the card grid cleanly (`legacyToggleOk: true` in Edge and Chrome).
- **Navbar & History:** Clicking `Docs` updated URL to `/docs` and rendered Documentation view; browser reload, back, and forward preserved exact state.
- **Terminal Focus & Keyboard Input:** Clicking `.xterm-screen` inside `[data-testid="wasm32-host-iframe"]` and typing multi-command Linux pipelines succeeded across all 6 distributions in both Edge and Chrome with `0` console/page errors.
