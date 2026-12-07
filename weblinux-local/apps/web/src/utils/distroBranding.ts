export interface DistroBranding {
  logo: string;
  name: string;
  tagline: string;
  cardClass: string;
  glowClass: string;
}

const DEFAULT_CARD_CLASS =
  'border-sky-400/40 hover:border-sky-300/80 shadow-[0_0_26px_rgba(56,189,248,0.18)] hover:shadow-[0_0_34px_rgba(56,189,248,0.35)]';

const DISTRO_BRANDING: Record<string, DistroBranding> = {
  debian: {
    logo: '/branding/debian/debian-logo-red.svg',
    name: 'Debian Linux',
    tagline: 'Stable • Reliable • Universal',
    cardClass:
      'border-rose-500/45 hover:border-rose-400/85 shadow-[0_0_26px_rgba(244,63,94,0.22)] hover:shadow-[0_0_36px_rgba(244,63,94,0.38)]',
    glowClass: 'from-rose-500/25 via-fuchsia-500/10 to-transparent',
  },
  'debian-firefox': {
    logo: '/branding/debian/debian-logo-red.svg',
    name: 'Debian Linux',
    tagline: 'Stable • Reliable • Universal',
    cardClass:
      'border-rose-500/45 hover:border-rose-400/85 shadow-[0_0_26px_rgba(244,63,94,0.22)] hover:shadow-[0_0_36px_rgba(244,63,94,0.38)]',
    glowClass: 'from-rose-500/25 via-fuchsia-500/10 to-transparent',
  },
  'ubuntu-kde-epiphany': {
    logo: '/branding/ubuntu/ubuntu-logo.svg',
    name: 'Ubuntu Linux',
    tagline: 'Popular • Easy to use',
    cardClass:
      'border-orange-500/45 hover:border-orange-400/85 shadow-[0_0_26px_rgba(249,115,22,0.22)] hover:shadow-[0_0_36px_rgba(249,115,22,0.38)]',
    glowClass: 'from-orange-500/25 via-amber-500/10 to-transparent',
  },
  'arch-kde': {
    logo: '/branding/arch/archlinux-logo.svg',
    name: 'Arch Linux',
    tagline: 'Minimal • Cutting-edge',
    cardClass:
      'border-sky-400/45 hover:border-sky-300/85 shadow-[0_0_26px_rgba(56,189,248,0.22)] hover:shadow-[0_0_36px_rgba(56,189,248,0.38)]',
    glowClass: 'from-sky-500/25 via-cyan-500/10 to-transparent',
  },
  'opensuse-tumbleweed-kde': {
    logo: '/branding/opensuse/logo-geeko.svg',
    name: 'openSUSE Tumbleweed',
    tagline: 'Rolling • Feature-rich',
    cardClass:
      'border-emerald-400/45 hover:border-emerald-300/85 shadow-[0_0_26px_rgba(52,211,153,0.22)] hover:shadow-[0_0_36px_rgba(52,211,153,0.38)]',
    glowClass: 'from-emerald-500/25 via-lime-500/10 to-transparent',
  },
  'fedora-kde': {
    logo: '/branding/fedora/fedora-logo.svg',
    name: 'Fedora Linux',
    tagline: 'Modern • Developer-friendly',
    cardClass:
      'border-indigo-400/45 hover:border-indigo-300/85 shadow-[0_0_26px_rgba(99,102,241,0.24)] hover:shadow-[0_0_36px_rgba(99,102,241,0.4)]',
    glowClass: 'from-indigo-500/25 via-blue-500/10 to-transparent',
  },
  'alpine-kde': {
    logo: '/branding/alpine/alpine-icon.svg',
    name: 'Alpine Linux',
    tagline: 'Lightweight • Secure',
    cardClass:
      'border-cyan-400/45 hover:border-cyan-300/85 shadow-[0_0_26px_rgba(34,211,238,0.22)] hover:shadow-[0_0_36px_rgba(34,211,238,0.38)]',
    glowClass: 'from-cyan-500/25 via-blue-500/10 to-transparent',
  },
  'wasm32-linux': {
    logo: '/logo.png',
    name: 'Linux 6.12 (wasm32)',
    tagline: 'Experimental • Native Wasm • BusyBox',
    cardClass:
      'border-amber-400/45 hover:border-amber-300/85 shadow-[0_0_26px_rgba(251,191,36,0.22)] hover:shadow-[0_0_36px_rgba(251,191,36,0.38)]',
    glowClass: 'from-amber-500/25 via-cyan-500/10 to-transparent',
  },
};

/** Returns the logo path, concise display name, tagline, and accent classes for a distribution manifest ID. */
export function getDistroBranding(manifestId: string, fallbackName: string): DistroBranding {
  return (
    DISTRO_BRANDING[manifestId] ?? {
      logo: '/branding/debian/debian-logo-red.svg',
      name: fallbackName,
      tagline: 'Linux • Browser-Native',
      cardClass: DEFAULT_CARD_CLASS,
      glowClass: 'from-sky-500/20 via-purple-500/10 to-transparent',
    }
  );
}
