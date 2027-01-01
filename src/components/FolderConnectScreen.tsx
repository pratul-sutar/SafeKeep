import React, { useEffect, useState } from 'react';
import { FolderSearch, ArrowRight, RefreshCw, LogOut, Link2, Shield } from 'lucide-react';
import { extractFolderId, searchWeddingFolders } from '../lib/drive';
import { PWAInstallButton } from './PWAInstallButton';

interface FolderConnectScreenProps {
  token: string;
  userEmail: string;
  isAdmin: boolean;
  onSelectFolder: (folderId: string) => Promise<void>;
  onSignOut: () => void;
  onAuthError?: (message?: string) => void;
  initialError?: string | null;
}

export const FolderConnectScreen: React.FC<FolderConnectScreenProps> = ({
  token,
  userEmail,
  isAdmin,
  onSelectFolder,
  onSignOut,
  onAuthError,
  initialError,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [connecting, setConnecting] = useState(false);
  const [searching, setSearching] = useState(true);
  const [folders, setFolders] = useState<
    Array<{ id: string; name: string; reason: string; modifiedTime?: string }>
  >([]);

  const runSearch = async () => {
    setSearching(true);
    setError(null);
    try {
      const results = await searchWeddingFolders(token);
      setFolders(results);
    } catch (err) {
      if (err instanceof Error && err.name === 'DriveAuthError') {
        onAuthError?.(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to scan Google Drive for shared folders.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    void runSearch();
  }, [token]);

  const handleConnect = async (folderId: string) => {
    setConnecting(true);
    setError(null);
    try {
      await onSelectFolder(folderId);
    } catch (err) {
      if (err instanceof Error && err.name === 'DriveAuthError') {
        onAuthError?.(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not open that Google Drive folder.');
    } finally {
      setConnecting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = extractFolderId(urlInput);
    if (!parsed) {
      setError('Please paste a valid Google Drive shared folder link or folder ID.');
      return;
    }
    void handleConnect(parsed);
  };

  return (
    <div className="min-h-screen bg-[#FCFCFC] text-zinc-900 flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4 border-b border-zinc-200/80">
        <span className="font-display text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0">
          Keepsake
        </span>
        <div className="flex items-center gap-3">
          <PWAInstallButton variant="subtle" />
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-full text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-6 py-10 sm:py-16 space-y-10">
        <div className="space-y-3">
          <p className="text-xs font-medium text-zinc-500">
            Signed in as {userEmail}
            {isAdmin ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-rose-900 font-semibold">Admin account</span>
              </>
            ) : null}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-900">
            Connect the wedding folder
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
            Paste the Google Drive shared folder link from your family invite, or pick a shared folder detected in your Drive below.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 space-y-4">
          <label htmlFor="drive-folder-input" className="block text-sm font-semibold text-zinc-900">
            Google Drive shared folder link or ID
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="drive-folder-input"
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-zinc-300 bg-[#FCFCFC] text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
              />
            </div>
            <button
              type="submit"
              disabled={connecting || !urlInput.trim()}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-rose-900 text-white text-sm font-medium hover:bg-rose-950 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{connecting ? 'Opening…' : 'Open Folder'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          {isAdmin && (
            <p className="flex items-start gap-2 text-xs text-zinc-500 pt-1">
              <Shield className="w-3.5 h-3.5 text-rose-900 shrink-0 mt-0.5" />
              <span>
                As admin, you can switch this Drive link anytime, generate a shareable family invite URL, and export <span className="font-mono text-zinc-700">config.json</span> directly into the folder.
              </span>
            </p>
          )}
        </form>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
            {error}
          </div>
        )}

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-900">
              Detected in your Google Drive
            </h2>
            <button
              type="button"
              onClick={() => void runSearch()}
              disabled={searching}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${searching ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {searching ? (
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <div key={i} className="h-[68px] rounded-xl border border-zinc-200 bg-zinc-50 animate-pulse" />
              ))}
            </div>
          ) : folders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-10 text-center space-y-2">
              <FolderSearch className="w-6 h-6 text-zinc-400 mx-auto" />
              <p className="text-sm font-medium text-zinc-800">
                No shared wedding folders found automatically
              </p>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                Ask the album admin to share the Google Drive folder with <span className="font-mono text-zinc-700">{userEmail}</span>, or paste the folder link above.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
              {folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  disabled={connecting}
                  onClick={() => void handleConnect(folder.id)}
                  className="w-full min-h-[68px] px-5 py-3 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-900 truncate">{folder.name}</p>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">
                      {folder.reason}
                      {folder.modifiedTime ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Updated {new Date(folder.modifiedTime).toLocaleDateString()}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
