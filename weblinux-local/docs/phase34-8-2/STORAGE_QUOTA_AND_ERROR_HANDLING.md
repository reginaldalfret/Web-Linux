# Storage Quota and Error Handling

- **Origin Persistence:** `wasm32-provider.js` requests `navigator.storage.persist()` best-effort without assuming unconditional browser retention.
- **QuotaExceededError Handling:** `guest-storage-worker.js` propagates `err.name`; `wasm32-provider.js` detects `QuotaExceededError` and emits `{ ok: false, status: "storage_full", error }`, which `Wasm32ConsoleView.tsx` surfaces in the OPFS status badge without corrupting the previously committed A/B slot.
- **Worker Crash / Fallback:** Worker `error` events reject pending promises cleanly without hanging the guest; if `Worker` is unavailable, `wasm32-provider.js` degrades gracefully without crashing boot.
