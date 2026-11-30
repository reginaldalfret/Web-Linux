import React from 'react';
import { Home, Layers, BookOpen, Info } from 'lucide-react';

interface MacTitlebarProps {
  activePage: 'landing' | 'compatibility' | 'docs' | 'storage';
  onNavigate: (page: string) => void;
}

const NAV_ITEMS = [
  { id: 'landing', label: 'Home', icon: Home },
  { id: 'compatibility', label: 'Features', icon: Layers },
  { id: 'docs', label: 'Docs', icon: BookOpen },
  { id: 'storage', label: 'About', icon: Info },
] as const;

/** Shared cosmic macOS window titlebar for the main Web Linux pages. */
export const MacTitlebar: React.FC<MacTitlebarProps> = ({
  activePage,
  onNavigate,
}) => (
  <div className="px-4 sm:px-5 py-2.5 border-b border-white/[0.12] bg-white/[0.04] flex items-center justify-between gap-3 shrink-0">
    {/* Left: Traffic Lights + Brand */}
    <div className="flex items-center gap-3.5">
      <div className="flex items-center gap-2" aria-hidden="true">
        <span className="w-3 h-3 rounded-full bg-[#ff5f57] ring-1 ring-black/25" />
        <span className="w-3 h-3 rounded-full bg-[#febc2e] ring-1 ring-black/25" />
        <span className="w-3 h-3 rounded-full bg-[#28c840] ring-1 ring-black/25" />
      </div>
      <div className="h-4 w-px bg-white/15 hidden sm:block" />
      <button
        type="button"
        onClick={() => onNavigate('landing')}
        className="flex items-center gap-2 cursor-pointer"
      >
        <div className="w-8 h-8 shrink-0">
          <img src="/logo.png" alt="Web Linux" className="w-full h-full object-contain" />
        </div>
        <span className="font-semibold text-base tracking-tight font-sans whitespace-nowrap">
          <span className="text-white">Web </span>
          <span className="bg-gradient-to-r from-[#22d3ee] via-[#a855f7] to-[#ec4899] bg-clip-text text-transparent">
            Linux
          </span>
        </span>
      </button>
    </div>

    {/* Center: Navigation Pills */}
    <nav className="hidden md:flex items-center gap-1.5">
      {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
        const isActive = activePage === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
              isActive
                ? 'text-white bg-gradient-to-r from-[#0ea5e9]/25 to-[#a855f7]/25 border border-[#38bdf8]/60 shadow-[0_0_16px_rgba(56,189,248,0.35)]'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#38bdf8]' : 'text-slate-300'}`} />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>

    {/* Right: Balanced Spacer */}
    <div className="hidden md:block w-36" />
  </div>
);
