const DISTRO_LOGOS: Record<string, string> = {
  debian: '/branding/debian/debian-logo-red.svg',
  'debian-firefox': '/branding/debian/debian-logo-red.svg',
  'ubuntu-kde-epiphany': '/branding/ubuntu/ubuntu-logo.svg',
  'arch-kde': '/branding/arch/archlinux-logo.svg',
  'opensuse-tumbleweed-kde': '/branding/opensuse/logo-square.svg',
  'fedora-kde': '/branding/fedora/fedora-logo.svg',
  'alpine-kde': '/branding/alpine/alpine-icon.svg',
};

const DISTRO_SHORT_NAMES: Record<string, string> = {
  debian: 'Debian Linux',
  'debian-firefox': 'Debian Linux',
  'ubuntu-kde-epiphany': 'Ubuntu Linux',
  'arch-kde': 'Arch Linux',
  'opensuse-tumbleweed-kde': 'openSUSE Tumbleweed',
  'fedora-kde': 'Fedora Linux',
  'alpine-kde': 'Alpine Linux',
};

/** Returns the logo path and concise display name for a distribution manifest ID. */
export function getDistroBranding(manifestId: string, fallbackName: string): { logo: string; name: string } {
  return {
    logo: DISTRO_LOGOS[manifestId] ?? '/branding/debian/debian-logo-red.svg',
    name: DISTRO_SHORT_NAMES[manifestId] ?? fallbackName,
  };
}
