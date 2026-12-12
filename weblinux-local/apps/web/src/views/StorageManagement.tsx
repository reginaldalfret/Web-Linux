import React from 'react';
import { Cpu, Scale, HardDrive, Layers } from 'lucide-react';
import { AuroraBackdrop } from '../components/AuroraBackdrop';
import { MacTitlebar } from '../components/MacTitlebar';

interface AboutProps {
  onNavigate: (page: string) => void;
}

const ABOUT_CARDS = [
  {
    icon: Cpu,
    title: '100% Client-Side',
    description:
      'Executes Linux directly on your device via WebAssembly, Web Workers, and WebGL2/WebGPU — zero remote servers.',
    cardClass: 'border-[#38bdf8]/40 shadow-[0_0_24px_rgba(56,189,248,0.16)]',
    iconBoxClass: 'bg-[#0ea5e9]/15 border-[#38bdf8]/35 text-[#38bdf8]',
  },
  {
    icon: Scale,
    title: 'Open Source & GPL-2.0',
    description:
      'Built on open-source foundations including linux-wasm, rv RISC-V JIT, wlserver Wayland, and KDE Plasma.',
    cardClass: 'border-[#c084fc]/40 shadow-[0_0_24px_rgba(192,132,252,0.16)]',
    iconBoxClass: 'bg-[#a855f7]/15 border-[#c084fc]/35 text-[#c084fc]',
  },
  {
    icon: HardDrive,
    title: 'Local OPFS Persistence',
    description:
      'Chunked ext4 disks and personal files stay 100% private in your browser’s Origin Private File System.',
    cardClass: 'border-[#34d399]/40 shadow-[0_0_24px_rgba(52,211,153,0.16)]',
    iconBoxClass: 'bg-[#10b981]/15 border-[#34d399]/35 text-[#34d399]',
  },
  {
    icon: Layers,
    title: '6 Linux Distributions',
    description:
      'Launch Debian, Ubuntu, Arch, openSUSE Tumbleweed, Fedora, or Alpine with KDE Plasma in one click.',
    cardClass: 'border-[#fbbf24]/40 shadow-[0_0_24px_rgba(251,191,36,0.16)]',
    iconBoxClass: 'bg-[#f59e0b]/15 border-[#fbbf24]/35 text-[#fbbf24]',
  },
];

export const StorageManagement: React.FC<AboutProps> = ({ onNavigate }) => {
  return (
    <div className="relative flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[#050612]">
      <AuroraBackdrop />

      {/* Full-Screen macOS Glass Window */}
      <div className="relative w-full h-full flex-1 min-h-0 bg-[#0c0f24]/25 flex flex-col justify-between overflow-hidden">
        <MacTitlebar activePage="storage" onNavigate={onNavigate} />

        {/* Main Content */}
        <div className="flex-1 min-h-0 flex flex-col justify-evenly px-5 sm:px-10 py-4 max-w-5xl w-full mx-auto">
          {/* Hero Row */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8">
            <div className="relative shrink-0">
              <div className="absolute -inset-2 rounded-[2rem] bg-gradient-to-tr from-[#06b6d4]/40 via-[#6366f1]/25 to-[#ec4899]/40 blur-2xl pointer-events-none" />
              <div className="relative w-28 h-28 sm:w-32 sm:h-32">
                <img
                  src="/logo.png"
                  alt="Web Linux"
                  className="w-full h-full object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.4)]"
                />
              </div>
            </div>

            <div className="text-center sm:text-left">
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-none mb-2 font-sans">
                <span className="text-white">Web </span>
                <span className="bg-gradient-to-r from-[#22d3ee] via-[#a855f7] to-[#ec4899] bg-clip-text text-transparent">
                  Linux
                </span>
              </h1>
              <p className="text-base sm:text-xl font-semibold text-white/95 mb-1">
                A full Linux desktop in your browser.
              </p>
              <p className="text-xs sm:text-sm text-slate-300/85">
                No installation. No setup. Just launch and use.
              </p>
            </div>
          </div>

          {/* 2x2 About Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-4xl w-full mx-auto">
            {ABOUT_CARDS.map(({ icon: Icon, title, description, cardClass, iconBoxClass }) => (
              <div
                key={title}
                className={`rounded-2xl bg-[#10142a]/70 backdrop-blur-xl border p-4 flex items-start gap-3.5 ${cardClass}`}
              >
                <span className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconBoxClass}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-white mb-1">{title}</h2>
                  <p className="text-xs text-slate-300/85 leading-relaxed">{description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
