import React, { useMemo, useState } from 'react';
import { Camera, Search, X, RefreshCw, Images, Users } from 'lucide-react';
import type { MediaItem, PersonRecord, WeddingConfig, WeddingIndex } from '../types';
import { MediaCard } from './MediaCard';

interface MyPhotosViewProps {
  token: string;
  config: WeddingConfig;
  index: WeddingIndex;
  selectedPerson: PersonRecord | null;
  selfieMatchIds: string[] | null;
  selectedEvent: string;
  onEventChange: (event: string) => void;
  onClearPerson: () => void;
  onOpenSelfie: () => void;
  onOpenPeople: () => void;
  onOpenMedia: (item: MediaItem, list: MediaItem[]) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onAuthError: () => void;
}

export const MyPhotosView: React.FC<MyPhotosViewProps> = ({
  token,
  config,
  index,
  selectedPerson,
  selfieMatchIds,
  selectedEvent,
  onEventChange,
  onClearPerson,
  onOpenSelfie,
  onOpenPeople,
  onOpenMedia,
  onRefresh,
  isRefreshing,
  onAuthError,
}) => {
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(40);

  const eventOptions = useMemo(() => {
    const configured = config.events.filter((e) => e.enabled).map((e) => e.name);
    const fromIndex = index.events.filter(Boolean);
    const merged = Array.from(new Set([...configured, ...fromIndex]));
    return ['All', ...merged];
  }, [config.events, index.events]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchSet = selfieMatchIds ? new Set(selfieMatchIds) : null;
    const list = index.items.filter((item) => {
      if (matchSet && !matchSet.has(item.id)) {
        return false;
      }
      if (!matchSet && selectedPerson && item.people && !item.people.includes(selectedPerson.id)) {
        return false;
      }
      if (!matchSet && selectedPerson && !item.people) {
        return false;
      }
      if (selectedEvent !== 'All' && item.event.toLowerCase() !== selectedEvent.toLowerCase()) {
        return false;
      }
      if (mediaFilter !== 'all' && item.type !== mediaFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.event}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (selfieMatchIds && selfieMatchIds.length > 0) {
      const order = new Map(selfieMatchIds.map((id, idx) => [id, idx]));
      list.sort((a, b) => (order.get(a.id) ?? 999999) - (order.get(b.id) ?? 999999));
    }

    return list;
  }, [index.items, selfieMatchIds, selectedPerson, selectedEvent, mediaFilter, query]);

  const photoCount = filteredItems.filter((i) => i.type === 'photo').length;
  const videoCount = filteredItems.filter((i) => i.type === 'video').length;
  const displayed = filteredItems.slice(0, visibleCount);

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
        <div className="space-y-1.5">
          <p className="text-xs text-zinc-500 tabular-nums">
            <span>{config.subtitle}</span>
            <span aria-hidden="true"> · </span>
            <span>{photoCount.toLocaleString()} photos</span>
            <span aria-hidden="true"> · </span>
            <span>{videoCount.toLocaleString()} videos</span>
            {index.source === 'drive-scan' && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Direct Drive scan</span>
              </>
            )}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-zinc-900">
            {selectedPerson
              ? `${selectedPerson.name}’s Photos`
              : selfieMatchIds
              ? 'My Selfie Matches'
              : 'All Wedding Photos'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(selectedPerson || selfieMatchIds) && (
            <button
              type="button"
              onClick={onClearPerson}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Show all</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPeople}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border border-zinc-300 bg-white text-zinc-800 text-xs font-medium hover:bg-zinc-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            <span>Browse people</span>
          </button>
          <button
            type="button"
            onClick={onOpenSelfie}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-rose-900 text-white text-xs font-medium hover:bg-rose-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>{selectedPerson || selfieMatchIds ? 'Retake selfie' : 'Find with selfie'}</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Sync index from Google Drive"
            className="min-w-[44px] min-h-[44px] rounded-full border border-zinc-300 bg-white flex items-center justify-center text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
          role="tablist"
          aria-label="Filter by wedding event"
        >
          {eventOptions.map((ev) => {
            const active = selectedEvent.toLowerCase() === ev.toLowerCase();
            return (
              <button
                key={ev}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onEventChange(ev);
                  setVisibleCount(40);
                }}
                className={`min-h-[40px] px-4 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200/80'
                }`}
              >
                {ev}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex items-center p-1 rounded-full bg-zinc-100 shrink-0">
            {(['all', 'photo', 'video'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setMediaFilter(t);
                  setVisibleCount(40);
                }}
                className={`min-h-[32px] px-3 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  mediaFilter === t ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {t === 'all' ? 'All' : t === 'photo' ? 'Photos' : 'Videos'}
              </button>
            ))}
          </div>

          <div className="relative flex-1 lg:w-56">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(40);
              }}
              placeholder="Search filename…"
              aria-label="Search photos and videos"
              className="w-full min-h-[40px] pl-9 pr-3 rounded-full border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
        </div>
      </section>

      {/* Media Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center space-y-3">
          <Images className="w-7 h-7 text-zinc-400 mx-auto" />
          <h2 className="font-display text-2xl font-semibold text-zinc-900">
            No matching photos or videos
          </h2>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            {index.items.length === 0
              ? 'The linked Google Drive folder does not have any indexed photos or videos yet. Upload media into event folders (Haldi, Mehendi, Sangeet, Wedding, Reception) or publish index.json.'
              : 'Try clearing your event filter or search term to view more moments from the collection.'}
          </p>
          {(selectedEvent !== 'All' || mediaFilter !== 'all' || query || selectedPerson || selfieMatchIds) && (
            <button
              type="button"
              onClick={() => {
                onEventChange('All');
                setMediaFilter('all');
                setQuery('');
                onClearPerson();
              }}
              className="mt-2 inline-flex items-center justify-center min-h-[44px] px-5 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
            {displayed.map((item) => (
              <MediaCard
                key={item.id}
                item={item}
                token={token}
                onClick={() => onOpenMedia(item, filteredItems)}
                onAuthError={onAuthError}
              />
            ))}
          </div>

          {visibleCount < filteredItems.length && (
            <div className="pt-4 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + 40)}
                className="inline-flex items-center justify-center min-h-[48px] px-7 rounded-full border border-zinc-300 bg-white text-sm font-medium text-zinc-900 hover:bg-zinc-50 transition-colors cursor-pointer"
              >
                Load more ({(filteredItems.length - visibleCount).toLocaleString()} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
