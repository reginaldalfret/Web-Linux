import React from 'react';

interface NavbarProps {
  onNavigate: (page: string) => void;
  overlay?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNavigate,
  overlay = false,
}) => {
  return (
    <header
      className={`${
        overlay
          ? 'fixed top-0 inset-x-0 z-[60] bg-transparent border-b border-white/[0.08] backdrop-blur-md'
          : 'sticky top-0 z-50 bg-[#16161a]/80 backdrop-blur-2xl border-b border-white/[0.1]'
      } px-4 lg:px-8 py-3.5 transition-all duration-300`}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-center">
        {/* Brand */}
        <div 
          onClick={() => onNavigate('landing')}
          className="flex items-center gap-3.5 cursor-pointer group"
        >
          <div className="w-12 h-12 shrink-0">
            <img
              src="/logo.jpg"
              alt="Web Linux"
              className="w-full h-full object-contain mix-blend-lighten group-hover:scale-105 transition-transform"
            />
          </div>
          <span className="font-semibold text-2xl sm:text-3xl tracking-tight font-sans">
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
