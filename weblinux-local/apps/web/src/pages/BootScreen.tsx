import React, { useEffect, useRef } from 'react';
import { Terminal, Loader2, Cpu, Square } from 'lucide-react';
import { DistributionManifest } from '../../../../runtime/types';
import { getDistroBranding } from '../utils/distroBranding';
import { AuroraBackdrop } from '../components/AuroraBackdrop';

interface BootScreenProps {
  manifest: DistributionManifest;
  logs: string[];
  onCancel: () => void;
}

function deriveBootProgress(logs: string[]): { percent: number; stage: string } {
  let percent = 12;
  let stage = 'Allocating workers...';

  for (let i = 0; i < logs.length; i++) {
    const l = logs[i];
    if (l.includes('Compiling kernel module')) {
      percent = Math.max(percent, 30);
      stage = 'Compiling kernel module...';
    }
    if (l.includes('Launching kernel workers') || l.includes('Starting cpu')) {
      percent = Math.max(percent, 48);
      stage = 'Initializing kernel...';
    }
    if (l.includes('Loading root filesystem') || l.includes('EXT4-fs')) {
      percent = Math.max(percent, 68);
      stage = 'Mounting root filesystem...';
    }
    if (l.includes('wlserver') || l.includes('Wayland') || l.includes('autostart')) {
      percent = Math.max(percent, 88);
      stage = 'Starting Wayland desktop...';
    }
    if (l.includes('System Online')) {
      percent = 100;
      stage = 'System Online';
    }
  }

  return { percent, stage };
}

export const BootScreen: React.FC<BootScreenProps> = ({
  manifest,
  logs,
  onCancel,
}) => {
  const logEndRef = useRef<HTMLDivElement>(null);
  const { logo, name } = getDistroBranding(manifest.id, manifest.name);
  const { percent, stage } = deriveBootProgress(logs);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [logs]);

  return (
    <div className="relative h-full w-full flex flex-col items-center justify-center px-4 sm:px-6 pt-20 pb-6 overflow-hidden bg-[#050612]">
      <AuroraBackdrop />

      {/* Centered macOS Glass Boot Window */}
      <div className="relative z-10 w-full max-w-5xl max-h-full rounded-3xl border border-white/25 bg-[#0c0f24]/65 backdrop-blur-2xl overflow-hidden shadow-[0_28px_100px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.2)] flex flex-col">
        {/* macOS Window Titlebar */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.12] flex items-center justify-between bg-white/[0.04] shrink-0">
          <div className="flex items-center gap-2 w-28">
            <button
              type="button"
              onClick={onCancel}
              title="Cancel Boot"
              className="w-3 h-3 rounded-full bg-[#ff5f57] hover:brightness-110 ring-1 ring-black/25 transition-all cursor-pointer"
            />
            <span className="w-3 h-3 rounded-full bg-[#febc2e] ring-1 ring-black/25" />
            <span className="w-3 h-3 rounded-full bg-[#28c840] ring-1 ring-black/25" />
          </div>

          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-slate-300" />
            <span className="text-xs font-medium text-slate-200 tracking-tight font-sans">
              /dev/console &amp; syslog stream
            </span>
          </div>

          <div className="w-28 flex justify-end">
            <button
              type="button"
              onClick={onCancel}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium text-white bg-gradient-to-r from-[#ec4899]/35 to-[#f43f5e]/35 hover:from-[#ec4899]/55 hover:to-[#f43f5e]/55 border border-[#f472b6]/45 shadow-[0_0_16px_rgba(236,72,153,0.25)] transition-all cursor-pointer"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Cancel Boot</span>
            </button>
          </div>
        </div>

        {/* Distro Toolbar Banner */}
        <div className="relative px-5 py-4 border-b border-white/[0.1] bg-gradient-to-r from-white/[0.03] via-[#a855f7]/[0.08] to-[#0ea5e9]/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-black/35 border border-white/20 p-2 shadow-[0_0_24px_rgba(244,63,94,0.25)] flex items-center justify-center shrink-0">
              <img src={logo} alt={name} className="w-full h-full object-contain" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight font-sans">
                {name}
              </h1>
              <p className="text-xs text-slate-300/85">
                Booting in Web Linux &bull; Streaming system logs
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0ea5e9]/15 border border-[#38bdf8]/45 shadow-[0_0_18px_rgba(56,189,248,0.25)] text-xs font-medium text-white self-start sm:self-auto">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38bdf8]" />
            <span>Boot Sequence Active</span>
          </div>
        </div>

        {/* Log Viewer */}
        <div className="p-4 sm:p-5 h-[22rem] sm:h-[24rem] overflow-y-auto font-mono text-xs text-slate-200 space-y-1 leading-relaxed bg-[#08091a]/80 selection:bg-[#38bdf8]/30">
          {logs.length === 0 ? (
            <div className="text-slate-400 italic">Initializing kernel command line and allocating workers...</div>
          ) : (
            logs.map((line, idx) => (
              <div key={idx} className="whitespace-pre-wrap break-all">
                {line.startsWith('[Boot Error]') ? (
                  <span className="text-[#ff453a] font-semibold">{line}</span>
                ) : line.startsWith('[Kernel]') ? (
                  <span className="text-[#64d2ff]">{line}</span>
                ) : line.startsWith('[Hardware]') || line.startsWith('[Wasm Engine]') ? (
                  <span className="text-[#d946ef]">{line}</span>
                ) : line.startsWith('[System Online]') ? (
                  <span className="text-[#30d158] font-semibold">{line}</span>
                ) : (
                  <span className="text-slate-200">{line}</span>
                )}
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>

        {/* Bottom Boot Progress Bar */}
        <div className="px-4 sm:px-5 py-3 border-t border-white/[0.1] bg-white/[0.03] flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="w-7 h-7 rounded-lg bg-[#a855f7]/20 border border-[#a855f7]/40 flex items-center justify-center text-[#c084fc]">
              <Cpu className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-medium text-slate-200 hidden sm:inline">Boot Progress</span>
          </div>

          <div className="flex-1 h-2 rounded-full bg-white/[0.08] overflow-hidden border border-white/[0.06]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a855f7] via-[#6366f1] to-[#22d3ee] shadow-[0_0_16px_rgba(56,189,248,0.65)] transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-slate-300 hidden md:inline">{stage}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums text-white bg-[#6366f1]/25 border border-[#818cf8]/45">
              {percent}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
