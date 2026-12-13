'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';

const LEGACY_RUNTIME_SCRIPTS = [
  '/linux.js',
  '/jitcache.js',
  '/display.js',
  '/gpu-exec.js',
  '/vdec.js',
  '/hostopen.js',
  '/audio.js',
  '/background.js',
];

const App = dynamic(() => import('../App').then((m) => m.App), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-[#090a0f]" />,
});

export function ClientAppBoundary({ initialPage = 'landing' }: { initialPage?: string }) {
  useEffect(() => {
    const w = window as Window & { __weblinuxLegacyScriptsInjected?: boolean };
    if (w.__weblinuxLegacyScriptsInjected) return;
    w.__weblinuxLegacyScriptsInjected = true;
    for (const src of LEGACY_RUNTIME_SCRIPTS) {
      if (document.querySelector(`script[src="${src}"]`)) continue;
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      document.body.appendChild(script);
    }
  }, []);

  return <App initialPage={initialPage} />;
}
