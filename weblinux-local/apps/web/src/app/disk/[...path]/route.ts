import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_DISK_DIR = path.resolve(process.cwd(), 'public', 'disk');
// Constructed dynamically so Next.js/webpack static file tracing never scans host D:\weblinux-disks at build time
const LOCAL_D_DISK_DIR = path.resolve(process.env.WEBLINUX_DISK_DIR || ['D:', 'weblinux-disks'].join(path.sep));
const DISK_CACHE_DIR = path.resolve(process.cwd(), '.disk_cache');

function contentTypeFor(subpath: string): string {
  if (subpath.endsWith('.wasm')) return 'application/wasm';
  if (subpath.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

function safeResolve(baseDir: string, segments: string[]): string | null {
  const joined = path.join(baseDir, ...segments);
  const resolved = path.resolve(joined);
  const normalizedBase = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;
  if (resolved !== baseDir && !resolved.startsWith(normalizedBase)) {
    return null;
  }
  return resolved;
}

function serveBufferWithRange(
  buf: Buffer,
  contentType: string,
  rangeHeader: string | null,
  method: string,
  extraHeaders: Record<string, string> = {}
): Response {
  const total = buf.length;
  const baseHeaders: Record<string, string> = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    ...extraHeaders,
  };

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (match) {
      let start = match[1] ? Number.parseInt(match[1], 10) : 0;
      let end = match[2] ? Number.parseInt(match[2], 10) : total - 1;
      if (!match[1] && match[2]) {
        const suffix = Number.parseInt(match[2], 10);
        start = Math.max(0, total - suffix);
        end = total - 1;
      }
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        return new Response(null, {
          status: 416,
          headers: { ...baseHeaders, 'Content-Range': `bytes */${total}` },
        });
      }
      end = Math.min(end, total - 1);
      const slice = buf.subarray(start, end + 1);
      return new Response(method === 'HEAD' ? null : new Uint8Array(slice), {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': String(slice.length),
        },
      });
    }
  }

  return new Response(method === 'HEAD' ? null : new Uint8Array(buf), {
    status: 200,
    headers: {
      ...baseHeaders,
      'Content-Length': String(total),
    },
  });
}

async function handleDiskRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path: rawSegments } = await context.params;
  if (!rawSegments || rawSegments.length === 0) {
    return new Response('Not Found', { status: 404 });
  }

  const diskSubpath = rawSegments.join('/');
  const rangeHeader = req.headers.get('range');
  const contentType = contentTypeFor(diskSubpath);

  const publicCandidate = safeResolve(PUBLIC_DISK_DIR, rawSegments);
  const dDiskCandidate = safeResolve(LOCAL_D_DISK_DIR, rawSegments);

  const localFile =
    publicCandidate && fs.existsSync(publicCandidate) && fs.statSync(publicCandidate).isFile()
      ? publicCandidate
      : dDiskCandidate && fs.existsSync(dDiskCandidate) && fs.statSync(dDiskCandidate).isFile()
      ? dDiskCandidate
      : null;

  if (localFile) {
    const fileBuf = fs.readFileSync(localFile);
    return serveBufferWithRange(fileBuf, contentType, rangeHeader, req.method, {
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
  }

  const targetUrl = `https://plasmaontheweb.com/disk/${diskSubpath}`;
  if (diskSubpath.endsWith('manifest.json')) {
    try {
      const remoteRes = await fetch(targetUrl, { cache: 'no-store' });
      if (!remoteRes.ok) {
        return new Response(`Remote manifest returned status ${remoteRes.status}`, {
          status: remoteRes.status,
        });
      }
      const manifest = (await remoteRes.json()) as Record<string, unknown>;
      delete manifest.base;
      const body = Buffer.from(JSON.stringify(manifest));
      return serveBufferWithRange(body, 'application/json; charset=utf-8', rangeHeader, req.method, {
        'Cache-Control': 'no-store',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return new Response(`Manifest fetch failed: ${msg}`, { status: 502 });
    }
  }

  const cacheFileName = rawSegments.join('_').replace(/[^a-zA-Z0-9._-]/g, '_');
  const localCacheFile = path.join(DISK_CACHE_DIR, cacheFileName);
  if (fs.existsSync(localCacheFile) && fs.statSync(localCacheFile).isFile()) {
    const cachedBuf = fs.readFileSync(localCacheFile);
    return serveBufferWithRange(cachedBuf, contentType, rangeHeader, req.method, {
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
  }

  try {
    const remoteRes = await fetch(targetUrl);
    if (!remoteRes.ok) {
      return new Response(`Remote chunk returned ${remoteRes.status}`, { status: remoteRes.status });
    }
    const chunkBuf = Buffer.from(await remoteRes.arrayBuffer());
    try {
      fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
      fs.writeFileSync(localCacheFile, chunkBuf);
    } catch {
      // Non-fatal cache write error
    }
    return serveBufferWithRange(chunkBuf, contentType, rangeHeader, req.method, {
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(`Chunk fetch failed: ${msg}`, { status: 502 });
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleDiskRequest(req, context);
}

export async function HEAD(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleDiskRequest(req, context);
}
