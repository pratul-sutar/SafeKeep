import React, { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'subtle' | 'compact';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'subtle',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const baseClass =
    variant === 'primary'
      ? 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'compact'
      ? 'inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-[40px] px-3 sm:px-3.5 rounded-full border border-zinc-300 bg-white text-zinc-800 text-[11px] sm:text-xs font-medium hover:bg-zinc-50 hover:border-zinc-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-full border border-zinc-300 bg-white text-zinc-800 text-xs font-medium hover:bg-zinc-50 hover:border-zinc-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button type="button" onClick={handleClick} className={`${baseClass} ${className}`}>
        <Download className="w-4 h-4" />
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install Keepsake on your phone"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-xl border border-zinc-200">
            <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto mb-5 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-2xl font-semibold text-zinc-900">
                  Install on iOS &amp; Android
                </h3>
                <p className="mt-1 text-sm text-zinc-600">
                  Add Keepsake to your home screen for full-screen browsing and offline index caching.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 flex items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-6 space-y-5">
              <div className="pb-5 border-b border-zinc-100">
                <p className="text-sm font-semibold text-zinc-900">iPhone &amp; iPad (Safari)</p>
                <ol className="mt-2.5 space-y-2 text-sm text-zinc-600">
                  <li className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-zinc-400 tabular-nums">01</span>
                    <Share className="w-4 h-4 text-rose-800 shrink-0" />
                    <span>Tap the Share button in Safari’s toolbar.</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-zinc-400 tabular-nums">02</span>
                    <PlusSquare className="w-4 h-4 text-rose-800 shrink-0" />
                    <span>Scroll down and select Add to Home Screen.</span>
                  </li>
                </ol>
              </div>

              <div>
                <p className="text-sm font-semibold text-zinc-900">Android (Chrome)</p>
                <ol className="mt-2.5 space-y-2 text-sm text-zinc-600">
                  <li className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-zinc-400 tabular-nums">01</span>
                    <span>Open the browser menu (three dots, top-right).</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <span className="font-mono text-xs text-zinc-400 tabular-nums">02</span>
                    <span>Tap Install app or Add to Home screen.</span>
                  </li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[48px] rounded-full bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
