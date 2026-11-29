import React from 'react';

/** Shared cosmic aurora, snow-lit mountain, and glowing lake wallpaper backdrop. */
export const AuroraBackdrop: React.FC = () => (
  <div className="absolute inset-0 pointer-events-none overflow-hidden">
    <img
      src="/bg-aurora.jpg"
      alt=""
      aria-hidden="true"
      className="w-full h-full object-cover object-center scale-[1.02]"
    />
    <div className="absolute inset-0 bg-[#050612]/30" />
  </div>
);
