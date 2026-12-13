# Phase 34.2 — Performance Benchmark Report

## Measured Browser Timings (Real WebLinux React/Vite App)
| Scenario | Browser | Kernel Running | Shell Ready | Stop |
| --- | --- | --- | --- | --- |
| Cold Boot (`e2e`) | Edge | `2,116 ms` | `2,843 ms` | — |
| Cold Boot (`e2e`) | Chrome | `1,728 ms` | `2,378 ms` | — |
| Warm Restart (`e2e`) | Edge | — | `1,521 ms` | — |
| Warm Restart (`e2e`) | Chrome | — | `1,533 ms` | — |
| Reload Boot (`e2e`) | Edge | — | `1,519 ms` | — |
| Reload Boot (`e2e`) | Chrome | — | `1,503 ms` | — |

## 5-Trial Warm Benchmark & 10-Cycle Stability (`msedge`)
- **Warm 5-Trial `kernel-running`:** min `847 ms`, median `932 ms`, max `1,058 ms`
- **Warm 5-Trial `shell-ready`:** min `1,363 ms`, median `1,565 ms`, max `1,743 ms`
- **Warm 5-Trial `stop`:** min `55 ms`, median `66 ms`, max `67 ms`
- **10 Consecutive Cycles:** `0` errors, `iframeCountAfterStop: 0`. Full samples in [boot-metrics.json](file:///E:/Web-Linux/weblinux-local/docs/phase34-2/results/boot-metrics.json).
