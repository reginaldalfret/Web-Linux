# Phase 34.2 — Regression Report

- **Existing Six Distributions Preserved:** `debian-firefox`, `ubuntu-kde-epiphany`, `arch-kde`, `opensuse-tumbleweed-kde`, `fedora-kde`, `alpine-kde` remain selectable and intact (`E2E-010` + manifest unit checks).
- **Test Suites:** All tests across `tests/phase30`, `tests/phase31`, `tests/phase32`, `tests/phase33`, `tests/phase33-closure`, `tests/phase34`, `tests/phase34-1`, and `tests/phase34-2` executed and passed (`51/51`, `0` failures).
- **TypeScript & Production Build:** `npx tsc --noEmit` and `vite build` both succeeded (`0` errors).
