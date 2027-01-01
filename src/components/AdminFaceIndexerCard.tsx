import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  EyeOff,
  GitMerge,
  Pencil,
  RefreshCw,
  Square,
  Users,
} from 'lucide-react';
import type { FaceCluster, WeddingIndex } from '../types';
import {
  downloadIndexAndPeopleBin,
  indexAllDrivePhotos,
  mergeFaceClusters,
  type IndexScanProgress,
  type ScanSpeedMode,
} from '../lib/faceEngine';

interface AdminFaceIndexerCardProps {
  token: string;
  folderId: string;
  driveFolderUrl?: string;
  index: WeddingIndex;
  clusters: FaceCluster[];
  indexedDriveIds: string[];
  onClustersUpdated: (clusters: FaceCluster[], indexedDriveIds: string[]) => void;
  onRenameCluster: (clusterId: string, newName: string) => void;
  onHideCluster: (clusterId: string) => void;
  onAuthError: (message?: string) => void;
}

export const AdminFaceIndexerCard: React.FC<AdminFaceIndexerCardProps> = ({
  token,
  folderId,
  driveFolderUrl,
  index,
  clusters,
  indexedDriveIds,
  onClustersUpdated,
  onRenameCluster,
  onHideCluster,
  onAuthError,
}) => {
  const abortRef = useRef<AbortController | null>(null);
  const [scanMode, setScanMode] = useState<ScanSpeedMode>('accurate');
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<IndexScanProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [mergeSelectedIds, setMergeSelectedIds] = useState<string[]>([]);

  const photos = index.items.filter((i) => i.type === 'photo');
  const indexedSet = new Set(indexedDriveIds);
  const alreadyIndexedCount = photos.filter((p) => indexedSet.has(p.driveId)).length;
  const newPhotosCount = Math.max(0, photos.length - alreadyIndexedCount);

  const runScan = async (forceFullRescan: boolean) => {
    if (photos.length === 0) {
      setError('No photos found in this Google Drive folder yet.');
      return;
    }

    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    setError(null);
    setNotice(null);
    setIsScanning(true);
    setProgress({
      scanned: 0,
      total: photos.length,
      facesFound: 0,
      cachedHits: 0,
      zeroFacePhotos: 0,
      failedPhotos: 0,
      currentFileName: 'Preparing high-resolution face models…',
    });

    try {
      const result = await indexAllDrivePhotos(token, index.items, {
        folderId,
        mode: scanMode,
        existingClusters: forceFullRescan ? [] : clusters,
        knownIndexedDriveIds: forceFullRescan ? new Set() : indexedSet,
        forceFullRescan,
        clusterThreshold: scanMode === 'accurate' ? 0.5 : 0.52,
        concurrency: scanMode === 'accurate' ? 3 : 4,
        signal: abort.signal,
        onProgress: (p) => {
          if (!abort.signal.aborted) setProgress(p);
        },
        onAuthError: () => onAuthError(),
      });

      onClustersUpdated(result.clusters, result.indexedDriveIds);
      setMergeSelectedIds([]);
      const extraDetails = [
        `${result.newPhotosScanned} newly scanned`,
        result.zeroFacePhotos > 0 ? `${result.zeroFacePhotos} with no faces` : null,
        result.failedPhotos > 0
          ? `${result.failedPhotos} failed to load${result.failedNames.length ? ` (${result.failedNames.slice(0, 3).join(', ')})` : ''}`
          : null,
      ]
        .filter(Boolean)
        .join(', ');
      setNotice(
        `Done! ${result.clusters.length} people mapped (${extraDetails}). Review, rename, or merge below, then download the 3 index files and drop them into Google Drive.`
      );
    } catch (err) {
      if (!abort.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Face scan failed.');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const toggleMergeSelect = (id: string) => {
    setMergeSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleMergeSelected = () => {
    if (mergeSelectedIds.length < 2) return;
    const merged = mergeFaceClusters(clusters, mergeSelectedIds);
    onClustersUpdated(merged, indexedDriveIds);
    setNotice(`Merged ${mergeSelectedIds.length} face groups into one person.`);
    setMergeSelectedIds([]);
  };

  const handleExportPackage = () => {
    downloadIndexAndPeopleBin(index, clusters, indexedDriveIds);
    setNotice(
      'Downloaded index.json, faces.json, and people.bin. Upload all 3 to the root of your shared Google Drive folder so every guest gets instant matching and face thumbnails with zero scanning.'
    );
  };

  const commitRename = (clusterId: string) => {
    const trimmed = editValue.trim();
    if (trimmed) onRenameCluster(clusterId, trimmed);
    setEditingId(null);
  };

  const pct =
    progress && progress.total > 0 ? Math.round((progress.scanned / progress.total) * 100) : 0;

  const filteredClusters = clusters.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-zinc-900">
            02. Face indexing &amp; publishing (Admin only)
          </h2>
          <p className="text-sm text-zinc-600 tabular-nums">
            {photos.length.toLocaleString()} photos · {alreadyIndexedCount.toLocaleString()} indexed ·{' '}
            {newPhotosCount.toLocaleString()} new · {clusters.length} people mapped
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-full bg-zinc-100">
            {(['accurate', 'fast'] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={isScanning}
                onClick={() => setScanMode(m)}
                className={`min-h-[32px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                  scanMode === m ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {m === 'accurate' ? 'Accurate (1400px)' : 'Fast (880px)'}
              </button>
            ))}
          </div>

          {isScanning ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={photos.length === 0}
                onClick={() => void runScan(false)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {clusters.length > 0 && newPhotosCount > 0
                    ? `Scan ${newPhotosCount} new photos`
                    : clusters.length > 0
                    ? 'Check new photos'
                    : 'Scan all photos once'}
                </span>
              </button>
              {clusters.length > 0 && (
                <button
                  type="button"
                  disabled={photos.length === 0}
                  onClick={() => void runScan(true)}
                  className="min-h-[42px] px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  Full re-scan
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isScanning && progress && (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-4 h-4 rounded-full border-2 border-zinc-300 border-t-rose-900 animate-spin shrink-0" />
              <p className="text-xs font-medium text-zinc-900 truncate">
                Indexing faces ({progress.scanned}/{progress.total}) · {pct}%
              </p>
            </div>
            <span className="text-xs text-zinc-500 font-mono tabular-nums shrink-0">
              {progress.facesFound} faces
              {progress.cachedHits > 0 ? ` · ${progress.cachedHits} skipped` : ''}
              {progress.failedPhotos > 0 ? ` · ${progress.failedPhotos} failed` : ''}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-200 overflow-hidden">
            <div
              className="h-full bg-rose-900 transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] text-zinc-500 truncate">{progress.currentFileName}</p>
        </div>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          {notice}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2 text-xs text-rose-900">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {clusters.length > 0 && (
        <div className="space-y-4 pt-2 border-t border-zinc-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportPackage}
                className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full bg-rose-900 text-white text-xs font-medium hover:bg-rose-950 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Drive index (3 files)</span>
              </button>
              {driveFolderUrl && (
                <a
                  href={driveFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 whitespace-nowrap"
                >
                  <span>Open Drive folder</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {mergeSelectedIds.length >= 2 && (
                <button
                  type="button"
                  onClick={handleMergeSelected}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  <span>Merge {mergeSelectedIds.length} selected</span>
                </button>
              )}
              {mergeSelectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMergeSelectedIds([])}
                  className="text-xs text-zinc-500 hover:text-zinc-900 px-2 cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>

            {clusters.length > 6 && (
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter people…"
                className="min-h-[38px] px-3.5 rounded-full border border-zinc-200 bg-white text-xs sm:w-44 focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
              />
            )}
          </div>

          <p className="text-xs text-zinc-500 leading-relaxed">
            Rename key people, tick 2 or more duplicate faces to merge them, or hide stray background faces. Then download <span className="font-mono text-zinc-700">index.json</span>, <span className="font-mono text-zinc-700">faces.json</span>, and <span className="font-mono text-zinc-700">people.bin</span> and upload them to your Drive folder root. Guests never need to scan.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {filteredClusters.map((cluster) => {
              const isSelected = mergeSelectedIds.includes(cluster.id);
              const isEditing = editingId === cluster.id;
              return (
                <div
                  key={cluster.id}
                  className={`rounded-xl border p-2 transition-colors ${
                    isSelected ? 'border-rose-900 bg-rose-50/40' : 'border-zinc-200 bg-white'
                  }`}
                >
                  <div className="relative aspect-square rounded-lg overflow-hidden bg-zinc-100">
                    {cluster.avatarDataUrl ? (
                      <img
                        src={cluster.avatarDataUrl}
                        alt={cluster.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-400">
                        <Users className="w-6 h-6" />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleMergeSelect(cluster.id)}
                      aria-label={`Select ${cluster.name} to merge`}
                      className={`absolute top-1.5 left-1.5 w-6 h-6 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-rose-900 border-rose-900 text-white'
                          : 'bg-white/90 border-zinc-300 text-transparent hover:border-zinc-500'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>

                    <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(cluster.id);
                          setEditValue(cluster.name);
                        }}
                        aria-label={`Rename ${cluster.name}`}
                        className="w-6 h-6 rounded-md bg-black/60 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMergeSelectedIds((prev) => prev.filter((id) => id !== cluster.id));
                          onHideCluster(cluster.id);
                        }}
                        aria-label={`Hide ${cluster.name}`}
                        className="w-6 h-6 rounded-md bg-black/60 text-white flex items-center justify-center hover:bg-rose-900 cursor-pointer"
                      >
                        <EyeOff className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 px-0.5">
                    {isEditing ? (
                      <input
                        autoFocus
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => commitRename(cluster.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(cluster.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="w-full px-1.5 py-0.5 text-xs rounded border border-rose-900 focus:outline-none"
                      />
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-zinc-900 truncate">
                          {cluster.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                          {cluster.mediaIds.length} photo{cluster.mediaIds.length === 1 ? '' : 's'}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
