import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { WeddingConfig, WeddingIndex } from '../types';

interface EventsViewProps {
  config: WeddingConfig;
  index: WeddingIndex;
  onSelectEvent: (eventName: string) => void;
}

export const EventsView: React.FC<EventsViewProps> = ({
  config,
  index,
  onSelectEvent,
}) => {
  const events = useMemo(() => {
    const map = new Map<
      string,
      { name: string; subtitle: string; photos: number; videos: number }
    >();

    for (const ev of config.events) {
      if (!ev.enabled) continue;
      map.set(ev.name.toLowerCase(), {
        name: ev.name,
        subtitle: ev.subtitle || 'Wedding ceremony & portraits',
        photos: 0,
        videos: 0,
      });
    }

    for (const item of index.items) {
      const key = item.event.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: item.event,
          subtitle: 'Shared Drive album',
          photos: 0,
          videos: 0,
        });
      }
      const entry = map.get(key)!;
      if (item.type === 'video') entry.videos += 1;
      else entry.photos += 1;
    }

    return Array.from(map.values());
  }, [config.events, index.items]);

  const totalPhotos = index.items.filter((i) => i.type === 'photo').length;
  const totalVideos = index.items.filter((i) => i.type === 'video').length;

  return (
    <div className="space-y-8">
      <section className="space-y-2 pb-6 border-b border-zinc-200">
        <p className="text-xs text-zinc-500 tabular-nums">
          <span>{events.length} event albums</span>
          <span aria-hidden="true"> · </span>
          <span>{totalPhotos.toLocaleString()} photos</span>
          <span aria-hidden="true"> · </span>
          <span>{totalVideos.toLocaleString()} videos</span>
        </p>
        <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-zinc-900">
          Events
        </h1>
        <p className="text-sm text-zinc-600 max-w-xl">
          Browse every celebration directly from the shared Google Drive folder. Tap any album to view photos and 720p videos.
        </p>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {events.map((ev, idx) => (
          <button
            key={ev.name}
            type="button"
            onClick={() => onSelectEvent(ev.name)}
            className="group rounded-2xl border border-zinc-200 bg-white p-6 text-left flex flex-col justify-between min-h-[180px] hover:border-rose-900/40 hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-400 font-mono tabular-nums">
                <span>{String(idx + 1).padStart(2, '0')}</span>
                <ArrowRight className="w-4 h-4 text-zinc-300 group-hover:text-rose-900 group-hover:translate-x-0.5 transition-all" />
              </div>
              <div>
                <h2 className="font-display text-3xl font-semibold text-zinc-900 group-hover:text-rose-900 transition-colors">
                  {ev.name}
                </h2>
                <p className="mt-1 text-sm text-zinc-600">{ev.subtitle}</p>
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-zinc-100 text-xs text-zinc-500 tabular-nums">
              <span>{ev.photos.toLocaleString()} photos</span>
              <span aria-hidden="true"> · </span>
              <span>{ev.videos.toLocaleString()} videos</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
