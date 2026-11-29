/**
 * WebLinux Local - Shared KDE Branding Profiles & Alias Resolution
 *
 * Provides canonical branding configurations for all 6 KDE Plasma distributions,
 * preserving Plasma 5.27 (Ubuntu 24.04.5) vs Plasma 6 (Debian, Arch, openSUSE,
 * Fedora, Alpine) tooling differences and mapping legacy/disk-isolated manifest IDs
 * (`debian-firefox`, `ubuntu-kde-epiphany`) to stable branding IDs without
 * altering OPFS disk identities.
 */

import {
  AnyBrandingIdentifier,
  BrandingMigrationPolicy,
  BrandingProfileId,
  KdeBrandingProfile,
  PlasmaConfigPaths,
  PlasmaMajorVersion,
  PlasmaToolingInfo,
  WallpaperConfig,
} from './types';
import { WALLPAPER_REGISTRY, WALLPAPER_V2_MIGRATION_MARKER } from './wallpapers';

export const DEFAULT_CONFIG_PATHS: PlasmaConfigPaths = {
  kdeglobals: '~/.config/kdeglobals',
  kwinrc: '~/.config/kwinrc',
  plasmarc: '~/.config/plasmarc',
  appletsrc: '~/.config/plasma-org.kde.plasma.desktop-appletsrc',
  ksplashrc: '~/.config/ksplashrc',
  kscreenlockerrc: '~/.config/kscreenlockerrc',
  konsolerc: '~/.config/konsolerc',
};

export const DEFAULT_MIGRATION_POLICY: BrandingMigrationPolicy = {
  stateMarkerPath: '~/.local/state/weblinux/branding-v1-applied',
  v2WallpaperMarkerPath: WALLPAPER_V2_MIGRATION_MARKER,
  themeV1MarkerPath: '~/.local/state/weblinux/kde-theme-v1-applied',
  backupBaseDir: '~/.local/state/weblinux/backups',
  idempotent: true,
  preserveUserData: true,
};

function buildWallpaperConfig(profileId: BrandingProfileId): WallpaperConfig {
  const entry = WALLPAPER_REGISTRY[profileId];
  return {
    id: entry.wallpaperId,
    path: entry.pngPath,
    svgPath: entry.svgPath,
    pngPath: entry.pngPath,
    svgFilename: entry.svgFilename,
    pngFilename: entry.pngFilename,
    previousPaths: entry.previousPaths,
    fallbackColor: entry.fallbackColor,
    fillMode: 'PreserveAspectCrop',
    previewAssetUri: entry.previewAssetUri,
  };
}

export const BRANDING_PROFILE_ALIASES: Record<string, BrandingProfileId> = {
  'debian-kde': 'debian-kde',
  'debian-firefox': 'debian-kde',
  'ubuntu-kde': 'ubuntu-kde',
  'ubuntu-kde-epiphany': 'ubuntu-kde',
  'arch-kde': 'arch-kde',
  'opensuse-tumbleweed-kde': 'opensuse-tumbleweed-kde',
  'fedora-kde': 'fedora-kde',
  'alpine-kde': 'alpine-kde',
};

export function getPlasmaConfigTools(plasmaMajor: PlasmaMajorVersion): PlasmaToolingInfo {
  if (plasmaMajor === 5) {
    return {
      plasmaMajor: 5,
      qtMajor: 5,
      kwriteconfig: 'kwriteconfig5',
      kreadconfig: 'kreadconfig5',
      qdbus: 'qdbus',
    };
  }
  return {
    plasmaMajor: 6,
    qtMajor: 6,
    kwriteconfig: 'kwriteconfig6',
    kreadconfig: 'kreadconfig6',
    qdbus: 'qdbus6',
  };
}

export const BRANDING_PROFILES: Record<BrandingProfileId, KdeBrandingProfile> = {
  'debian-kde': {
    id: 'debian-kde',
    aliases: ['debian-firefox'],
    displayName: 'Debian 13 (Trixie) KDE Plasma 6',
    distroName: 'Debian GNU/Linux',
    releaseVersion: '13 / trixie',
    plasmaMajor: 6,
    plasmaVersion: '6.3',
    qtMajor: 6,
    kwriteconfigTool: 'kwriteconfig6',
    kreadconfigTool: 'kreadconfig6',
    configPaths: DEFAULT_CONFIG_PATHS,
    wallpaper: buildWallpaperConfig('debian-kde'),
    theme: {
      lookAndFeel: 'org.kde.breezedark.desktop',
      colorScheme: 'WebLinuxDebianCrimson',
      accentHex: '#D70A53',
      accentRgb: '215,10,83',
      iconTheme: 'breeze-dark',
      cursorTheme: 'breeze_cursors',
      cursorSize: 24,
      plasmaTheme: 'breeze-dark',
      windowDecoration: 'org.kde.breeze',
      fontGeneral: 'Noto Sans,10,-1,5,400,0,0,0,0,0',
      fontFixed: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
    },
    terminal: {
      profileName: 'Debian-WebLinux',
      colorScheme: 'WebLinuxDebianCrimson',
      font: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
      opacity: 0.95,
      shellPromptTag: 'debian-riscv64',
    },
    launcher: {
      icon: 'distributor-logo-debian',
      title: 'Debian 13',
      showFavorites: true,
      accentHex: '#d70a53',
    },
    layoutPreset: 'breeze-classic',
    lockScreen: {
      supported: true,
      path: WALLPAPER_REGISTRY['debian-kde'].pngPath,
      themePlugin: 'org.kde.breeze.desktop',
    },
    splashScreen: {
      supported: true,
      themePlugin: 'org.kde.breeze.desktop',
      notes: 'Uses Plasma 6 Breeze splash with Debian launcher emblem',
    },
    migration: DEFAULT_MIGRATION_POLICY,
  },

  'ubuntu-kde': {
    id: 'ubuntu-kde',
    aliases: ['ubuntu-kde-epiphany'],
    displayName: 'Ubuntu 24.04.5 LTS KDE Plasma 5.27',
    distroName: 'Ubuntu',
    releaseVersion: '24.04.5 LTS',
    plasmaMajor: 5,
    plasmaVersion: '5.27.12',
    qtMajor: 5,
    kwriteconfigTool: 'kwriteconfig5',
    kreadconfigTool: 'kreadconfig5',
    configPaths: DEFAULT_CONFIG_PATHS,
    wallpaper: buildWallpaperConfig('ubuntu-kde'),
    theme: {
      lookAndFeel: 'org.kde.breezedark.desktop',
      colorScheme: 'WebLinuxUbuntuAubergine',
      accentHex: '#E95420',
      accentRgb: '233,84,32',
      iconTheme: 'breeze-dark',
      cursorTheme: 'breeze_cursors',
      cursorSize: 24,
      plasmaTheme: 'breeze-dark',
      windowDecoration: 'org.kde.breeze',
      fontGeneral: 'Ubuntu,10,-1,5,50,0,0,0,0,0',
      fontFixed: 'Ubuntu Mono,11,-1,5,50,0,0,0,0,0',
    },
    terminal: {
      profileName: 'Ubuntu-WebLinux',
      colorScheme: 'WebLinuxUbuntuAubergine',
      font: 'Ubuntu Mono,11,-1,5,50,0,0,0,0,0',
      opacity: 0.95,
      shellPromptTag: 'ubuntu-noble',
    },
    launcher: {
      icon: 'distributor-logo-ubuntu',
      title: 'Ubuntu 24.04',
      showFavorites: true,
      accentHex: '#e95420',
    },
    layoutPreset: 'ubuntu-dock',
    lockScreen: {
      supported: true,
      path: WALLPAPER_REGISTRY['ubuntu-kde'].pngPath,
      themePlugin: 'org.kde.breeze.desktop',
      notes: 'Plasma 5.27 kscreenlockerrc Greeter configuration',
    },
    splashScreen: {
      supported: true,
      themePlugin: 'org.kde.breeze.desktop',
      notes: 'Plasma 5.27 ksplashrc Breeze theme',
    },
    migration: DEFAULT_MIGRATION_POLICY,
  },

  'arch-kde': {
    id: 'arch-kde',
    aliases: [],
    displayName: 'Arch Linux RISC-V KDE Plasma 6',
    distroName: 'Arch Linux',
    releaseVersion: 'Rolling',
    plasmaMajor: 6,
    plasmaVersion: '6.8.3',
    qtMajor: 6,
    kwriteconfigTool: 'kwriteconfig6',
    kreadconfigTool: 'kreadconfig6',
    configPaths: DEFAULT_CONFIG_PATHS,
    wallpaper: buildWallpaperConfig('arch-kde'),
    theme: {
      lookAndFeel: 'org.kde.breezedark.desktop',
      colorScheme: 'WebLinuxArchMidnight',
      accentHex: '#1793D1',
      accentRgb: '23,147,209',
      iconTheme: 'breeze-dark',
      cursorTheme: 'breeze_cursors',
      cursorSize: 24,
      plasmaTheme: 'breeze-dark',
      windowDecoration: 'org.kde.breeze',
      fontGeneral: 'Noto Sans,10,-1,5,400,0,0,0,0,0',
      fontFixed: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
    },
    terminal: {
      profileName: 'Arch-WebLinux',
      colorScheme: 'WebLinuxArchMidnight',
      font: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
      opacity: 0.94,
      shellPromptTag: 'arch-riscv64',
    },
    launcher: {
      icon: 'distributor-logo-archlinux',
      title: 'Arch Linux',
      showFavorites: true,
      accentHex: '#1793d1',
    },
    layoutPreset: 'arch-minimal',
    lockScreen: {
      supported: true,
      path: WALLPAPER_REGISTRY['arch-kde'].pngPath,
      themePlugin: 'org.kde.breeze.desktop',
    },
    splashScreen: {
      supported: true,
      themePlugin: 'org.kde.breeze.desktop',
    },
    migration: DEFAULT_MIGRATION_POLICY,
  },

  'opensuse-tumbleweed-kde': {
    id: 'opensuse-tumbleweed-kde',
    aliases: [],
    displayName: 'openSUSE Tumbleweed RISC-V KDE Plasma 6',
    distroName: 'openSUSE Tumbleweed',
    releaseVersion: 'Snapshot 20261106',
    plasmaMajor: 6,
    plasmaVersion: '6.8.2',
    qtMajor: 6,
    kwriteconfigTool: 'kwriteconfig6',
    kreadconfigTool: 'kreadconfig6',
    configPaths: DEFAULT_CONFIG_PATHS,
    wallpaper: buildWallpaperConfig('opensuse-tumbleweed-kde'),
    theme: {
      lookAndFeel: 'org.openSUSE.desktop',
      colorScheme: 'WebLinuxOpenSUSEGeeko',
      accentHex: '#73BA25',
      accentRgb: '115,186,37',
      iconTheme: 'breeze-dark',
      cursorTheme: 'breeze_cursors',
      cursorSize: 24,
      plasmaTheme: 'breeze-dark',
      windowDecoration: 'org.kde.breeze',
      fontGeneral: 'Noto Sans,10,-1,5,400,0,0,0,0,0',
      fontFixed: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
    },
    terminal: {
      profileName: 'openSUSE-WebLinux',
      colorScheme: 'WebLinuxOpenSUSEGeeko',
      font: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
      opacity: 0.95,
      shellPromptTag: 'tumbleweed-riscv64',
    },
    launcher: {
      icon: 'distributor-logo-opensuse',
      title: 'Tumbleweed',
      showFavorites: true,
      accentHex: '#73ba25',
    },
    layoutPreset: 'opensuse-emerald',
    lockScreen: {
      supported: true,
      path: WALLPAPER_REGISTRY['opensuse-tumbleweed-kde'].pngPath,
      themePlugin: 'org.kde.breeze.desktop',
    },
    splashScreen: {
      supported: true,
      themePlugin: 'org.kde.breeze.desktop',
    },
    migration: DEFAULT_MIGRATION_POLICY,
  },

  'fedora-kde': {
    id: 'fedora-kde',
    aliases: [],
    displayName: 'Fedora 45 RISC-V KDE Plasma 6',
    distroName: 'Fedora Linux',
    releaseVersion: '45',
    plasmaMajor: 6,
    plasmaVersion: '6.7.4',
    qtMajor: 6,
    kwriteconfigTool: 'kwriteconfig6',
    kreadconfigTool: 'kreadconfig6',
    configPaths: DEFAULT_CONFIG_PATHS,
    wallpaper: buildWallpaperConfig('fedora-kde'),
    theme: {
      lookAndFeel: 'org.fedoraproject.fedora.desktop',
      colorScheme: 'WebLinuxFedoraBlue',
      accentHex: '#3C6EB4',
      accentRgb: '60,110,180',
      iconTheme: 'breeze-dark',
      cursorTheme: 'breeze_cursors',
      cursorSize: 24,
      plasmaTheme: 'breeze-dark',
      windowDecoration: 'org.kde.breeze',
      fontGeneral: 'Noto Sans,10,-1,5,400,0,0,0,0,0',
      fontFixed: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
    },
    terminal: {
      profileName: 'Fedora-WebLinux',
      colorScheme: 'WebLinuxFedoraBlue',
      font: 'Noto Sans Mono,10,-1,5,400,0,0,0,0,0',
      opacity: 0.95,
      shellPromptTag: 'fedora45-riscv64',
    },
    launcher: {
      icon: 'distributor-logo-fedora',
      title: 'Fedora 45',
      showFavorites: true,
      accentHex: '#3c6eb4',
    },
    layoutPreset: 'fedora-workstation',
    lockScreen: {
      supported: true,
      path: WALLPAPER_REGISTRY['fedora-kde'].pngPath,
      themePlugin: 'org.kde.breeze.desktop',
    },
    splashScreen: {
      supported: true,
      themePlugin: 'org.kde.breeze.desktop',
    },
    migration: DEFAULT_MIGRATION_POLICY,
  },

  'alpine-kde': {
    id: 'alpine-kde',
    aliases: [],
    displayName: 'Alpine Linux 3.24.4 KDE Plasma 6',
    distroName: 'Alpine Linux',
    releaseVersion: '3.24.4',
    plasmaMajor: 6,
    plasmaVersion: '6.6.6',
    qtMajor: 6,
    kwriteconfigTool: 'kwriteconfig6',
    kreadconfigTool: 'kreadconfig6',
    configPaths: DEFAULT_CONFIG_PATHS,
    wallpaper: buildWallpaperConfig('alpine-kde'),
    theme: {
      lookAndFeel: 'org.kde.breezedark.desktop',
      colorScheme: 'WebLinuxAlpineOcean',
      accentHex: '#0096D6',
      accentRgb: '0,150,214',
      iconTheme: 'breeze-dark',
      cursorTheme: 'breeze_cursors',
      cursorSize: 24,
      plasmaTheme: 'breeze-dark',
      windowDecoration: 'org.kde.breeze',
      fontGeneral: 'DejaVu Sans,10,-1,5,400,0,0,0,0,0',
      fontFixed: 'DejaVu Sans Mono,10,-1,5,400,0,0,0,0,0',
    },
    terminal: {
      profileName: 'Alpine-WebLinux',
      colorScheme: 'WebLinuxAlpineOcean',
      font: 'DejaVu Sans Mono,10,-1,5,400,0,0,0,0,0',
      opacity: 0.96,
      shellPromptTag: 'alpine-musl',
    },
    launcher: {
      icon: 'distributor-logo-alpine',
      title: 'Alpine 3.24',
      showFavorites: true,
      accentHex: '#0096d6',
    },
    layoutPreset: 'alpine-light',
    lockScreen: {
      supported: false,
      notes: 'Alpine NOMMU session runs direct KWin/Plasma without logind lockscreen daemon',
    },
    splashScreen: {
      supported: true,
      themePlugin: 'org.kde.breeze.desktop',
    },
    migration: DEFAULT_MIGRATION_POLICY,
  },
};

/**
 * Resolves a manifest ID or alias (e.g. `debian-firefox` -> `debian-kde`,
 * `ubuntu-kde-epiphany` -> `ubuntu-kde`) to its canonical BrandingProfileId.
 */
export function resolveBrandingProfileId(idOrAlias: AnyBrandingIdentifier): BrandingProfileId | null {
  const normalized = idOrAlias.trim().toLowerCase();
  return BRANDING_PROFILE_ALIASES[normalized] ?? null;
}

/**
 * Returns the KDE branding profile for a canonical ID or alias, or null if unknown.
 */
export function getBrandingProfile(idOrAlias: AnyBrandingIdentifier): KdeBrandingProfile | null {
  const resolved = resolveBrandingProfileId(idOrAlias);
  return resolved ? BRANDING_PROFILES[resolved] : null;
}

/**
 * Lists all canonical KDE branding profiles.
 */
export function listBrandingProfiles(): KdeBrandingProfile[] {
  return Object.values(BRANDING_PROFILES);
}
