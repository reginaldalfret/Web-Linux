import React from 'react';

interface NavbarProps {
  onNavigate: (page: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNavigate,
}) => {
  return (
    <header className="sticky top-0 z-50 bg-[#16161a]/80 backdrop-blur-2xl border-b border-white/[0.1] px-4 lg:px-8 py-2.5 transition-all duration-300">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand */}
        <div 
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-3 cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-black border border-white/[0.15] p-0.5 shadow-md shadow-black/40 group-hover:border-white/25 transition-all overflow-hidden">
            <img
              src="/logo.jpg"
              alt="Web Linux"
              className="w-full h-full object-cover rounded-[10px] group-hover:scale-105 transition-transform"
            />
          </div>
          <span className="font-semibold text-lg tracking-tight font-sans">
            <span className="text-white/95">Web </span>
            <span className="bg-gradient-to-r from-[#0a84ff] via-[#30d158] to-[#ff453a] bg-clip-text text-transparent">
              Linux
            </span>
          </span>
        </div>
      </div>
    </header>
  );
};
