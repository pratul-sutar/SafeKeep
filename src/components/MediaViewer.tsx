import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  Share2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaItem } from '../types';
import {
  downloadOriginalFile,
  fetchAuthenticatedBlobUrl,
  formatBytes,
} from '../lib/drive';

interface MediaViewerProps {
  token: string;
  item: MediaItem;
  list: MediaItem[];
  onClose: () => void;
  onNavigate: (nextItem: MediaItem) => void;
  onReport: (item: MediaItem) => void;
  onAuthError: () => void;
}

export const MediaViewer: React.FC<MediaViewerProps> = ({
  token,
  item,
  list,
  onClose,
  onNavigate,
  onReport,
  onAuthError,
}) => {
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const currentIdx = list.findIndex((m) => m.id === item.id);
  const hasPrev = currentIdx > 0;
  const hasNext = currentIdx >= 0 && currentIdx < list.length - 1;

  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setError(null);
    setLoading(true);
    setMediaUrl(null);

    let active = true;
    const targetFileId =
      item.type === 'video'
        ? item.video720DriveId || item.driveId
        : item.previewDriveId || item.driveId || item.thumbDriveId;

    if (!targetFileId) {
      setError('No Google Drive file ID found for this item.');
      setLoading(false);
      return;
    }

    fetchAuthenticatedBlobUrl(token, targetFileId)
      .then((url) => {
        if (active) {
          setMediaUrl(url);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && err.name === 'DriveAuthError') {
          onAuthError();
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load file from Google Drive.');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [item, token, onAuthError]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onNavigate(list[currentIdx - 1]);
      if (e.key === 'ArrowRight' && hasNext) onNavigate(list[currentIdx + 1]);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [currentIdx, hasNext, hasPrev, list, onClose, onNavigate]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadOriginalFile(token, item.driveId, item.name);
    } catch (err) {
      if (err instanceof Error && err.name === 'DriveAuthError') {
        onAuthError();
      } else {
        setError('Could not download the original file.');
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.name,
          text: `${item.event} — ${item.name}`,
          url: window.location.href,
        });
      } else {
        await navigator.clipboard.writeText(`${item.name} (${item.event})`);
      }
    } catch {
      // User cancelled share sheet
    }
  };

  const handleZoomToggle = () => {
    if (scale > 1) {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    } else {
      setScale(2.25);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950 text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Viewing ${item.name}`}
    >
      {/* Top Bar */}
      <div className="h-14 px-4 flex items-center justify-between gap-4 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{item.name}</p>
          <p className="text-xs text-zinc-400 truncate tabular-nums">
            {item.event}
            {currentIdx >= 0 ? (
              <>
                <span aria-hidden="true"> · </span>
                <span>
                  {currentIdx + 1} / {list.length}
                </span>
              </>
            ) : null}
            {item.sizeBytes ? (
              <>
                <span aria-hidden="true"> · </span>
                <span>{formatBytes(item.sizeBytes)}</span>
              </>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close viewer"
          className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Stage */}
      <div
        className="flex-1 relative flex items-center justify-center overflow-hidden select-none touch-none"
        onTouchStart={(e) => {
          if (scale === 1 && e.touches.length === 1) {
            touchStartXRef.current = e.touches[0].clientX;
          }
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current !== null && e.changedTouches.length === 1) {
            const dx = e.changedTouches[0].clientX - touchStartXRef.current;
            if (dx > 60 && hasPrev) onNavigate(list[currentIdx - 1]);
            if (dx < -60 && hasNext) onNavigate(list[currentIdx + 1]);
          }
          touchStartXRef.current = null;
        }}
        onPointerDown={(e) => {
          if (scale > 1) {
            dragStartRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
          }
        }}
        onPointerMove={(e) => {
          if (dragStartRef.current && scale > 1) {
            setOffset({
              x: e.clientX - dragStartRef.current.x,
              y: e.clientY - dragStartRef.current.y,
            });
          }
        }}
        onPointerUp={() => {
          dragStartRef.current = null;
        }}
      >
        {loading && (
          <div className="w-8 h-8 rounded-full border-2 border-white/25 border-t-white animate-spin" />
        )}

        {error && !loading && (
          <div className="px-6 py-4 rounded-xl bg-white/10 text-sm text-zinc-200 max-w-md text-center">
            {error}
          </div>
        )}

        {mediaUrl && !loading && item.type === 'video' && (
          <video
            src={mediaUrl}
            controls
            playsInline
            autoPlay
            className="max-h-full max-w-full rounded"
          />
        )}

        {mediaUrl && !loading && item.type === 'photo' && (
          <img
            src={mediaUrl}
            alt={item.name}
            referrerPolicy="no-referrer"
            onDoubleClick={handleZoomToggle}
            style={{
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            }}
            className="max-h-full max-w-full object-contain transition-transform duration-150 ease-out cursor-grab active:cursor-grabbing"
          />
        )}

        {hasPrev && (
          <button
            type="button"
            onClick={() => onNavigate(list[currentIdx - 1])}
            aria-label="Previous item"
            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 min-w-[48px] min-h-[48px] rounded-full bg-black/50 hover:bg-black/75 border border-white/15 items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {hasNext && (
          <button
            type="button"
            onClick={() => onNavigate(list[currentIdx + 1])}
            aria-label="Next item"
            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 min-w-[48px] min-h-[48px] rounded-full bg-black/50 hover:bg-black/75 border border-white/15 items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="px-4 py-3 pb-safe border-t border-white/10 flex items-center justify-center gap-2 sm:gap-3 shrink-0 bg-zinc-950/95">
        {item.type === 'photo' && (
          <button
            type="button"
            onClick={handleZoomToggle}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors cursor-pointer"
          >
            {scale > 1 ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            <span>{scale > 1 ? 'Reset zoom' : 'Zoom'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-5 rounded-full bg-white text-zinc-900 hover:bg-zinc-200 disabled:opacity-60 text-xs font-semibold transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{downloading ? 'Saving…' : 'Download'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleShare()}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
          <span className="hidden sm:inline">Share</span>
        </button>

        <button
          type="button"
          onClick={() => onReport(item)}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-rose-900/70 text-xs font-medium transition-colors cursor-pointer"
        >
          <Flag className="w-4 h-4" />
          <span className="hidden sm:inline">Wrong match</span>
        </button>
      </div>
    </div>
  );
};
