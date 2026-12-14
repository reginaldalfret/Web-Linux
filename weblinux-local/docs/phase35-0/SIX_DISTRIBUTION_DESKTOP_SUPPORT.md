# Six-Distribution Desktop Support

Source: `docs/phase35-0/results/wayland-six-distros.json` (`next start -p 3106`).

All 6 `wasm32` distributions (`debian`, `ubuntu`, `arch`, `fedora`, `opensuse` with glibc `wasm32-hwjs-linux-gnu`; `alpine` with musl `wasm32-hwjs-linux-musl`) booted cleanly and passed multi-process `p350-wayland-compositor` + `p350-wayland-client` over `AF_UNIX` -> `/dev/fb0` in both **Microsoft Edge** and **Google Chrome** (**12/12 PASS**, `0` page errors). Full KDE Plasma 6 desktop sessions are **NOT IMPLEMENTED** yet.
