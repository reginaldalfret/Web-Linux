# Complete Route Parity Report

Source: `docs/phase34-8-1/results/routes-visual-security.json` (`next start -p 3103`).

| Route | Edge Status | Chrome Status | `#rv-host` | Expected Content |
|---|---:|---:|---|---|
| `/` | 200 | 200 | Yes | `Debian Linux (wasm32)` |
| `/compatibility` | 200 | 200 | Yes | `Browser` |
| `/distributions` | 200 | 200 | Yes | `Debian` |
| `/desktops` | 200 | 200 | Yes | `KDE` |
| `/storage` | 200 | 200 | Yes | `OPFS` |
| `/backup` | 200 | 200 | Yes | `Backup` |
| `/docs` | 200 | 200 | Yes | `Web Linux` |
| `/wasm32` | 200 | 200 | Yes | `wasm32` |

- **Query/Hash (`/?distro=debian-wasm32#top`):** HTTP `200` in both Edge and Chrome.
- **Unknown Route (`/nonexistent-route-p3481`):** HTTP `404` in both Edge and Chrome.
- **History Navigation (`pushState` + `popstate`):** `/` -> click `Docs` -> `/docs` -> `reload()` -> `/docs` -> `goBack()` -> `/` -> `goForward()` -> `/docs` verified in both Edge and Chrome.
