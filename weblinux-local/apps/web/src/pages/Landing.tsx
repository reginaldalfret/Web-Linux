import React from 'react';
import {
  Play,
  Rocket,
  Zap,
  Layers,
  Shield,
  Cloud,
  Home,
  LayoutGrid,
  BookOpen,
  Info,
} from 'lucide-react';
import { DistributionManifest } from '../../../../runtime/types';
import { getDistroBranding } from '../utils/distroBranding';
import { AuroraBackdrop } from '../components/AuroraBackdrop';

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

export const Landing: React.FC<LandingProps> = ({
  onNavigate,
  onSelectDistro,
  manifests,
}) => {
  const launchableDistros = manifests.filter((distro) =>
    distro.validationStatus === 'validated' ||
    [
      'debian-firefox',
      'ubuntu-kde-epiphany',
      'arch-kde',
      'opensuse-tumbleweed-kde',
      'fedora-kde',
      'alpine-kde',
      'ubuntu',
    ].includes(distro.id)
  );

  return (
    <div className="relative flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[#050612]">
      <AuroraBackdrop />

      {/* Full-Screen macOS Glass Window */}
      <div className="relative z-10 w-full h-full flex-1 min-h-0 bg-[#0c0f24]/20 flex flex-col justify-between overflow-hidden">
        {/* macOS Window Titlebar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-white/[0.12] bg-white/[0.04] flex items-center justify-between gap-3 shrink-0">
          {/* Left: Traffic Lights + Brand */}
          <div className="flex items-center gap-3.5">
            <div className="flex items-center gap-2" aria-hidden="true">
              <span className="w-3 h-3 rounded-full bg-[#ff5f57] ring-1 ring-black/25" />
              <span className="w-3 h-3 rounded-full bg-[#febc2e] ring-1 ring-black/25" />
              <span className="w-3 h-3 rounded-full bg-[#28c840] ring-1 ring-black/25" />
            </div>
            <div className="h-4 w-px bg-white/15 hidden sm:block" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 shrink-0">
                <img src="/logo.jpg" alt="Web Linux" className="w-full h-full object-contain mix-blend-lighten" />
              </div>
              <span className="font-semibold text-base tracking-tight font-sans whitespace-nowrap">
                <span className="text-white">Web </span>
                <span className="bg-gradient-to-r from-[#22d3ee] via-[#a855f7] to-[#ec4899] bg-clip-text text-transparent">
                  Linux
                </span>
              </span>
            </div>
          </div>

          {/* Center: Navigation Pills */}
          <nav className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-white bg-[#0ea5e9]/20 border border-[#38bdf8]/60 shadow-[0_0_16px_rgba(56,189,248,0.35)] cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Home</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('distributions')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-slate-300" />
              <span>Distributions</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('compatibility')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-slate-300" />
              <span>Features</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('docs')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-slate-300" />
              <span>Docs</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('storage')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-slate-300" />
              <span>About</span>
            </button>
          </nav>

          {/* Right spacer for balanced layout */}
          <div className="hidden md:block w-36" />
        </div>

        {/* Main Content Area */}
        <div className="flex-1 min-h-0 flex flex-col justify-evenly px-5 sm:px-10 py-4 sm:py-5">
          {/* Hero Row */}
          <div className="flex flex-col md:flex-row items-center justify-center gap-6 md:gap-12 max-w-4xl mx-auto">
            {/* Glowing Squircle Logo */}
            <div className="relative shrink-0">
              <div className="absolute -inset-2 rounded-[2.5rem] bg-gradient-to-tr from-[#06b6d4]/40 via-[#6366f1]/25 to-[#ec4899]/40 blur-2xl pointer-events-none" />
              <div className="relative w-40 h-40 sm:w-48 sm:h-48">
                <img
                  src="/logo.jpg"
                  alt="Web Linux"
                  className="w-full h-full object-contain mix-blend-lighten drop-shadow-[0_0_28px_rgba(56,189,248,0.45)]"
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
                Your Linux. Your Browser.{' '}
                <span className="bg-gradient-to-r from-[#38bdf8] via-[#c084fc] to-[#f472b6] bg-clip-text text-transparent">
                  No Installation.
                </span>
              </p>

              <p className="text-xs sm:text-sm text-slate-200/85 max-w-md mx-auto md:mx-0 leading-relaxed">
                Choose a distribution and launch a fully functional Linux environment instantly, right in your browser.
              </p>
            </div>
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
