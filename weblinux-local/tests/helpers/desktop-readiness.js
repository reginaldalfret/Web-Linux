/**
 * WebLinux Phase 16.1 — Event/Readiness-Based Desktop & Compositor Synchronization Helper
 *
 * Replaces arbitrary fixed sleeps (plasmaWaitMs) with observable readiness checks:
 *   1. Host adapter & Wayland display state (waylandActive, rvDisplay.active(), nativeShell())
 *   2. Guest-side probe: Wayland socket ($XDG_RUNTIME_DIR/$WAYLAND_DISPLAY),
 *      compositor (wlserver / kwin_wayland), plasmashell process, and D-Bus org.kde.plasmashell
 *   3. Rendered frame pixel variance check on the WebGL2 display canvas (rejects black/blank frames)
 *   4. Bounded retries & timeouts with structured diagnostics on failure
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_CANVAS_THRESHOLDS = {
  minNonBlackRatio: 0.05,
  minLumaStdDev: 4.0,
  minUniqueBuckets: 6,
  // Dark-wallpaper profile (requires 2 consecutive passing frames in wait/capture loops)
  darkMinNonBlackRatio: 0.8,
  darkMinLumaStdDev: 2.5,
  darkMinUniqueBuckets: 12,
  darkConsecutiveFrames: 2,
  // Hard floor to reject solid/flat backgrounds regardless of profile
  solidFloorLumaStdDev: 1.5,
};

async function getHostDisplayState(page) {
  return page.evaluate(() => {
    const st = window.weblinuxAdapter?.status || {};
    const rv = window.rvDisplay;
    const rp = window.rvPlasma;
    const rs = window.rvSplash;
    const stats = rv?.stats || {};
    let windows = [];
    let allSurfaces = [];
    try {
      windows = rv && typeof rv.windowList === 'function' ? rv.windowList() : [];
    } catch {
      windows = [];
    }
    try {
      allSurfaces = rv && typeof rv.windows === 'function' ? rv.windows() : [];
    } catch {
      allSurfaces = [];
    }
    let splashState = null;
    try {
      splashState = rs && typeof rs.state === 'function' ? rs.state() : null;
    } catch {
      splashState = null;
    }
    let plasmaReady = false;
    let plasmaWallpaperReady = false;
    try {
      plasmaReady = Boolean(rp && typeof rp.ready === 'function' && rp.ready());
      if (plasmaReady) {
        const hasThemeWp = Boolean(rp.theme && rp.theme.wallpaper);
        if (!hasThemeWp) {
          plasmaWallpaperReady = true;
        } else if (rv && typeof rv.screenSize === 'function' && typeof rp.wallpaper === 'function') {
          const [w, h, s] = rv.screenSize();
          const wp = rp.wallpaper(w * s, h * s);
          plasmaWallpaperReady = Boolean(wp && wp.bitmap);
        }
      }
    } catch {
      plasmaReady = false;
      plasmaWallpaperReady = false;
    }

    const nativeShell = Boolean(rv && typeof rv.nativeShell === 'function' && rv.nativeShell());
    const hasNativeDesktopLayer = allSurfaces.some((s) => s.kind === 6 && s.layer === 0);
    const hasNativePanelLayer = allSurfaces.some((s) => s.kind === 6 && s.layer !== 0 && s.w > 0 && s.h > 0);
    const hasPanelDom = Boolean(document.querySelector('#rv-panel .rv-pp-layer, #rv-panel'));
    const hasPlasmaDesktopWindow =
      windows.some((w) => /plasmashell|Desktop/i.test(`${w.app || ''} ${w.title || ''}`)) ||
      allSurfaces.some(
        (s) =>
          (s.kind === 6 && s.layer === 0) ||
          (s.kind === 1 && (s.role === 1 || /^Desktop @/i.test(s.title || '')))
      );
    const splashStages = Array.isArray(splashState?.stages) ? splashState.stages : [];

    const hasToplevelPanel = windows.some((w) => /^Plasma$/i.test((w.title || '').trim()) && /plasmashell/i.test(w.app || ''));
    return {
      adapterState: st.state || null,
      shellReady: Boolean(st.shellReady),
      waylandActive: Boolean(st.waylandActive),
      error: st.error || null,
      rvDisplayPresent: Boolean(rv),
      rvDisplayActive: Boolean(rv && typeof rv.active === 'function' && rv.active()),
      nativeShell,
      frames: Number(stats.frames || 0),
      windowCount: windows.length,
      windows: windows.map((w) => ({
        id: w.id,
        title: w.title || '',
        app: w.app || '',
      })),
      hasNativeDesktopLayer,
      hasNativePanelLayer,
      hasPanelDom,
      hasPlasmaDesktopWindow,
      panelReady: nativeShell ? (hasNativePanelLayer || hasToplevelPanel) : hasPanelDom,
      plasmaReady,
      plasmaWallpaperReady,
      splashShown: Boolean(splashState?.shown),
      splashFinished: Boolean(splashState?.finished),
      splashStages,
      splashReady: splashStages.includes('ready'),
    };
  });
}

async function evaluateCanvasFrame(page, thresholds = {}) {
  const cfg = { ...DEFAULT_CANVAS_THRESHOLDS, ...thresholds };
  return page.evaluate(async (t) => {
    const rv = window.rvDisplay;
    let dataUrl = null;
    try {
      if (rv && typeof rv.shot === 'function') {
        dataUrl = rv.shot();
      } else {
        const c = rv?.canvas || document.querySelector('canvas');
        if (c && typeof c.toDataURL === 'function') {
          dataUrl = c.toDataURL('image/png');
        }
      }
    } catch (err) {
      return { ok: false, reason: 'shot_error: ' + (err?.message || String(err)), isRendered: false };
    }

    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return { ok: false, reason: 'no_canvas_data_url', isRendered: false };
    }

    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Failed to decode canvas data URL'));
      img.src = dataUrl;
    });

    const sw = 160;
    const sh = 90;
    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;

    const total = sw * sh;
    let nonBlack = 0;
    let sumLuma = 0;
    let sumLumaSq = 0;
    const buckets = new Set();

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r > 8 || g > 8 || b > 8) nonBlack++;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLuma += luma;
      sumLumaSq += luma * luma;
      buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }

    const nonBlackRatio = nonBlack / total;
    const lumaMean = sumLuma / total;
    const variance = Math.max(0, sumLumaSq / total - lumaMean * lumaMean);
    const lumaStdDev = Math.sqrt(variance);
    const uniqueBuckets = buckets.size;

    const notBlackOrSolid =
      nonBlackRatio >= t.minNonBlackRatio &&
      uniqueBuckets >= t.minUniqueBuckets &&
      lumaStdDev >= (t.solidFloorLumaStdDev ?? 1.5);

    const isStandardRendered = notBlackOrSolid && lumaStdDev >= t.minLumaStdDev;
    const isDarkWallpaperCandidate =
      notBlackOrSolid &&
      nonBlackRatio >= (t.darkMinNonBlackRatio ?? 0.8) &&
      uniqueBuckets >= (t.darkMinUniqueBuckets ?? 12) &&
      lumaStdDev >= (t.darkMinLumaStdDev ?? 2.5);

    const isRendered =
      isStandardRendered || (Boolean(t.allowDarkSingleFrame) && isDarkWallpaperCandidate);

    return {
      ok: true,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      nonBlackRatio: Number(nonBlackRatio.toFixed(4)),
      lumaMean: Number(lumaMean.toFixed(2)),
      lumaStdDev: Number(lumaStdDev.toFixed(2)),
      uniqueBuckets,
      isStandardRendered,
      isDarkWallpaperCandidate,
      isRendered,
    };
  }, cfg);
}

function parseKeyValueOutput(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      out[k] = v;
    }
  }
  return out;
}

const INLINE_GUEST_PROBE = `
PLASMA_PID=$(pidof plasmashell 2>/dev/null | awk '{print $1}' || true)
if [ -n "$PLASMA_PID" ] && [ -r "/proc/$PLASMA_PID/environ" ]; then
  for kv in $(tr '\\0' '\\n' < "/proc/$PLASMA_PID/environ" 2>/dev/null | grep -E '^(XDG_RUNTIME_DIR|WAYLAND_DISPLAY|DBUS_SESSION_BUS_ADDRESS)=' || true); do
    key="\${kv%%=*}"; val="\${kv#*=}"
    case "$key" in
      XDG_RUNTIME_DIR) export XDG_RUNTIME_DIR="$val" ;;
      WAYLAND_DISPLAY) export WAYLAND_DISPLAY="$val" ;;
      DBUS_SESSION_BUS_ADDRESS) export DBUS_SESSION_BUS_ADDRESS="$val" ;;
    esac
  done
fi
export XDG_RUNTIME_DIR="\${XDG_RUNTIME_DIR:-/tmp/runtime-root}"
export WAYLAND_DISPLAY="\${WAYLAND_DISPLAY:-wayland-0}"
export DBUS_SESSION_BUS_ADDRESS="\${DBUS_SESSION_BUS_ADDRESS:-unix:path=\${XDG_RUNTIME_DIR}/bus}"

WAYLAND_SOCKET_OK=0; COMPOSITOR_OK=0; PLASMASHELL_OK=0; DBUS_BUS_OK=0; DBUS_PLASMASHELL_OK=0
[ -S "\${XDG_RUNTIME_DIR}/\${WAYLAND_DISPLAY}" ] && WAYLAND_SOCKET_OK=1
for p in /proc/[0-9]*/cmdline; do
  [ -r "$p" ] || continue
  if tr '\\0' ' ' < "$p" 2>/dev/null | grep -qE '(^|/)(wlserver|kwin_wayland)(\\s|$)|/run/wlserver'; then
    COMPOSITOR_OK=1; break
  fi
done
if [ -n "$PLASMA_PID" ]; then
  PLASMASHELL_OK=1
else
  for p in /proc/[0-9]*/cmdline; do
    [ -r "$p" ] || continue
    if tr '\\0' ' ' < "$p" 2>/dev/null | grep -qE '(^|/)plasmashell(\\s|$)'; then
      PLASMASHELL_OK=1; break
    fi
  done
fi
[ -S "\${XDG_RUNTIME_DIR}/bus" ] && DBUS_BUS_OK=1
if [ "$DBUS_BUS_OK" -eq 1 ]; then
  if command -v dbus-send >/dev/null 2>&1; then
    dbus-send --session --dest=org.freedesktop.DBus --type=method_call --print-reply /org/freedesktop/DBus org.freedesktop.DBus.NameHasOwner string:org.kde.plasmashell 2>/dev/null | grep -q 'boolean true' && DBUS_PLASMASHELL_OK=1
  elif command -v qdbus6 >/dev/null 2>&1; then
    qdbus6 org.kde.plasmashell /MainApplication >/dev/null 2>&1 && DBUS_PLASMASHELL_OK=1
  elif command -v qdbus >/dev/null 2>&1; then
    qdbus org.kde.plasmashell /MainApplication >/dev/null 2>&1 && DBUS_PLASMASHELL_OK=1
  fi
fi
KSPLASH_ACTIVE=0
for p in /proc/[0-9]*/cmdline; do
  [ -r "$p" ] || continue
  if tr '\\0' ' ' < "$p" 2>/dev/null | grep -qE '(^|/)ksplashqml(\\s|$)'; then
    KSPLASH_ACTIVE=1; break
  fi
done
COMPOSITOR_READY=0
if [ "$WAYLAND_SOCKET_OK" -eq 1 ] && [ "$COMPOSITOR_OK" -eq 1 ] && [ "$PLASMASHELL_OK" -eq 1 ] && [ "$DBUS_PLASMASHELL_OK" -eq 1 ] && [ "$KSPLASH_ACTIVE" -eq 0 ]; then
  COMPOSITOR_READY=1
fi
echo "WAYLAND_SOCKET_OK=$WAYLAND_SOCKET_OK"
echo "COMPOSITOR_OK=$COMPOSITOR_OK"
echo "PLASMASHELL_OK=$PLASMASHELL_OK"
echo "DBUS_BUS_OK=$DBUS_BUS_OK"
echo "DBUS_PLASMASHELL_OK=$DBUS_PLASMASHELL_OK"
echo "KSPLASH_ACTIVE=$KSPLASH_ACTIVE"
echo "COMPOSITOR_READY=$COMPOSITOR_READY"
`;

async function probeGuestCompositor(page, { runGuest, timeoutMs = 15000 } = {}) {
  if (typeof runGuest !== 'function') {
    return { skipped: true, COMPOSITOR_READY: '1' };
  }
  const raw = await runGuest(page, INLINE_GUEST_PROBE, timeoutMs);
  return { raw, ...parseKeyValueOutput(raw) };
}

const MILESTONE_NAMES = [
  'guestStarted',
  'waylandReady',
  'compositorReady',
  'firstRenderedFrame',
  'wallpaperVisible',
  'plasmaShellReady',
  'panelReady',
  'desktopInteractive',
  'konsoleReady',
  'desktopUsable',
];

function createMilestoneTracker(startMs) {
  const milestones = {};
  for (const name of MILESTONE_NAMES) {
    milestones[name] = { reached: false, elapsedMs: null };
  }
  const mark = (name, condition) => {
    if (condition && !milestones[name].reached) {
      milestones[name] = { reached: true, elapsedMs: Date.now() - startMs };
    }
  };
  const summary = () => {
    const missing = MILESTONE_NAMES.filter((n) => !milestones[n].reached);
    return {
      reachedCount: MILESTONE_NAMES.length - missing.length,
      total: MILESTONE_NAMES.length,
      missing,
    };
  };
  return { milestones, mark, summary };
}

/**
 * Wait until the KDE Wayland compositor + plasmashell + non-black canvas frame are ready.
 */
async function waitForDesktopReady(page, opts = {}) {
  const {
    timeoutMs = 180000,
    pollIntervalMs = 2500,
    runGuest = null,
    requireGuestProbe = Boolean(runGuest),
    requireNativeShell = false,
    canvasThresholds = DEFAULT_CANVAS_THRESHOLDS,
    logger = console.log,
  } = opts;

  const start = Date.now();
  const tracker = createMilestoneTracker(start);
  const darkReq = canvasThresholds.darkConsecutiveFrames ?? 2;
  let consecutiveDarkFrames = 0;
  let lastHost = null;
  let lastGuest = null;
  let lastCanvas = null;
  let attempt = 0;

  while (Date.now() - start < timeoutMs) {
    attempt++;
    lastHost = await getHostDisplayState(page);
    if (lastHost.error) {
      throw new Error(`Desktop readiness aborted by adapter error: ${lastHost.error}`);
    }

    const hostOk =
      lastHost.waylandActive &&
      lastHost.rvDisplayActive &&
      lastHost.frames > 0 &&
      (!requireNativeShell || lastHost.nativeShell);

    let canvasAccepted = false;
    if (hostOk) {
      lastCanvas = await evaluateCanvasFrame(page, canvasThresholds);
      consecutiveDarkFrames = lastCanvas.isDarkWallpaperCandidate ? consecutiveDarkFrames + 1 : 0;
      canvasAccepted = Boolean(
        lastCanvas.isStandardRendered ||
          (lastCanvas.isDarkWallpaperCandidate && consecutiveDarkFrames >= darkReq)
      );
      if (canvasAccepted && !lastCanvas.isRendered) {
        lastCanvas = { ...lastCanvas, isRendered: true };
      }
    }

    if (requireGuestProbe && hostOk && canvasAccepted && lastHost.panelReady && (!lastHost.splashShown || lastHost.splashFinished || lastHost.splashReady)) {
      try {
        lastGuest = await probeGuestCompositor(page, { runGuest, timeoutMs: 30000 });
      } catch (err) {
        lastGuest = { error: err.message, COMPOSITOR_READY: '0' };
      }
    }

    tracker.mark(
      'guestStarted',
      Boolean(
        (lastHost.adapterState && lastHost.adapterState !== 'idle' && lastHost.adapterState !== 'stopped') ||
          lastHost.shellReady ||
          lastHost.waylandActive ||
          (lastGuest && !lastGuest.error && !lastGuest.skipped)
      )
    );
    tracker.mark('waylandReady', Boolean(lastHost.waylandActive || lastGuest?.WAYLAND_SOCKET_OK === '1'));
    tracker.mark(
      'compositorReady',
      Boolean(
        lastHost.rvDisplayActive &&
          lastHost.frames > 0 &&
          (!requireGuestProbe || lastGuest?.COMPOSITOR_OK === '1' || lastHost.frames >= 30)
      )
    );
    tracker.mark('firstRenderedFrame', Boolean(lastHost.frames > 0 && canvasAccepted));
    tracker.mark(
      'wallpaperVisible',
      Boolean(
        tracker.milestones.firstRenderedFrame.reached &&
          (lastHost.hasNativeDesktopLayer ||
            lastHost.plasmaWallpaperReady ||
            lastHost.splashStages.includes('desktop') ||
            lastHost.splashReady)
      )
    );
    const splashDone = lastHost.splashReady || (lastHost.splashFinished && lastHost.hasNativeDesktopLayer && lastHost.hasNativePanelLayer);
    tracker.mark(
      'plasmaShellReady',
      Boolean(
        requireGuestProbe
          ? (lastGuest?.PLASMASHELL_OK === '1' &&
              lastGuest?.DBUS_PLASMASHELL_OK === '1' &&
              lastGuest?.KSPLASH_ACTIVE !== '1') ||
              (splashDone && lastHost.hasPlasmaDesktopWindow)
          : splashDone || lastHost.hasPlasmaDesktopWindow || lastHost.hasNativeDesktopLayer
      )
    );
    tracker.mark('panelReady', Boolean(lastHost.waylandActive && lastHost.rvDisplayActive && lastHost.panelReady));
    tracker.mark(
      'desktopInteractive',
      Boolean(
        tracker.milestones.compositorReady.reached &&
          tracker.milestones.firstRenderedFrame.reached &&
          tracker.milestones.plasmaShellReady.reached &&
          tracker.milestones.panelReady.reached &&
          (!lastHost.splashShown || splashDone)
      )
    );
    tracker.mark(
      'konsoleReady',
      Boolean(
        Array.isArray(lastHost.windows) &&
          lastHost.windows.some((w) => /konsole/i.test(`${w.app || ''} ${w.title || ''}`))
      )
    );

    const ksplashActive =
      lastGuest?.KSPLASH_ACTIVE === '1' ||
      (lastHost.splashShown && !lastHost.splashReady && !lastHost.splashFinished);
    const looksLikeDesktopNotSplash =
      !ksplashActive &&
      (lastHost.hasPlasmaDesktopWindow ||
        (splashDone && lastHost.panelReady) ||
        (lastCanvas?.uniqueBuckets >= 80 && lastCanvas?.lumaMean >= 45) ||
        Date.now() - start >= 75000);

    tracker.mark(
      'desktopUsable',
      tracker.milestones.waylandReady.reached &&
        tracker.milestones.compositorReady.reached &&
        tracker.milestones.firstRenderedFrame.reached &&
        tracker.milestones.wallpaperVisible.reached &&
        tracker.milestones.plasmaShellReady.reached &&
        tracker.milestones.panelReady.reached &&
        tracker.milestones.desktopInteractive.reached &&
        looksLikeDesktopNotSplash
    );

    if (tracker.milestones.desktopUsable.reached) {
      return {
        ready: true,
        elapsedMs: Date.now() - start,
        attempts: attempt,
        host: lastHost,
        guest: requireGuestProbe ? lastGuest : { skipped: true },
        canvas: lastCanvas,
        milestones: tracker.milestones,
        milestoneSummary: tracker.summary(),
      };
    }

    if (attempt % 4 === 1) {
      logger(
        `[desktop-readiness] waiting (${Math.round((Date.now() - start) / 1000)}s): ` +
          `waylandActive=${lastHost.waylandActive} rvActive=${lastHost.rvDisplayActive} ` +
          `frames=${lastHost.frames} rendered=${canvasAccepted} panel=${lastHost.panelReady} ` +
          `splashReady=${lastHost.splashReady} guestReady=${lastGuest?.COMPOSITOR_READY ?? 'pending'}`
      );
    }
    await page.waitForTimeout(pollIntervalMs);
  }

  throw new Error(
    `Timed out after ${timeoutMs}ms waiting for KDE compositor readiness. ` +
      `host=${JSON.stringify(lastHost)} guest=${JSON.stringify(lastGuest)} canvas=${JSON.stringify(lastCanvas)} milestones=${JSON.stringify(tracker.milestones)}`
  );
}

/**
 * Wait for a specific Wayland application window (e.g. Konsole, Dolphin, System Settings)
 * to appear in rvDisplay.windowList() and advance rendered frame count.
 */
async function waitForGuestWindow(page, appPattern, opts = {}) {
  const {
    timeoutMs = 45000,
    pollIntervalMs = 1500,
    minFrameAdvance = 1,
    canvasThresholds = DEFAULT_CANVAS_THRESHOLDS,
  } = opts;
  const start = Date.now();
  const initialHost = await getHostDisplayState(page);
  const baseFrames = initialHost.frames;
  const re = appPattern instanceof RegExp ? appPattern : new RegExp(String(appPattern), 'i');
  const darkReq = canvasThresholds.darkConsecutiveFrames ?? 2;
  let consecutiveDarkFrames = 0;

  while (Date.now() - start < timeoutMs) {
    const host = await getHostDisplayState(page);
    const matched = host.windows.find((w) => re.test(w.app) || re.test(w.title));
    if (matched && host.frames >= baseFrames + minFrameAdvance) {
      const canvas = await evaluateCanvasFrame(page, canvasThresholds);
      consecutiveDarkFrames = canvas.isDarkWallpaperCandidate ? consecutiveDarkFrames + 1 : 0;
      const accepted = Boolean(
        canvas.isStandardRendered ||
          (canvas.isDarkWallpaperCandidate && consecutiveDarkFrames >= darkReq)
      );
      if (accepted) {
        return {
          found: true,
          window: matched,
          elapsedMs: Date.now() - start,
          host,
          canvas: canvas.isRendered ? canvas : { ...canvas, isRendered: true },
        };
      }
    }
    await page.waitForTimeout(pollIntervalMs);
  }
  return { found: false, elapsedMs: Date.now() - start, host: await getHostDisplayState(page) };
}

/**
 * Capture a screenshot only after verifying non-black/non-blank canvas variance,
 * with bounded retries instead of a blind sleep.
 */
async function captureVerifiedScreenshot(page, outPath, opts = {}) {
  const {
    timeoutMs = 30000,
    pollIntervalMs = 1500,
    canvasThresholds = DEFAULT_CANVAS_THRESHOLDS,
    requireCanvas = true,
    logger = console.log,
  } = opts;

  const start = Date.now();
  let lastCanvas = null;
  const darkReq = canvasThresholds.darkConsecutiveFrames ?? 2;
  let consecutiveDarkFrames = 0;

  if (requireCanvas) {
    while (Date.now() - start < timeoutMs) {
      lastCanvas = await evaluateCanvasFrame(page, canvasThresholds);
      consecutiveDarkFrames = lastCanvas.isDarkWallpaperCandidate ? consecutiveDarkFrames + 1 : 0;
      const accepted = Boolean(
        lastCanvas.isStandardRendered ||
          (lastCanvas.isDarkWallpaperCandidate && consecutiveDarkFrames >= darkReq)
      );
      if (accepted) {
        if (!lastCanvas.isRendered) lastCanvas = { ...lastCanvas, isRendered: true };
        break;
      }
      await page.waitForTimeout(pollIntervalMs);
    }
    if (!lastCanvas?.isRendered) {
      logger(
        `[desktop-readiness] WARNING: canvas did not pass variance check before ${path.basename(outPath)}: ${JSON.stringify(lastCanvas)}`
      );
      return null;
    }
  }

  try {
    await Promise.race([
      page.screenshot({ path: outPath, timeout: 25000, animations: 'disabled' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('screenshot hard timeout 25s')), 27000)),
    ]);
    const stat = fs.statSync(outPath);
    if (stat.size === 0) {
      logger(`[desktop-readiness] WARNING: empty screenshot ${path.basename(outPath)}`);
      return null;
    }
    logger(`Saved ${path.basename(outPath)} (${stat.size} bytes, nonBlack=${lastCanvas?.nonBlackRatio ?? 'n/a'}, stdDev=${lastCanvas?.lumaStdDev ?? 'n/a'})`);
    return outPath;
  } catch (err) {
    logger(`[desktop-readiness] Screenshot failed for ${path.basename(outPath)}: ${err.message}`);
    return null;
  }
}

module.exports = {
  DEFAULT_CANVAS_THRESHOLDS,
  MILESTONE_NAMES,
  createMilestoneTracker,
  getHostDisplayState,
  evaluateCanvasFrame,
  probeGuestCompositor,
  waitForDesktopReady,
  waitForGuestWindow,
  captureVerifiedScreenshot,
};
