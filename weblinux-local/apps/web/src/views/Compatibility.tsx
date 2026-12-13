import React from 'react';
import {
  Monitor,
  Zap,
  ShieldCheck,
  Rocket,
  Code2,
  Layers,
  Gamepad2,
  Folder,
  Terminal,
  Settings,
  LayoutGrid,
} from 'lucide-react';
import { AuroraBackdrop } from '../components/AuroraBackdrop';
import { MacTitlebar } from '../components/MacTitlebar';

interface FeaturesProps {
  onNavigate: (page: string) => void;
}

const HIGHLIGHTS = [
  {
    icon: Monitor,
    title: '60+ Apps',
    subtitle: 'Built-in & Ready',
    iconClass: 'text-[#38bdf8]',
  },
  {
    icon: Zap,
    title: 'Browser Based',
    subtitle: 'Run Instantly',
    iconClass: 'text-[#e879f9]',
  },
  {
    icon: ShieldCheck,
    title: 'Secure & Isolated',
    subtitle: 'Your data stays safe',
    iconClass: 'text-[#2dd4bf]',
  },
  {
    icon: Rocket,
    title: 'Lightweight',
    subtitle: 'Fast & Responsive',
    iconClass: 'text-[#818cf8]',
  },
];

const CAPABILITIES = [
  {
    icon: Monitor,
    title: 'Desktop Experience',
    description: 'Familiar Linux desktop with window manager, dock and apps.',
    cardClass: 'border-[#38bdf8]/40 shadow-[0_0_24px_rgba(56,189,248,0.16)]',
    iconBoxClass: 'bg-[#0ea5e9]/15 border-[#38bdf8]/35 text-[#38bdf8]',
  },
  {
    icon: Code2,
    title: 'Developer Tools',
    description: 'Terminal, code editor, API tester and more.',
    cardClass: 'border-[#c084fc]/40 shadow-[0_0_24px_rgba(192,132,252,0.16)]',
    iconBoxClass: 'bg-[#a855f7]/15 border-[#c084fc]/35 text-[#c084fc]',
  },
  {
    icon: Layers,
    title: 'Productivity',
    description: 'Notes, calendar, documents, spreadsheets and tasks.',
    cardClass: 'border-[#34d399]/40 shadow-[0_0_24px_rgba(52,211,153,0.16)]',
    iconBoxClass: 'bg-[#10b981]/15 border-[#34d399]/35 text-[#34d399]',
  },
  {
    icon: Gamepad2,
    title: 'Games & Media',
    description: 'Games, music and video player for a complete experience.',
    cardClass: 'border-[#fbbf24]/40 shadow-[0_0_24px_rgba(251,191,36,0.16)]',
    iconBoxClass: 'bg-[#f59e0b]/15 border-[#fbbf24]/35 text-[#fbbf24]',
  },
];

export const Compatibility: React.FC<FeaturesProps> = ({
  onNavigate,
}) => {
  return (
    <div className="relative flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[#050612]">
      <AuroraBackdrop />

      {/* Full-Screen macOS Glass Window */}
      <div className="relative w-full h-full flex-1 min-h-0 bg-[#0c0f24]/25 flex flex-col justify-between overflow-hidden">
        <MacTitlebar activePage="compatibility" onNavigate={onNavigate} />

        {/* Main Content */}
        <div className="flex-1 min-h-0 flex flex-col justify-evenly px-5 sm:px-10 py-3 max-w-6xl w-full mx-auto">
          {/* Hero Row */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-8">
            <div className="relative shrink-0">
              <div className="absolute -inset-2 rounded-[2rem] bg-gradient-to-tr from-[#06b6d4]/40 via-[#6366f1]/25 to-[#ec4899]/40 blur-2xl pointer-events-none" />
              <div className="relative w-24 h-24 sm:w-28 sm:h-28">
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

          {/* 4 Highlight Pills */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 max-w-5xl w-full mx-auto">
            {HIGHLIGHTS.map(({ icon: Icon, title, subtitle, iconClass }) => (
              <div
                key={title}
                className="rounded-2xl bg-[#10142a]/65 backdrop-blur-xl border border-white/15 px-4 py-2.5 flex items-center gap-3 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
              >
                <span className={`w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 ${iconClass}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{title}</div>
                  <div className="text-[11px] text-slate-300/80 truncate">{subtitle}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Middle 2-Column Section: Laptop Preview + Key Capabilities */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center max-w-5xl w-full mx-auto">
            {/* Left: Real MacBook Pro Mockup Preview */}
            <div className="hidden lg:flex lg:col-span-5 flex-col items-center">
              {/* MacBook Display Lid */}
              <div className="w-[92%] rounded-t-[1.25rem] bg-[#06070a] p-2.5 pt-2.5 ring-1 ring-white/25 shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
                <div className="relative rounded-lg overflow-hidden aspect-[16/10] bg-[#0b0e1e] ring-1 ring-white/10">
                  <img
                    src="/bg-aurora.jpg"
                    alt="Web Linux Desktop Preview"
                    className="w-full h-full object-cover"
                  />
                  {/* MacBook Pro Camera Notch */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-14 h-3 bg-[#06070a] rounded-b-md flex items-center justify-center z-20">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#172554] ring-1 ring-white/15" />
                  </div>
                  {/* Mini Menu Bar */}
                  <div className="absolute top-0 inset-x-0 px-2.5 py-1 bg-[#14172b]/75 backdrop-blur-md border-b border-white/10 flex items-center justify-between text-[9px] text-slate-200 z-10">
                    <div className="flex items-center gap-1.5">
                      <img src="/logo.png" alt="" className="w-3 h-3 object-contain" />
                      <span className="font-medium">Web Linux</span>
                    </div>
                    <span className="text-slate-300 tabular-nums">10:24</span>
                  </div>
                  {/* Mini Bottom macOS Dock */}
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-xl bg-[#12162c]/75 backdrop-blur-md border border-white/20 flex items-center gap-2 shadow-lg">
                    <span className="w-4 h-4 rounded bg-amber-500/85 flex items-center justify-center text-white">
                      <Folder className="w-2.5 h-2.5" />
                    </span>
                    <span className="w-4 h-4 rounded bg-slate-700/90 flex items-center justify-center text-white">
                      <Terminal className="w-2.5 h-2.5" />
                    </span>
                    <span className="w-4 h-4 rounded bg-sky-500/85 flex items-center justify-center text-white">
                      <Code2 className="w-2.5 h-2.5" />
                    </span>
                    <span className="w-4 h-4 rounded bg-indigo-500/85 flex items-center justify-center text-white">
                      <Settings className="w-2.5 h-2.5" />
                    </span>
                    <div className="w-px h-3 bg-white/20" />
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-200" />
                  </div>
                </div>
              </div>
              {/* MacBook Aluminum Unibody Base with Thumb-Notch Groove */}
              <div className="w-full h-3 rounded-b-xl bg-gradient-to-b from-[#b4bac6] via-[#7c8392] to-[#454a57] border-t border-white/60 shadow-[0_14px_30px_rgba(0,0,0,0.75)] flex justify-center">
                <div className="w-14 h-1.5 rounded-b-md bg-[#2a2e38] shadow-inner" />
              </div>
            </div>

            {/* Right: Key Capabilities */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
                  Key Capabilities
                </h2>
                <div className="flex-1 h-px bg-gradient-to-r from-[#38bdf8]/70 via-[#a855f7]/50 to-transparent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CAPABILITIES.map(({ icon: Icon, title, description, cardClass, iconBoxClass }) => (
                  <div
                    key={title}
                    className={`rounded-2xl bg-[#10142a]/70 backdrop-blur-xl border p-3.5 flex items-start gap-3 ${cardClass}`}
                  >
                    <span className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${iconBoxClass}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-white mb-0.5">{title}</h3>
                      <p className="text-[11px] text-slate-300/85 leading-relaxed">{description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
