import React from 'react';
import { PwaState } from '../runtime/usePwaManager';

interface PwaStatusBarProps {
  pwa: PwaState;
  isGuestActive: boolean;
  onInstall: () => void;
  onRequestPersist: () => void;
  onApplyUpdate: () => void;
}

const fmtGiB = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GiB` : `${Math.round(bytes / 1048576)} MiB`;

export const PwaStatusBar: React.FC<PwaStatusBarProps> = ({
  pwa,
  isGuestActive,
  onInstall,
  onRequestPersist,
  onApplyUpdate,
}) => {
  return (
    <div
      data-testid="pwa-status-bar"
      className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 bg-[#0e1017]/95 border-b border-slate-800/80 text-xs text-slate-300"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className={`inline-flex items-center gap-1.5 font-medium ${pwa.isOnline ? 'text-emerald-400' : 'text-amber-400'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${pwa.isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          {pwa.isOnline ? 'Online' : 'Offline'}
        </span>

        <span className="text-slate-600">|</span>

        <span title="Service Worker & App Shell Cache">
          Shell: {pwa.shellCached ? <strong className="text-emerald-400">Cached</strong> : <span className="text-slate-400">Pending</span>}
          {' · '}
          Runtime: {pwa.runtimeCached ? <strong className="text-emerald-400">Ready</strong> : <span className="text-slate-400">Streaming</span>}
        </span>

        <span className="text-slate-600">|</span>

        <span title="OPFS & Browser Storage Quota">
          Storage: {fmtGiB(pwa.storage.usageBytes)} / {fmtGiB(pwa.storage.quotaBytes)}
          {pwa.storage.persisted === true && <span className="ml-1.5 text-emerald-400">(Persistent)</span>}
          {pwa.storage.persisted === false && (
            <button
              type="button"
              onClick={onRequestPersist}
              className="ml-2 underline text-purple-300 hover:text-purple-200 cursor-pointer"
            >
              Pin OPFS
            </button>
          )}
          {pwa.storage.lowStorageWarning && (
            <span className="ml-2 text-amber-400 font-medium">Low storage</span>
          )}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {pwa.swState === 'update_ready' && (
          <button
            type="button"
            onClick={onApplyUpdate}
            disabled={isGuestActive}
            title={isGuestActive ? 'Shut down active Linux session before restarting to update' : 'Activate downloaded PWA update'}
            className={`px-2.5 py-0.5 rounded font-medium ${
              isGuestActive
                ? 'bg-amber-900/40 text-amber-300 border border-amber-700/50 cursor-not-allowed'
                : 'bg-amber-500/20 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30 cursor-pointer'
            }`}
          >
            {isGuestActive ? 'Update Ready (Stop Linux to Apply)' : 'Restart to Update'}
          </button>
        )}

        {pwa.isStandalone ? (
          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium">
            Installed App
          </span>
        ) : pwa.canInstall ? (
          <button
            type="button"
            onClick={onInstall}
            className="px-2.5 py-0.5 rounded bg-purple-600/25 text-purple-200 border border-purple-500/40 hover:bg-purple-600/40 font-medium cursor-pointer"
          >
            Install WebLinux
          </button>
        ) : (
          <span className="text-slate-500" title="Use browser menu → Install Web Linux">
            Browser Mode
          </span>
        )}
      </div>
    </div>
  );
};
