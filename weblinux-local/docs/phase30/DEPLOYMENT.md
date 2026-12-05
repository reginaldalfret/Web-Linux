# Web Linux Production Deployment Requirements

No production hosting configuration (`vercel.json`, `netlify.toml`, `nginx.conf`, `Dockerfile`, etc.) is bundled in this repository; `apps/web/vite.config.ts` only configures headers for local Vite development.

## Required HTTP Response Headers
Every HTML document, JavaScript worker, and WebAssembly asset served by the Web Linux origin **must** include:
```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Every subresource loaded by the page or Workers (including `/runtime/*`, `/manifests/*`, and local or external `/disk/*` image chunks) **must** also include:
```http
Cross-Origin-Resource-Policy: cross-origin
```
(or `same-origin` if hosted on the exact same origin).

For external disk image origins, additionally configure:
```http
Access-Control-Allow-Origin: <your-web-linux-origin>
Access-Control-Expose-Headers: Content-Length, Content-Range, ETag
Accept-Ranges: bytes
```

## Verification
Before public launch, run the repeatable header verification script against the target deployment URL:
```bash
node scripts/verify-deployment-headers.mjs https://your-production-domain.example
```

## Guest Networking Relay
Guest networking is disabled by default. To enable it in production, deploy an authenticated `wss://` WebSocket relay and configure `?netRelay=wss://...` (or `BootOptions.networkRelayUri` with `enableNetworking: true`). Never expose an unauthenticated `ws://` relay in production.
