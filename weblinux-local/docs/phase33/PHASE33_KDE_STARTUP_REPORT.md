# Phase 33 — KDE Startup Report

- Preserved Full Linux Desktop as default and Quick Workspace as a separate browser-native tool runner.
- By eliminating main-thread JIT broadcast contention during Plasma/QML startup:
  - **Fedora KDE:** `191,529 ms` -> **`124,652 ms`** (**-34.9%**)
  - **openSUSE KDE:** `210,929 ms` (diag) -> **`152,489 ms`** (diag, **-27.7%**; `183,563 ms` **PASS** in full qualification)
  - **Debian KDE:** **`53,533 ms`**
  - **Arch KDE:** **`100,743 ms`**
  - **Ubuntu KDE:** **`108,330 ms`**
  - **Alpine KDE:** **`158,555 ms`**
