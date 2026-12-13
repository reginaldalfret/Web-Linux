# Accessibility Regression Report

Source: `docs/phase34-8-1/results/routes-visual-security.json`.
- `<html lang="en">` verified in both Edge and Chrome.
- Keyboard `Tab` navigation moves focus cleanly onto interactive `<button>` elements (`activeTag: "BUTTON"`).
- `20` native `<button>` controls verified on `/`, zero layout/color-contrast regressions introduced, and terminal `.xterm-screen` focus/input verified across all 6 distributions.
