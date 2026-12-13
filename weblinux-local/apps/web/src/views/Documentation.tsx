import React from 'react';
import {
  Rocket,
  Globe,
  Play,
  Monitor,
  ArrowRight,
  Layers,
  Check,
  ExternalLink,
} from 'lucide-react';
import { AuroraBackdrop } from '../components/AuroraBackdrop';
import { MacTitlebar } from '../components/MacTitlebar';

interface DocsProps {
  onNavigate: (page: string) => void;
}

const STEPS = [
  {
    num: '1',
    title: 'Open',
    description: 'Go to the Web Linux website.',
    icon: Globe,
    cardClass: 'border-[#38bdf8]/40 shadow-[0_0_22px_rgba(56,189,248,0.14)]',
    badgeClass: 'bg-[#0ea5e9] text-white',
    iconClass: 'text-[#38bdf8]',
  },
  {
    num: '2',
    title: 'Launch',
    description: 'Choose a distribution to boot.',
    icon: Play,
    cardClass: 'border-[#c084fc]/40 shadow-[0_0_22px_rgba(192,132,252,0.14)]',
    badgeClass: 'bg-[#9333ea] text-white',
    iconClass: 'text-[#c084fc]',
  },
  {
    num: '3',
    title: 'Use',
    description: 'Get a Linux desktop instantly.',
    icon: Monitor,
    cardClass: 'border-[#2dd4bf]/40 shadow-[0_0_22px_rgba(45,212,191,0.14)]',
    badgeClass: 'bg-[#0d9488] text-white',
    iconClass: 'text-[#2dd4bf]',
  },
];

export const Documentation: React.FC<DocsProps> = ({ onNavigate }) => {
  return (
    <div className="relative flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[#050612]">
      <AuroraBackdrop />

      {/* Full-Screen macOS Glass Window */}
      <div className="relative w-full h-full flex-1 min-h-0 bg-[#0c0f24]/25 flex flex-col justify-between overflow-hidden">
        <MacTitlebar activePage="docs" onNavigate={onNavigate} />

        {/* Main Content */}
        <div className="flex-1 min-h-0 flex flex-col justify-evenly px-5 sm:px-10 py-3 max-w-5xl w-full mx-auto">
          {/* Hero Header */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-5 sm:gap-7">
            <div className="relative shrink-0">
              <div className="absolute -inset-2 rounded-[2rem] bg-gradient-to-tr from-[#06b6d4]/40 via-[#6366f1]/25 to-[#ec4899]/40 blur-2xl pointer-events-none" />
              <div className="relative w-20 h-20 sm:w-24 sm:h-24">
                <img
                  src="/logo.png"
                  alt="Web Linux"
                  className="w-full h-full object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.4)]"
                />
              </div>
            </div>

            <div className="hidden sm:block w-px h-14 bg-white/15" />

            <div className="text-center sm:text-left">
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight font-sans text-white">
                Web{' '}
                <span className="bg-gradient-to-r from-[#22d3ee] via-[#a855f7] to-[#ec4899] bg-clip-text text-transparent">
                  Linux
                </span>{' '}
                Documentation
              </h1>
              <p className="text-sm sm:text-base text-slate-200/90 mt-1">
                Run a full Linux desktop in your browser.
              </p>
            </div>
          </div>

          {/* Get Started Card */}
          <div className="rounded-2xl bg-[#10142a]/65 backdrop-blur-xl border border-[#38bdf8]/35 p-4 sm:p-5 shadow-[0_14px_40px_rgba(0,0,0,0.4)]">
            <div className="flex items-center gap-2.5 mb-3.5">
              <Rocket className="w-4 h-4 text-[#38bdf8]" />
              <h2 className="text-base font-semibold text-white">Get Started</h2>
            </div>

            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              {STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <React.Fragment key={step.num}>
                    <div
                      className={`flex-1 rounded-xl bg-white/[0.04] border p-3.5 flex flex-col gap-1.5 ${step.cardClass}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${step.badgeClass}`}
                        >
                          {step.num}
                        </span>
                        <Icon className={`w-4 h-4 shrink-0 ${step.iconClass}`} />
                        <span className="text-sm font-semibold text-white">{step.title}</span>
                      </div>
                      <p className="text-xs text-slate-300/85 pl-8">{step.description}</p>
                    </div>
                    {idx < STEPS.length - 1 && (
                      <ArrowRight className="hidden md:block w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Middle 2-Column Section: Browser Support + Key Features */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Browser Support */}
            <div className="md:col-span-7 rounded-2xl bg-[#10142a]/65 backdrop-blur-xl border border-white/15 p-4 flex items-center justify-between gap-4 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-xl bg-[#0ea5e9]/15 border border-[#38bdf8]/30 flex items-center justify-center text-[#38bdf8] shrink-0 mt-0.5">
                  <Monitor className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-white mb-1">
                    Browser Support
                  </h2>
                  <p className="text-xs text-slate-300/85 leading-relaxed">
                    Works on modern, up-to-date browsers.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="flex flex-col items-center gap-1">
                  <img src="/branding/browsers/chrome.svg" alt="Chrome" className="w-8 h-8 object-contain" />
                  <span className="text-[10px] text-slate-300">Chrome</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <img src="/branding/browsers/edge.svg" alt="Edge" className="w-8 h-8 object-contain" />
                  <span className="text-[10px] text-slate-300">Edge</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <img src="/branding/browsers/brave.png" alt="Brave" className="w-8 h-8 object-contain" />
                  <span className="text-[10px] text-slate-300">Brave</span>
                </div>
              </div>
            </div>

            {/* Key Features */}
            <div className="md:col-span-5 rounded-2xl bg-[#10142a]/65 backdrop-blur-xl border border-white/15 p-4 flex flex-col justify-center shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
              <div className="flex items-center gap-2.5 mb-2.5">
                <Layers className="w-4 h-4 text-[#38bdf8]" />
                <h2 className="text-sm sm:text-base font-semibold text-white">Key Features</h2>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                  <span>Full Linux desktop in the browser</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                  <span>60+ pre-installed applications</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom View Source on GitHub Pill */}
          <div className="flex justify-center">
            <a
              href="https://github.com/reginaldalfret/Web-Linux"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-3 px-6 py-2.5 rounded-full bg-[#10142a]/75 hover:bg-[#181f40]/90 border border-white/25 hover:border-[#38bdf8]/60 backdrop-blur-xl text-xs sm:text-sm font-medium text-white shadow-[0_8px_28px_rgba(0,0,0,0.45)] transition-all"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z" />
              </svg>
              <span>View Source on GitHub</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
