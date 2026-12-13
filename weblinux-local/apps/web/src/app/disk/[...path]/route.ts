import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLIC_DISK_DIR = path.resolve(process.cwd(), 'public', 'disk');
// Configurable via WEBLINUX_DISK_ROOT (or legacy WEBLINUX_DISK_DIR). On Linux VPS with no env set, disabled safely.
const CONFIGURED_DISK_ROOT = (() => {
  const envRoot = process.env.WEBLINUX_DISK_ROOT || process.env.WEBLINUX_DISK_DIR;
  if (envRoot && envRoot.trim()) return path.resolve(envRoot.trim());
  if (process.platform === 'win32') {
    const devDrive = String.fromCharCode(68) + ':';
    return path.resolve(devDrive, 'weblinux-disks');
  }
  return null;
})();
const DISK_CACHE_DIR = path.resolve(process.cwd(), '.disk_cache');

function contentTypeFor(subpath: string): string {
  const lower = subpath.toLowerCase();
  if (lower.endsWith('.wasm')) return 'application/wasm';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (lower.endsWith('.bin') || lower.endsWith('.img')) return 'application/octet-stream';
  return 'application/octet-stream';
}

function validateSegments(rawSegments: string[]): string[] | null {
  if (!rawSegments || rawSegments.length === 0) return null;
  const clean: string[] = [];
  for (const seg of rawSegments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(seg);
    } catch {
      return null;
    }
    if (
      !decoded ||
      decoded === '.' ||
      decoded === '..' ||
      decoded.includes('\0') ||
      decoded.includes('\\') ||
      decoded.includes('/') ||
      decoded.includes(':') ||
      decoded.includes('..')
    ) {
      return null;
    }
    clean.push(decoded);
  }
  return clean;
}

function safeResolveRealFile(baseDir: string | null, segments: string[]): string | null {
  if (!baseDir || !fs.existsSync(baseDir)) return null;
  let realBase: string;
  try {
    realBase = fs.realpathSync(baseDir);
  } catch {
    return null;
  }
  const candidate = path.resolve(realBase, ...segments);
  const normalizedBase = realBase.endsWith(path.sep) ? realBase : realBase + path.sep;
  if (!candidate.startsWith(normalizedBase)) return null;
  if (!fs.existsSync(candidate)) return null;
  try {
    const realCandidate = fs.realpathSync(candidate);
    if (!realCandidate.startsWith(normalizedBase)) return null;
    if (!fs.statSync(realCandidate).isFile()) return null;
    return realCandidate;
  } catch {
    return null;
  }
}

function baseHeadersFor(contentType: string, extraHeaders: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    ...extraHeaders,
  };
}

function parseSingleRange(rangeHeader: string, total: number): { start: number; end: number } | 'unsatisfiable' | 'invalid' {
  const trimmed = rangeHeader.trim();
  if (!/^bytes=/i.test(trimmed)) return 'invalid';
  const spec = trimmed.slice(6).trim();
  // Multi-range or empty spec -> reject cleanly
  if (!spec || spec.includes(',')) return 'unsatisfiable';
  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match) return 'unsatisfiable';
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return 'unsatisfiable';
  if (total === 0) return 'unsatisfiable';

  if (!startStr && endStr) {
    const suffix = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return 'unsatisfiable';
    const start = Math.max(0, total - suffix);
    return { start, end: total - 1 };
  }

  const start = Number.parseInt(startStr, 10);
  let end = endStr ? Number.parseInt(endStr, 10) : total - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || start > end) {
    return 'unsatisfiable';
  }
  end = Math.min(end, total - 1);
  return { start, end };
}

function streamFileWithRange(
  filePath: string,
  contentType: string,
  rangeHeader: string | null,
  method: string,
  extraHeaders: Record<string, string> = {}
): Response {
  const total = fs.statSync(filePath).size;
  const headers = baseHeadersFor(contentType, extraHeaders);

  if (rangeHeader) {
    const parsed = parseSingleRange(rangeHeader, total);
    if (parsed === 'unsatisfiable') {
      return new Response(null, {
        status: 416,
        headers: { ...headers, 'Content-Range': `bytes */${total}` },
      });
    }
    if (parsed !== 'invalid') {
      const { start, end } = parsed;
      const len = end - start + 1;
      if (method === 'HEAD') {
        return new Response(null, {
          status: 206,
          headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${total}`, 'Content-Length': String(len) },
        });
      }
      const nodeStream = fs.createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
      return new Response(webStream, {
        status: 206,
        headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${total}`, 'Content-Length': String(len) },
      });
    }
  }

  if (method === 'HEAD' || total === 0) {
    return new Response(total === 0 && method !== 'HEAD' ? new Uint8Array(0) : null, {
      status: 200,
      headers: { ...headers, 'Content-Length': String(total) },
    });
  }

  const nodeStream = fs.createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
  return new Response(webStream, {
    status: 200,
    headers: { ...headers, 'Content-Length': String(total) },
  });
}

function serveBufferWithRange(
  buf: Buffer,
  contentType: string,
  rangeHeader: string | null,
  method: string,
  extraHeaders: Record<string, string> = {}
): Response {
  const total = buf.length;
  const headers = baseHeadersFor(contentType, extraHeaders);
  if (rangeHeader) {
    const parsed = parseSingleRange(rangeHeader, total);
    if (parsed === 'unsatisfiable') {
      return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${total}` } });
    }
    if (parsed !== 'invalid') {
      const slice = buf.subarray(parsed.start, parsed.end + 1);
      return new Response(method === 'HEAD' ? null : new Uint8Array(slice), {
        status: 206,
        headers: {
          ...headers,
          'Content-Range': `bytes ${parsed.start}-${parsed.end}/${total}`,
          'Content-Length': String(slice.length),
        },
      });
    }
  }
  return new Response(method === 'HEAD' ? null : new Uint8Array(buf), {
    status: 200,
    headers: { ...headers, 'Content-Length': String(total) },
  });
}

async function handleDiskRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path: rawSegments } = await context.params;
  const safeSegments = validateSegments(rawSegments);
  if (!safeSegments) {
    return new Response('Invalid disk asset path', { status: 400 });
  }

  const diskSubpath = safeSegments.join('/');
  const rangeHeader = req.headers.get('range');
  const contentType = contentTypeFor(diskSubpath);

  const localFile =
    safeResolveRealFile(PUBLIC_DISK_DIR, safeSegments) ||
    safeResolveRealFile(CONFIGURED_DISK_ROOT, safeSegments);

  if (localFile) {
    return streamFileWithRange(localFile, contentType, rangeHeader, req.method, {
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

  const cacheFileName = safeSegments.join('_').replace(/[^a-zA-Z0-9._-]/g, '_');
  const cachedFile = safeResolveRealFile(DISK_CACHE_DIR, [cacheFileName]);
  if (cachedFile) {
    return streamFileWithRange(cachedFile, contentType, rangeHeader, req.method, {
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
      fs.writeFileSync(path.join(DISK_CACHE_DIR, cacheFileName), chunkBuf);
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
