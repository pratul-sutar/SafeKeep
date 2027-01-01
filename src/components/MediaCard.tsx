import React, { useEffect, useRef, useState } from 'react';
import { Play, Image as ImageIcon } from 'lucide-react';
import type { MediaItem } from '../types';
import { fetchAuthenticatedBlobUrl, formatDuration } from '../lib/drive';

interface MediaCardProps {
  item: MediaItem;
  token: string;
  onClick: () => void;
  onAuthError?: () => void;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  item,
  token,
  onClick,
  onAuthError,
}) => {
  const containerRef = useRef<HTMLButtonElement | null>(null);
  const [inView, setInView] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    let active = true;
    const preferredId = item.thumbDriveId || item.previewDriveId || (item.type === 'photo' ? item.driveId : '');

    if (!preferredId) {
      if (item.thumbnailLink) {
        setSrc(item.thumbnailLink);
      } else {
        setFailed(true);
      }
      return;
    }

    fetchAuthenticatedBlobUrl(token, preferredId)
      .then((blobUrl) => {
        if (active) setSrc(blobUrl);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && err.name === 'DriveAuthError') {
          onAuthError?.();
        } else if (item.thumbnailLink) {
          setSrc(item.thumbnailLink);
        } else {
          setFailed(true);
        }
      });

    return () => {
      active = false;
    };
  }, [inView, item.thumbDriveId, item.previewDriveId, item.driveId, item.thumbnailLink, item.type, token, onAuthError]);

  const duration = item.type === 'video' ? formatDuration(item.durationSec) : '';

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={onClick}
      className="group relative aspect-[4/5] w-full rounded-xl overflow-hidden bg-zinc-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-900 cursor-pointer"
      aria-label={`${item.type === 'video' ? 'Play video' : 'Open photo'} ${item.name}`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={item.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-3 text-zinc-400 bg-gradient-to-br from-zinc-100 to-zinc-200/70">
          {item.type === 'video' ? (
            <Play className="w-6 h-6 mb-1.5 opacity-70" />
          ) : (
            <ImageIcon className="w-6 h-6 mb-1.5 opacity-70" />
          )}
          <span className="text-[11px] font-medium text-zinc-500 text-center truncate w-full px-1">
            {item.name}
          </span>
        </div>
      )}

      {/* Subtle bottom scrim only for videos or hover caption */}
      {item.type === 'video' && (
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-end justify-between p-2.5 text-white">
          <Play className="w-4 h-4 fill-white shrink-0" />
          {duration && (
            <span className="font-mono text-[11px] font-medium tabular-nums">
              {duration}
            </span>
          )}
        </div>
      )}

      {item.type === 'photo' && (
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2.5">
          <span className="text-[11px] text-white/95 truncate">{item.event}</span>
        </div>
      )}
    </button>
  );
};
