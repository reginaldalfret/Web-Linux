import type { Metadata, Viewport } from 'next';
import '../styles/index.css';

export const metadata: Metadata = {
  title: 'Web Linux — Your Linux. Your Browser. No Installation.',
  description:
    'Launch genuine graphical Linux desktops locally inside your browser via WebAssembly, WebGL, and OPFS. No cloud VM, no server streaming, no installation.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icons/icon-192.png', type: 'image/png' }],
    apple: [{ url: '/icons/icon-192.png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Web Linux',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#090a0f',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#090a0f] text-slate-100 min-h-screen selection:bg-purple-600/30 selection:text-purple-200">
        {children}
        {/* Persistent off-screen / runtime host preserved identically for legacy RISC-V & display.js */}
        <div
          id="rv-host"
          suppressHydrationWarning
          style={{
            position: 'fixed',
            left: '-9999px',
            top: '-9999px',
            width: '1024px',
            height: '768px',
            opacity: 0,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <canvas
            id="screen"
            tabIndex={0}
            width={1024}
            height={768}
            style={{ display: 'block', background: '#000', outline: 'none' }}
          />
          <div id="display" />
        </div>
      </body>
    </html>
  );
}
