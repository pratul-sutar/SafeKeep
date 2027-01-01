import React, { useEffect, useState } from 'react';
import { X, LogOut, Trash2, FolderOpen, RefreshCw } from 'lucide-react';
import { clearAllOfflineCache, estimateCacheBytes } from '../lib/cache';
import { clearBlobCache, formatBytes } from '../lib/drive';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountSheetProps {
  userName?: string | null;
  userEmail: string;
  isAdmin: boolean;
  folderName: string;
  lastSyncedAt: string | null;
  onSyncNow: () => void;
  onChangeFolder: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export const AccountSheet: React.FC<AccountSheetProps> = ({
  userName,
  userEmail,
  isAdmin,
  folderName,
  lastSyncedAt,
  onSyncNow,
  onChangeFolder,
  onSignOut,
  onClose,
}) => {
  const [cacheBytes, setCacheBytes] = useState<number>(0);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    void estimateCacheBytes().then(setCacheBytes);
  }, []);

  const handleClearCache = async () => {
    await clearAllOfflineCache();
    clearBlobCache();
    const updated = await estimateCacheBytes();
    setCacheBytes(updated);
    setCleared(true);
    setTimeout(() => setCleared(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account and offline settings"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl border border-zinc-200 max-h-[90vh] overflow-y-auto space-y-6">
        <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto -mt-1 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-semibold text-zinc-900 truncate">
              {userName || 'Account'}
            </h2>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              {userEmail}
              {isAdmin ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-rose-900 font-semibold">Admin</span>
                </>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account menu"
            className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 space-y-2 text-xs text-zinc-600">
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Connected Drive folder</span>
            <span className="font-medium text-zinc-900 truncate max-w-[190px]">{folderName}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Last synced</span>
            <span className="font-mono text-zinc-800 tabular-nums">
              {lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-zinc-500">Offline cache usage</span>
            <span className="font-mono text-zinc-800 tabular-nums">{formatBytes(cacheBytes)}</span>
          </div>
        </div>

        <div className="space-y-2.5">
          <PWAInstallButton variant="primary" className="w-full" />

          <button
            type="button"
            onClick={() => {
              onSyncNow();
              onClose();
            }}
            className="w-full min-h-[46px] px-4 rounded-full border border-zinc-300 bg-white text-sm font-medium text-zinc-900 flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Refresh index from Drive</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeFolder();
              onClose();
            }}
            className="w-full min-h-[46px] px-4 rounded-full border border-zinc-300 bg-white text-sm font-medium text-zinc-900 flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Switch Google Drive folder</span>
          </button>

          <button
            type="button"
            onClick={() => void handleClearCache()}
            className="w-full min-h-[46px] px-4 rounded-full border border-zinc-300 bg-white text-sm font-medium text-zinc-700 flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{cleared ? 'Local cache cleared' : 'Clear offline cache'}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[46px] px-4 rounded-full text-sm font-medium text-rose-900 flex items-center justify-center gap-2 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>

        <p className="text-[11px] text-zinc-500 leading-relaxed pt-2 border-t border-zinc-100">
          Note: All photos, videos, and index files live strictly in Google Drive. Unverified Google projects support up to 100 users; publish the OAuth consent screen to “In production” so sign-ins do not expire every 7 days.
        </p>
      </div>
    </div>
  );
};
