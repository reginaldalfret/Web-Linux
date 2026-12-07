import React, { useState } from 'react';
import { Play, Rocket, Zap, Layers, Shield, Cloud } from 'lucide-react';
import { DistributionManifest } from '../../../../runtime/types';
import { getDistroBranding } from '../utils/distroBranding';
import { AuroraBackdrop } from '../components/AuroraBackdrop';
import { MacTitlebar } from '../components/MacTitlebar';

interface LandingProps {
  onNavigate: (page: string) => void;
  onSelectDistro: (distroId: string) => void;
  manifests: DistributionManifest[];
}

const FEATURE_PILLS = [
  { icon: Zap, label: 'Instant Launch' },
  { icon: Layers, label: 'No Installation' },
  { icon: Shield, label: 'Isolated & Secure' },
  { icon: Cloud, label: 'Runs in the Browser' },
];

const WASM32_IDS = [
  'debian-wasm32',
  'ubuntu-wasm32',
  'arch-wasm32',
  'opensuse-wasm32',
  'fedora-wasm32',
  'alpine-wasm32',
];

const LEGACY_RISCV_IDS = [
  'debian-firefox',
  'ubuntu-kde-epiphany',
  'arch-kde',
  'opensuse-tumbleweed-kde',
  'fedora-kde',
  'alpine-kde',
];

export const Landing: React.FC<LandingProps> = ({
  onNavigate,
  onSelectDistro,
  manifests,
}) => {
  const [archMode, setArchMode] = useState<'wasm32' | 'riscv64'>('wasm32');
  const targetIds = archMode === 'wasm32' ? WASM32_IDS : LEGACY_RISCV_IDS;
  const launchableDistros = manifests.filter((distro) => targetIds.includes(distro.id));

  return (
    <div className="relative flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[#050612]">
      <AuroraBackdrop />

      {/* Full-Screen macOS Glass Window */}
      <div className="relative w-full h-full flex-1 min-h-0 bg-[#0c0f24]/20 flex flex-col justify-between overflow-hidden">
        <MacTitlebar activePage="landing" onNavigate={onNavigate} />

        {/* Main Content Area */}
        <div className="flex-1 min-h-0 flex flex-col justify-evenly px-5 sm:px-10 py-4 sm:py-5">
          {/* Hero Row */}
          <div className="flex flex-col md:flex-row items-center justify-center gap-6 md:gap-12 max-w-4xl mx-auto">
            {/* Glowing Squircle Logo */}
            <div className="relative shrink-0">
              <div className="absolute -inset-2 rounded-[2.5rem] bg-gradient-to-tr from-[#06b6d4]/40 via-[#6366f1]/25 to-[#ec4899]/40 blur-2xl pointer-events-none" />
              <div className="relative w-40 h-40 sm:w-48 sm:h-48">
                <img
                  src="/logo.png"
                  alt="Web Linux"
                  className="w-full h-full object-contain drop-shadow-[0_0_28px_rgba(56,189,248,0.4)]"
                />
              </div>
            </div>

            {/* Hero Copy */}
            <div className="text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.08] border border-white/20 backdrop-blur-md text-xs font-medium text-slate-100 mb-2.5 shadow-sm">
                <Rocket className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span>Run Real Linux in Your Browser</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-none mb-2.5 font-sans">
                <span className="text-white">Web </span>
                <span className="bg-gradient-to-r from-[#22d3ee] via-[#a855f7] to-[#ec4899] bg-clip-text text-transparent">
                  Linux
                </span>
              </h1>

              <p className="text-lg sm:text-2xl font-semibold text-white tracking-tight mb-2">
                A full Linux desktop in your browser.
              </p>

              <p className="text-xs sm:text-sm text-slate-200/85 max-w-md mx-auto md:mx-0 leading-relaxed">
                No installation. No setup. Just launch and use.
              </p>
            </div>
          </div>

          {/* Architecture Selector */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              data-testid="arch-mode-wasm32"
              onClick={() => setArchMode('wasm32')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                archMode === 'wasm32'
                  ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60 shadow-[0_0_16px_rgba(34,211,238,0.25)]'
                  : 'bg-white/[0.05] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              Linux 6.12 (wasm32 Native)
            </button>
            <button
              type="button"
              data-testid="arch-mode-riscv64"
              onClick={() => setArchMode('riscv64')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                archMode === 'riscv64'
                  ? 'bg-purple-500/20 text-purple-200 border-purple-400/60 shadow-[0_0_16px_rgba(168,85,247,0.25)]'
                  : 'bg-white/[0.05] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              Legacy RISC-V (KDE Plasma)
            </button>
          </div>

          {/* 3x2 Distribution Cards */}
          <div className="w-full max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 my-3">
            {launchableDistros.map((distro) => {
              const { logo, name, tagline, cardClass, glowClass } = getDistroBranding(
                distro.id,
                distro.name
              );
              return (
                <button
                  key={distro.id}
                  type="button"
                  onClick={() => onSelectDistro(distro.id)}
                  className={`group relative overflow-hidden text-left rounded-2xl bg-[#10142a]/70 hover:bg-[#171c38]/85 backdrop-blur-xl border px-4 py-3 transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] ${cardClass}`}
                >
                  <div
                    className={`absolute inset-0 bg-gradient-to-r ${glowClass} opacity-70 group-hover:opacity-100 transition-opacity pointer-events-none`}
                  />
                  <div className="relative flex items-center gap-3.5 min-w-0">
                    <span className="w-11 h-11 rounded-full bg-black/35 border border-white/20 p-2 flex items-center justify-center shrink-0 shadow-[0_0_18px_rgba(255,255,255,0.12)] group-hover:scale-105 transition-transform">
                      <img src={logo} alt={name} className="w-full h-full object-contain" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-white truncate font-sans">
                        {name}
                      </h2>
                      <p className="text-[11px] text-slate-200/80 truncate">{tagline}</p>
                    </div>
                  </div>

                  <span className="relative w-8 h-8 rounded-full bg-white/10 group-hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 transition-colors">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Bottom Feature Pill Bar */}
          <div className="w-full max-w-4xl mx-auto rounded-full bg-white/[0.06] border border-white/20 backdrop-blur-xl px-5 py-2.5 shadow-[0_8px_30px_rgba(0,0,0,0.4)]">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-100">
              {FEATURE_PILLS.map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center justify-center gap-2 py-0.5">
                  <Icon className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                  <span className="font-medium truncate">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
