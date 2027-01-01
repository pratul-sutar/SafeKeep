import React from 'react';
import { ShieldCheck, Camera, FolderLock, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface SignInScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
  hasInviteFolder: boolean;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  onSignIn,
  isSigningIn,
  notice,
  hasInviteFolder,
}) => {
  return (
    <div className="min-h-screen bg-[#FCFCFC] text-zinc-900 flex flex-col pb-safe">
      <header className="w-full max-w-6xl mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-4 border-b border-zinc-200/80 pt-safe">
        <span className="font-display text-2xl font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0">
          Keepsake
        </span>
        <PWAInstallButton variant="subtle" />
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 sm:px-10 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
        <section className="lg:col-span-7 space-y-7">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-rose-900">
              {hasInviteFolder
                ? 'Shared wedding album ready'
                : 'iOS & Android · Powered by Google Drive'}
            </p>
            <h1 className="font-display text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.06] text-zinc-900">
              Your wedding photos, straight from Google Drive
            </h1>
            <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-xl">
              Sign in with the Google account the wedding folder was shared with. Take a quick selfie on your phone to find your moments across Haldi, Mehendi, Sangeet, Wedding, and Reception—with no separate server storing your photos.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="gsi-material-button w-full sm:w-auto"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg viewBox="0 0 48 48" className="w-5 h-5 block" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                </div>
                <span>{isSigningIn ? 'Connecting to Google…' : 'Sign in with Google'}</span>
              </div>
            </button>

            <span className="text-xs text-zinc-500">
              Read-only access · Works on iPhone &amp; Android
            </span>
          </div>

          {notice && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 max-w-xl"
            >
              {notice}
            </div>
          )}

          <div className="pt-6 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-zinc-900">
                <FolderLock className="w-4 h-4 text-rose-900 shrink-0" />
                <span className="text-sm font-semibold">Drive as database</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Reads index, thumbnails, 720p videos, and originals directly from your shared Google Drive folder.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-zinc-900">
                <Camera className="w-4 h-4 text-rose-900 shrink-0" />
                <span className="text-sm font-semibold">On-device selfie</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Your selfie is matched locally on your phone and never uploaded or saved anywhere.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-zinc-900">
                <Smartphone className="w-4 h-4 text-rose-900 shrink-0" />
                <span className="text-sm font-semibold">iOS &amp; Android ready</span>
              </div>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Install straight to your home screen for offline index search and full-screen viewing.
              </p>
            </div>
          </div>
        </section>

        <aside className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-rose-900 shrink-0" />
              <h2 className="font-display text-2xl font-semibold text-zinc-900">
                Permission &amp; privacy notice
              </h2>
            </div>

            <div className="space-y-4 text-sm text-zinc-600 leading-relaxed">
              <p>
                To browse the shared wedding folder, Google requires the read-only Drive permission (<span className="font-mono text-xs text-zinc-800">drive.readonly</span>). Google treats this as a broad permission that allows reading files your account can access, so we only ever query the wedding folder you select.
              </p>
              <p>
                Nothing is written, renamed, or deleted inside your Google Drive. This app has no hosted server and no external database.
              </p>
              <div className="pt-4 border-t border-zinc-100 space-y-2 text-xs text-zinc-500">
                <p>Anyone the Google Drive folder is shared with can open every photo and video in the collection.</p>
                <p>To revoke someone’s access, remove them from Google Drive sharing settings.</p>
                <p>The wedding admin account can update the linked Drive folder, event list, and contact details via <span className="font-mono text-zinc-700">config.json</span>.</p>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500 tabular-nums">
              <span>5 events indexed</span>
              <span aria-hidden="true">·</span>
              <span>Haldi to Reception</span>
              <span aria-hidden="true">·</span>
              <span>Admin enabled</span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
