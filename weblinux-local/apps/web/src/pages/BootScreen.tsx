import React, { useEffect, useRef } from 'react';
import { Terminal, Loader2 } from 'lucide-react';
import { DistributionManifest } from '../../../../runtime/types';
import { getDistroBranding } from '../utils/distroBranding';

interface BootScreenProps {
  manifest: DistributionManifest;
  logs: string[];
  onCancel: () => void;
}

export const BootScreen: React.FC<BootScreenProps> = ({
  manifest,
  logs,
  onCancel,
}) => {
  const logEndRef = useRef<HTMLDivElement>(null);
  const { logo, name } = getDistroBranding(manifest.id, manifest.name);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [logs]);

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-8 py-10">
      {/* Unified macOS Window */}
      <div className="rounded-2xl border border-white/[0.14] bg-[#16161a]/90 backdrop-blur-2xl overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
        {/* macOS Window Titlebar */}
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between bg-white/[0.04]">
          <div className="flex items-center gap-2 w-24">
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
            <Terminal className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-xs font-medium text-slate-300 tracking-tight font-sans">
              /dev/console &amp; syslog stream
            </span>
          </div>
          <div className="w-24 flex justify-end">
            <button
              onClick={onCancel}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/[0.08] hover:bg-white/[0.14] text-white/90 border border-white/[0.12] transition-all cursor-pointer"
            >
              Cancel Boot
            </button>
          </div>
        </div>

        {/* macOS Toolbar / Active Distro Header */}
        <div className="px-5 py-4 border-b border-white/[0.07] bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-white/[0.07] border border-white/[0.12] p-1.5 shadow-sm flex items-center justify-center shrink-0">
              <img src={logo} alt={name} className="w-full h-full object-contain" />
            </span>
            <h1 className="text-xl sm:text-2xl font-semibold text-white/95 tracking-tight font-sans">
              {name}
            </h1>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/[0.1] text-[11px] font-medium text-slate-300 self-start sm:self-auto">
            <Loader2 className="w-3 h-3 animate-spin text-[#0a84ff]" />
            <span>Boot Sequence Active</span>
          </div>
        </div>

        {/* Log Viewer */}
        <div className="p-4 h-[26rem] overflow-y-auto font-mono text-xs text-slate-200 space-y-1 leading-relaxed bg-[#0c0d10]/95 selection:bg-[#0a84ff]/30">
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
                  <span className="text-[#bf5af2]">{line}</span>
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
      </div>
    </div>
  );
};
