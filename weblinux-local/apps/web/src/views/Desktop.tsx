import React, { useState, useEffect, useRef } from 'react';
import {
  Maximize2,
  Minimize2,
  Power,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Terminal,
  Activity,
  HardDrive,
  Cpu,
  Wifi,
  WifiOff,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  Send,
  Loader2,
} from 'lucide-react';
import { DistributionManifest, DesktopEnvironmentId, RuntimeStatus } from '../../../../runtime/types';
import { getDistroBranding } from '../utils/distroBranding';
import { WasmLinuxAdapter } from '../../../../runtime/adapters/WasmLinuxAdapter';

interface DesktopProps {
  manifest: DistributionManifest;
  desktop: DesktopEnvironmentId;
  runtimeStatus: RuntimeStatus;
  onShutdown: () => void;
  logs: string[];
}

export const Desktop: React.FC<DesktopProps> = ({
  manifest,
  desktop,
  runtimeStatus,
  onShutdown,
  logs,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isTerminalOpen, setIsTerminalOpen] = useState(desktop === 'cli');
  const [terminalInput, setTerminalInput] = useState('');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const adapter = WasmLinuxAdapter.getInstance();

  // Mount persistent Wayland rv-stage and display canvas into Desktop viewport
  useEffect(() => {
    const stage = document.getElementById('rv-stage');
    const bar = document.getElementById('rv-bar');
    const host = viewportRef.current;

    if (stage && host) {
      stage.style.position = 'relative';
      stage.style.left = '0';
      stage.style.top = '0';
      stage.style.width = '100%';
      stage.style.height = '100%';
      stage.style.flex = '1 1 0%';
      stage.style.minHeight = '0';
      stage.style.opacity = '1';
      stage.style.pointerEvents = 'auto';
      stage.style.display = 'block';

      if (bar) {
        bar.style.display = 'none';
      }

      host.appendChild(stage);

      const triggerResize = () => {
        window.dispatchEvent(new Event('resize'));
      };

      const ro = new ResizeObserver(triggerResize);
      ro.observe(host);

      const rafId = requestAnimationFrame(() => {
        triggerResize();
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && activeEl.classList && activeEl.classList.contains('rv-ime')) {
          return;
        }
        const sc = document.getElementById('screen');
        if (sc) (sc as HTMLElement).focus({ preventScroll: true });
      });

      const onFullscreenChange = () => {
        setIsFullscreen(Boolean(document.fullscreenElement));
      };
      document.addEventListener('fullscreenchange', onFullscreenChange);

      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        document.removeEventListener('fullscreenchange', onFullscreenChange);
        const rvHost = document.getElementById('rv-host');
        if (stage && rvHost) {
          stage.style.position = 'fixed';
          stage.style.left = '-9999px';
          stage.style.top = '-9999px';
          stage.style.width = '';
          stage.style.height = '';
          stage.style.flex = '';
          stage.style.minHeight = '';
          stage.style.display = '';
          stage.style.opacity = '0';
          stage.style.pointerEvents = 'none';
          rvHost.appendChild(stage);
        }
      };
    }
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(err => {
        console.warn('Error attempting to enable fullscreen:', err);
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(err => {
        console.warn('Error attempting to exit fullscreen:', err);
      });
      setIsFullscreen(false);
    }
  };

  const handleSendCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminalInput.trim()) return;

    const cmd = terminalInput.trim();
    setTerminalInput('');
    setCommandHistory(prev => [...prev.slice(-49), `$ ${cmd}`]);

    try {
      const res = await adapter.runCommand(cmd, 15000);
      if (res.stdout) {
        const outText = res.stdout;
        setCommandHistory(prev => [...prev.slice(-49), outText]);
      }
      if (res.exitCode !== 0 && res.exitCode !== null) {
        setCommandHistory(prev => [...prev.slice(-49), `[exit code: ${res.exitCode}]`]);
      }
    } catch (err: any) {
      // Fallback to raw tty input if marker polling times out
      adapter.sendInput(cmd + '\r');
    }
  };

  const handlePointerLock = () => {
    const activeEl = document.activeElement as HTMLElement | null;
    if (activeEl && activeEl.classList && activeEl.classList.contains('rv-ime')) {
      return;
    }
    const sc = document.getElementById('screen') as HTMLCanvasElement;
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    if (sc) {
      sc.focus({ preventScroll: true });
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col bg-[#050608] text-slate-100 ${
        isFullscreen ? 'h-screen w-screen' : 'h-full w-full'
      }`}
    >
      {/* Top OS Control Bar (Cosmic macOS Glass Theme) */}
      <div className="bg-gradient-to-r from-[#1a1338]/90 via-[#1b1640]/85 to-[#0f173a]/90 backdrop-blur-2xl border-b border-white/15 px-4 py-2 flex items-center justify-between z-30 select-none shadow-[0_1px_0_rgba(255,255,255,0.1)]">
        {/* Left: macOS Traffic Lights, Distro Logo, Name & Uptime */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 pr-0.5" aria-hidden="true">
            <span className="w-3 h-3 rounded-full bg-[#ff5f57] ring-1 ring-black/25" />
            <span className="w-3 h-3 rounded-full bg-[#febc2e] ring-1 ring-black/25" />
            <span className="w-3 h-3 rounded-full bg-[#28c840] ring-1 ring-black/25" />
          </div>
          <div className="h-4 w-px bg-white/15" />
          <div className="flex items-center gap-2">
            {(() => {
              const { logo, name } = getDistroBranding(manifest.id, manifest.name);
              return (
                <>
                  <img src={logo} alt="" className="w-5 h-5 object-contain shrink-0" />
                  <span className="font-semibold text-[13px] tracking-tight text-white font-sans">
                    {name}
                  </span>
                </>
              );
            })()}
          </div>
          <div className="h-4 w-px bg-white/15 hidden sm:block" />
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-slate-100 bg-white/[0.08] border border-white/15 px-3 py-1 rounded-full">
            <Activity className="w-3.5 h-3.5 text-slate-300" />
            <span>
              Uptime:{' '}
              {runtimeStatus.uptimeSeconds >= 60
                ? `${Math.floor(runtimeStatus.uptimeSeconds / 60)}m ${runtimeStatus.uptimeSeconds % 60}s`
                : `${runtimeStatus.uptimeSeconds}s`}
            </span>
          </span>
        </div>

        {/* Right: macOS Menu Bar Controls */}
        <div className="flex items-center gap-2">
          {/* Terminal Console Toggle */}
          <button
            onClick={() => setIsTerminalOpen(!isTerminalOpen)}
            className={`px-3 py-1 rounded-full text-[12px] font-medium flex items-center gap-1.5 border transition-all cursor-pointer ${
              isTerminalOpen
                ? 'bg-[#0ea5e9]/25 border-[#38bdf8]/50 text-white shadow-[0_0_14px_rgba(56,189,248,0.3)]'
                : 'bg-white/[0.08] border-white/15 text-slate-100 hover:bg-white/[0.16] hover:text-white'
            }`}
            title="Toggle Kernel Terminal & Command Shell"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Shell</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-full bg-white/[0.08] border border-white/15 text-slate-100 hover:bg-white/[0.16] hover:text-white text-xs transition-all cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Shutdown Button */}
          <button
            onClick={onShutdown}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#ec4899]/40 to-[#f43f5e]/45 hover:from-[#ec4899]/60 hover:to-[#f43f5e]/65 text-white border border-[#f472b6]/50 shadow-[0_0_16px_rgba(244,63,94,0.35)] text-[12px] font-medium transition-all cursor-pointer"
            title="Shutdown and sync OPFS filesystem"
          >
            <Power className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Power Off</span>
          </button>
        </div>
      </div>

      {/* Main Canvas Viewport */}
      <div
        ref={viewportRef}
        onClick={handlePointerLock}
        className="relative flex-1 min-h-0 w-full flex flex-col items-stretch justify-start bg-black overflow-hidden select-none cursor-default"
      >

        {/* Initializing / Loading Overlay over canvas while Wayland or Plasma is spinning up */}
        {!runtimeStatus.waylandActive && runtimeStatus.state !== 'running' && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#07090e]/95 backdrop-blur-sm select-none">
            <div className="p-8 rounded-2xl bg-[#0f131d] border border-purple-500/30 shadow-2xl flex flex-col items-center max-w-md text-center">
              <Loader2 className="w-10 h-10 text-purple-400 animate-spin mb-4" />
              <h3 className="text-base font-bold text-white mb-1">
                Starting {manifest.name} ({desktop})
              </h3>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                Launching genuine 64-bit Linux kernel, mounting OPFS ext4 rootfs, and initializing Wayland compositor...
              </p>
              <div className="flex items-center gap-4 text-xs font-mono text-purple-300 bg-purple-500/10 px-3 py-1.5 rounded-lg border border-purple-500/20">
                <span>Uptime: {runtimeStatus.uptimeSeconds}s</span>
                <span>•</span>
                <span>RAM: {runtimeStatus.allocatedMemoryMB} MiB</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Bottom Terminal Drawer */}
      {isTerminalOpen && (
        <div className="h-64 bg-[#0a0c12] border-t border-purple-500/30 flex flex-col z-40 shadow-2xl animate-in slide-in-from-bottom duration-200">
          {/* Drawer Header */}
          <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
            <div className="flex items-center gap-2 text-xs font-mono text-purple-300">
              <Terminal className="w-3.5 h-3.5" />
              <span>Direct Linux TTY Console & Syslog</span>
            </div>
            <button
              onClick={() => setIsTerminalOpen(false)}
              className="text-slate-400 hover:text-white p-1 text-xs cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Console Output Log */}
          <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-slate-300 space-y-1">
            {logs.slice(-40).map((l, i) => (
              <div key={i} className="text-slate-400 leading-tight">
                {l}
              </div>
            ))}
            {commandHistory.map((cmd, i) => (
              <div key={`cmd-${i}`} className="text-emerald-300 font-semibold">
                {cmd}
              </div>
            ))}
          </div>

          {/* Interactive Command Input */}
          <form onSubmit={handleSendCommand} className="p-2 border-t border-white/10 flex items-center gap-2 bg-[#0d1017]">
            <span className="text-xs font-mono text-purple-400 pl-2">guest#</span>
            <input
              type="text"
              value={terminalInput}
              onChange={(e) => setTerminalInput(e.target.value)}
              placeholder="Execute command (e.g. uname -a, ls -la /debian, cat /etc/os-release)..."
              className="flex-1 bg-transparent border-0 text-xs font-mono text-slate-100 placeholder-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>Send</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
