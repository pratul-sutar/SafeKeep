import * as faceapi from '@vladmandic/face-api';
import type {
  DetectedFaceEntry,
  FaceCluster,
  FacesJsonData,
  MediaItem,
  PeopleBinData,
  WeddingIndex,
} from '../types';
import { fetchAuthenticatedBlobUrl } from './drive';
import {
  loadPhotoFaceEntries,
  saveFaceClusters,
  savePhotoFaceEntries,
} from './cache';

const MODEL_URL = '/models';
let loadFastPromise: Promise<void> | null = null;
let loadAccuratePromise: Promise<void> | null = null;
let fastModelsLoaded = false;
let accurateModelsLoaded = false;

export interface SelfieDescriptorResult {
  descriptor: Float32Array;
  score: number;
  faceCount: number;
}

export interface ClusterMatchCandidate {
  cluster: FaceCluster;
  distance: number;
  confidence: number;
}

export interface IndexScanProgress {
  scanned: number;
  total: number;
  facesFound: number;
  cachedHits: number;
  zeroFacePhotos: number;
  failedPhotos: number;
  currentFileName: string;
}

export type ScanSpeedMode = 'fast' | 'accurate';

export async function loadFaceModels(mode: ScanSpeedMode = 'fast'): Promise<void> {
  if (mode === 'fast') {
    if (fastModelsLoaded) return;
    if (!loadFastPromise) {
      loadFastPromise = Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ])
        .then(() => {
          fastModelsLoaded = true;
        })
        .catch((err) => {
          loadFastPromise = null;
          throw err;
        });
    }
    return loadFastPromise;
  }

  if (accurateModelsLoaded) return;
  if (!loadAccuratePromise) {
    loadAccuratePromise = Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ])
      .then(() => {
        fastModelsLoaded = true;
        accurateModelsLoaded = true;
      })
      .catch((err) => {
        loadAccuratePromise = null;
        throw err;
      });
  }
  return loadAccuratePromise;
}

function drawResizedToCanvas(
  source: HTMLImageElement | HTMLVideoElement,
  maxDim: number
): HTMLCanvasElement {
  const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!srcW || !srcH) {
    throw new Error('Image dimensions were not available yet.');
  }
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas for face detection.');
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

function cropFaceAvatar(
  sourceCanvas: HTMLCanvasElement,
  box: { x: number; y: number; width: number; height: number },
  size = 96
): string {
  const pad = Math.max(box.width, box.height) * 0.28;
  const side = Math.max(box.width, box.height) + pad * 2;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const sx = Math.max(0, cx - side / 2);
  const sy = Math.max(0, cy - side / 2);
  const sw = Math.min(sourceCanvas.width - sx, side);
  const sh = Math.min(sourceCanvas.height - sy, side);

  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#F4F4F5';
  ctx.fillRect(0, 0, size, size);
  if (sw > 0 && sh > 0) {
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, size, size);
  }
  const url = out.toDataURL('image/jpeg', 0.72);
  out.width = 0;
  out.height = 0;
  return url;
}

export async function extractSelfieDescriptor(
  source: HTMLImageElement | HTMLVideoElement
): Promise<SelfieDescriptorResult> {
  await loadFaceModels('fast');
  const canvas = drawResizedToCanvas(source, 480);

  try {
    let detections = await faceapi
      .detectAllFaces(
        canvas,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.3 })
      )
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (detections.length === 0) {
      await loadFaceModels('accurate');
      detections = await faceapi
        .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.3 }))
        .withFaceLandmarks()
        .withFaceDescriptors();
    }

    if (detections.length === 0) {
      throw new Error(
        'No face was clearly detected in your selfie. Face the camera directly in brighter light and try again.'
      );
    }

    const best = detections.reduce((prev, curr) => {
      const pa = prev.detection.box.width * prev.detection.box.height;
      const ca = curr.detection.box.width * curr.detection.box.height;
      return ca > pa ? curr : prev;
    });

    return {
      descriptor: new Float32Array(best.descriptor),
      score: best.detection.score,
      faceCount: detections.length,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function upgradeDriveThumbnail(url: string, size = 1280): string {
  // Handle common Google Drive thumbnailLink suffixes like =s220, =s220-c, or =w400-h300
  if (/=s\d+(-[a-zA-Z0-9]+)?/.test(url)) {
    return url.replace(/=s\d+(-[a-zA-Z0-9]+)?/, `=s${size}`);
  }
  if (/=w\d+-h\d+(-[a-zA-Z0-9]+)?/.test(url)) {
    return url.replace(/=w\d+-h\d+(-[a-zA-Z0-9]+)?/, `=s${size}`);
  }
  return url;
}

async function fetchFastUntaintedBlobUrl(
  token: string,
  item: MediaItem,
  targetSize: number
): Promise<{ url: string; shouldRevoke: boolean }> {
  // 1. Try Drive's resized thumbnailLink at high enough resolution for group photos
  if (item.thumbnailLink) {
    try {
      const sizedUrl = upgradeDriveThumbnail(item.thumbnailLink, targetSize);
      const res = await fetch(sizedUrl, { mode: 'cors' });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 1500) {
          return { url: URL.createObjectURL(blob), shouldRevoke: true };
        }
      }
    } catch {
      // Fall back to authenticated Drive media fetch (no CORS issue)
    }
  }

  // 2. Authenticated preview (or full original for maximum group-photo detail)
  if (targetSize >= 1200) {
    const targetId = item.previewDriveId || item.driveId;
    const url = await fetchAuthenticatedBlobUrl(token, targetId);
    return { url, shouldRevoke: false };
  }

  // 3. Fast mode fallback: pre-generated thumb if present, otherwise preview/original
  const fallbackId = item.previewDriveId || item.thumbDriveId || item.driveId;
  const url = await fetchAuthenticatedBlobUrl(token, fallbackId);
  return { url, shouldRevoke: false };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode Drive image'));
    img.src = url;
  });
}

function boxIoU(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const inter = interW * interH;
  if (inter <= 0) return 0;
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

async function detectFacesForIndex(
  img: HTMLImageElement,
  item: MediaItem,
  mode: ScanSpeedMode
): Promise<DetectedFaceEntry[]> {
  // Keep much higher resolution so small faces in wedding group photos remain crisp!
  const maxDim = mode === 'accurate' ? 1400 : 880;
  const minBoxPx = mode === 'accurate' ? 18 : 20;
  const canvas = drawResizedToCanvas(img, maxDim);
  try {
    const ssdDetections = await faceapi
      .detectAllFaces(
        canvas,
        mode === 'accurate'
          ? new faceapi.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 100 })
          : new faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.22 })
      )
      .withFaceLandmarks()
      .withFaceDescriptors();

    const combined = ssdDetections.filter(
      (d) => d.detection.box.width >= minBoxPx && d.detection.box.height >= minBoxPx
    );

    // In Accurate mode, run a second pass with TinyFaceDetector (608px input) to catch
    // angled/side/small back-row faces that SSD MobileNet sometimes misses, deduplicating by IoU.
    if (mode === 'accurate') {
      const tinyDetections = await faceapi
        .detectAllFaces(
          canvas,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 608, scoreThreshold: 0.22 })
        )
        .withFaceLandmarks()
        .withFaceDescriptors();

      for (const cand of tinyDetections) {
        const box = cand.detection.box;
        if (box.width < minBoxPx || box.height < minBoxPx) continue;
        const overlapsExisting = combined.some((existing) => boxIoU(existing.detection.box, box) > 0.3);
        if (!overlapsExisting) {
          combined.push(cand);
        }
      }
    } else if (combined.length === 0) {
      // Fast mode safety fallback: if TinyFaceDetector found zero faces, retry with SSD once
      await loadFaceModels('accurate');
      const retry = await faceapi
        .detectAllFaces(canvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 100 }))
        .withFaceLandmarks()
        .withFaceDescriptors();
      for (const cand of retry) {
        if (cand.detection.box.width >= minBoxPx && cand.detection.box.height >= minBoxPx) {
          combined.push(cand);
        }
      }
    }

    return combined.map((det) => ({
      descriptor: Array.from(det.descriptor),
      avatarDataUrl: cropFaceAvatar(canvas, det.detection.box, 96),
      score: det.detection.score,
      mediaId: item.id,
      driveId: item.driveId,
    }));
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function euclideanDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export function distanceToConfidence(distance: number): number {
  return Math.max(0, Math.min(100, Math.round((1 - distance / 1.05) * 100)));
}

/**
 * Fast greedy centroid clustering across all extracted 128-dim faces.
 * Preserves custom names from existing clusters whenever a re-scan happens.
 */
export function clusterFaceEntries(
  entries: DetectedFaceEntry[],
  clusterThreshold = 0.54,
  existingClusters: FaceCluster[] = []
): FaceCluster[] {
  // Sort highest-confidence faces first so cluster avatars & initial centroids are crisp!
  const sorted = [...entries].sort((a, b) => b.score - a.score);

  const working: Array<{
    id: string;
    name: string;
    sumVec: number[];
    centroid: number[];
    avatarDataUrl: string;
    bestScore: number;
    mediaSet: Set<string>;
    faceCount: number;
  }> = [];

  for (const entry of sorted) {
    let bestIdx = -1;
    let bestDist = Number.POSITIVE_INFINITY;

    for (let i = 0; i < working.length; i++) {
      const dist = euclideanDistance(entry.descriptor, working[i].centroid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestDist <= clusterThreshold) {
      const cluster = working[bestIdx];
      cluster.faceCount += 1;
      cluster.mediaSet.add(entry.mediaId);
      for (let d = 0; d < entry.descriptor.length; d++) {
        cluster.sumVec[d] += entry.descriptor[d];
        cluster.centroid[d] = cluster.sumVec[d] / cluster.faceCount;
      }
      if (entry.score > cluster.bestScore && entry.avatarDataUrl) {
        cluster.bestScore = entry.score;
        cluster.avatarDataUrl = entry.avatarDataUrl;
      }
    } else {
      const idx = working.length + 1;
      working.push({
        id: `person_${String(idx).padStart(3, '0')}`,
        name: `Person ${idx}`,
        sumVec: [...entry.descriptor],
        centroid: [...entry.descriptor],
        avatarDataUrl: entry.avatarDataUrl,
        bestScore: entry.score,
        mediaSet: new Set([entry.mediaId]),
        faceCount: 1,
      });
    }
  }

  // Carry over renamed labels from existing clusters if their centroids match closely
  const usedExisting = new Set<string>();
  const clusters: FaceCluster[] = working.map((c) => {
    let preservedName = c.name;
    let matchedExisting: FaceCluster | null = null;
    let bestDist = 0.45;
    for (const old of existingClusters) {
      if (usedExisting.has(old.id)) continue;
      if (!old.name || /^Person \d+$/.test(old.name)) continue;
      const dist = euclideanDistance(c.centroid, old.centroid);
      if (dist < bestDist) {
        bestDist = dist;
        matchedExisting = old;
      }
    }
    if (matchedExisting) {
      usedExisting.add(matchedExisting.id);
      preservedName = matchedExisting.name;
    }

    return {
      id: c.id,
      name: preservedName,
      avatarDataUrl: c.avatarDataUrl,
      centroid: c.centroid,
      mediaIds: Array.from(c.mediaSet),
      faceCount: c.faceCount,
      bestScore: c.bestScore,
    };
  });

  // Largest groups first (most photos at top!)
  clusters.sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.bestScore - a.bestScore);
  return clusters;
}

/**
 * Fast one-time / incremental folder indexer: downloads resized Drive thumbnails in parallel,
 * skips Drive photo IDs that are already indexed (unless forceFullRescan is true),
 * caches detected faces in IndexedDB, and merges new faces into existing clusters.
 */
export async function indexAllDrivePhotos(
  token: string,
  items: MediaItem[],
  options: {
    folderId: string;
    mode: ScanSpeedMode;
    existingClusters: FaceCluster[];
    knownIndexedDriveIds?: Set<string>;
    forceFullRescan?: boolean;
    clusterThreshold?: number;
    concurrency?: number;
    signal?: AbortSignal;
    onProgress?: (progress: IndexScanProgress) => void;
    onAuthError?: () => void;
  }
): Promise<{
  clusters: FaceCluster[];
  indexedDriveIds: string[];
  newPhotosScanned: number;
  zeroFacePhotos: number;
  failedPhotos: number;
  failedNames: string[];
}> {
  await loadFaceModels(options.mode);

  const photos = items.filter((i) => i.type === 'photo');
  const threshold = options.clusterThreshold ?? (options.mode === 'accurate' ? 0.5 : 0.52);
  const targetThumbSize = options.mode === 'accurate' ? 1400 : 880;
  const alreadyIndexed = options.forceFullRescan
    ? new Set<string>()
    : new Set<string>(options.knownIndexedDriveIds ?? []);

  const hasRemoteBaseline = !options.forceFullRescan && options.existingClusters.length > 0;
  const photosToProcess = hasRemoteBaseline
    ? photos.filter((p) => !alreadyIndexed.has(p.driveId))
    : photos;

  const newEntries: DetectedFaceEntry[] = [];
  const processedDriveIds = new Set<string>(alreadyIndexed);
  let scanned = 0;
  let cachedHits = hasRemoteBaseline ? photos.length - photosToProcess.length : 0;
  let newPhotosScanned = 0;
  let zeroFacePhotos = 0;
  let failedPhotos = 0;
  const failedNames: string[] = [];
  const concurrency = options.mode === 'accurate' ? 3 : (options.concurrency ?? 4);

  // Report skipped baseline immediately
  if (cachedHits > 0) {
    options.onProgress?.({
      scanned: cachedHits,
      total: photos.length,
      facesFound: 0,
      cachedHits,
      zeroFacePhotos: 0,
      failedPhotos: 0,
      currentFileName: `Skipping ${cachedHits} already-indexed photos…`,
    });
  }

  let cursor = 0;
  const worker = async () => {
    while (cursor < photosToProcess.length) {
      if (options.signal?.aborted) break;
      const currentIdx = cursor++;
      const item = photosToProcess[currentIdx];
      // v2 cache key invalidates earlier low-res 512px detections
      const cacheKey = `v2:${options.folderId}:${options.mode}:${item.driveId}`;

      let entries = options.forceFullRescan
        ? null
        : await loadPhotoFaceEntries<DetectedFaceEntry>(cacheKey);
      let loadSucceeded = true;

      if (entries) {
        cachedHits += 1;
      } else {
        let fetchedUrl: string | null = null;
        let shouldRevoke = false;
        try {
          const fetched = await fetchFastUntaintedBlobUrl(token, item, targetThumbSize);
          fetchedUrl = fetched.url;
          shouldRevoke = fetched.shouldRevoke;
          const img = await loadImage(fetchedUrl);
          entries = await detectFacesForIndex(img, item, options.mode);
          img.src = '';
          // Only cache results from photos that actually downloaded & decoded cleanly
          await savePhotoFaceEntries(cacheKey, entries);
          newPhotosScanned += 1;
        } catch (err) {
          if (err instanceof Error && err.name === 'DriveAuthError') {
            options.onAuthError?.();
            throw err;
          }
          loadSucceeded = false;
          failedPhotos += 1;
          if (failedNames.length < 10) failedNames.push(item.name);
          entries = [];
        } finally {
          if (shouldRevoke && fetchedUrl) {
            URL.revokeObjectURL(fetchedUrl);
          }
        }
      }

      if (loadSucceeded) {
        processedDriveIds.add(item.driveId);
        if (entries.length === 0) {
          zeroFacePhotos += 1;
        } else {
          newEntries.push(...entries);
        }
      }
      scanned += 1;
      options.onProgress?.({
        scanned: (hasRemoteBaseline ? photos.length - photosToProcess.length : 0) + scanned,
        total: photos.length,
        facesFound: newEntries.length,
        cachedHits,
        zeroFacePhotos,
        failedPhotos,
        currentFileName: item.name,
      });
    }
  };

  const workers = Array.from(
    { length: Math.min(concurrency, photosToProcess.length || 1) },
    () => worker()
  );
  await Promise.all(workers);

  let clusters: FaceCluster[];
  if (hasRemoteBaseline) {
    // Merge newly detected faces into existing cluster centroids without losing edits/renames/hides
    const working = options.existingClusters.map((c) => ({
      id: c.id,
      name: c.name,
      avatarDataUrl: c.avatarDataUrl,
      centroid: [...c.centroid],
      sumVec: c.centroid.map((v) => v * Math.max(1, c.faceCount)),
      mediaSet: new Set(c.mediaIds),
      faceCount: Math.max(1, c.faceCount),
      bestScore: c.bestScore,
    }));

    let nextNum = working.length + 1;
    const sortedNew = [...newEntries].sort((a, b) => b.score - a.score);
    for (const entry of sortedNew) {
      let bestIdx = -1;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < working.length; i++) {
        const dist = euclideanDistance(entry.descriptor, working[i].centroid);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0 && bestDist <= threshold) {
        const cluster = working[bestIdx];
        cluster.faceCount += 1;
        cluster.mediaSet.add(entry.mediaId);
        for (let d = 0; d < entry.descriptor.length; d++) {
          cluster.sumVec[d] += entry.descriptor[d];
          cluster.centroid[d] = cluster.sumVec[d] / cluster.faceCount;
        }
        if (entry.score > cluster.bestScore && entry.avatarDataUrl) {
          cluster.bestScore = entry.score;
          cluster.avatarDataUrl = entry.avatarDataUrl;
        }
      } else {
        let id = `person_${String(nextNum).padStart(3, '0')}`;
        while (working.some((w) => w.id === id)) {
          nextNum += 1;
          id = `person_${String(nextNum).padStart(3, '0')}`;
        }
        working.push({
          id,
          name: `Person ${nextNum}`,
          avatarDataUrl: entry.avatarDataUrl,
          centroid: [...entry.descriptor],
          sumVec: [...entry.descriptor],
          mediaSet: new Set([entry.mediaId]),
          faceCount: 1,
          bestScore: entry.score,
        });
        nextNum += 1;
      }
    }

    clusters = working
      .map((c) => ({
        id: c.id,
        name: c.name,
        avatarDataUrl: c.avatarDataUrl,
        centroid: c.centroid,
        mediaIds: Array.from(c.mediaSet),
        faceCount: c.faceCount,
        bestScore: c.bestScore,
      }))
      .sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.bestScore - a.bestScore);
  } else {
    clusters = clusterFaceEntries(newEntries, threshold, options.existingClusters);
  }

  await saveFaceClusters(options.folderId, clusters);
  return {
    clusters,
    indexedDriveIds: Array.from(processedDriveIds),
    newPhotosScanned,
    zeroFacePhotos,
    failedPhotos,
    failedNames,
  };
}

/**
 * Merges 2+ selected clusters into a single person (weighted centroid average, unioned mediaIds).
 */
export function mergeFaceClusters(clusters: FaceCluster[], idsToMerge: string[]): FaceCluster[] {
  const mergeSet = new Set(idsToMerge);
  if (mergeSet.size < 2) return clusters;

  const toMerge = clusters.filter((c) => mergeSet.has(c.id));
  if (toMerge.length < 2) return clusters;

  const remaining = clusters.filter((c) => !mergeSet.has(c.id));

  // Prefer the cluster with a custom renamed label; otherwise largest group
  const sorted = [...toMerge].sort((a, b) => {
    const aCustom = !/^Person \d+$/.test(a.name) ? 1 : 0;
    const bCustom = !/^Person \d+$/.test(b.name) ? 1 : 0;
    if (aCustom !== bCustom) return bCustom - aCustom;
    return b.mediaIds.length - a.mediaIds.length;
  });

  const primary = sorted[0];
  const dim = primary.centroid.length || 128;
  const sumVec = new Array<number>(dim).fill(0);
  let totalFaces = 0;
  const mediaSet = new Set<string>();
  let bestAvatar = primary.avatarDataUrl;
  let bestScore = primary.bestScore;

  for (const c of toMerge) {
    const w = Math.max(1, c.faceCount);
    totalFaces += w;
    for (let d = 0; d < dim; d++) {
      sumVec[d] += (c.centroid[d] ?? 0) * w;
    }
    for (const mid of c.mediaIds) {
      mediaSet.add(mid);
    }
    if (c.avatarDataUrl && c.bestScore >= bestScore) {
      bestScore = c.bestScore;
      bestAvatar = c.avatarDataUrl;
    }
  }

  const merged: FaceCluster = {
    id: primary.id,
    name: primary.name,
    avatarDataUrl: bestAvatar,
    centroid: sumVec.map((v) => v / Math.max(1, totalFaces)),
    mediaIds: Array.from(mediaSet),
    faceCount: totalFaces,
    bestScore,
  };

  return [merged, ...remaining].sort(
    (a, b) => b.mediaIds.length - a.mediaIds.length || b.bestScore - a.bestScore
  );
}

/**
 * Reconstructs full FaceCluster[] (avatars + names + mediaIds + centroids) directly from
 * Google Drive published files so guests never have to scan a single photo!
 */
export function buildClustersFromDriveFiles(
  index: WeddingIndex,
  peopleBin: PeopleBinData | null,
  facesJson: FacesJsonData | null
): FaceCluster[] {
  const vectorById = new Map<string, number[]>();
  if (peopleBin && peopleBin.dimension === 128) {
    for (const entry of peopleBin.entries) {
      vectorById.set(entry.personId, Array.from(entry.vector));
    }
  }

  const mediaByPerson = new Map<string, string[]>();
  for (const item of index.items) {
    if (!item.people) continue;
    for (const pid of item.people) {
      const list = mediaByPerson.get(pid) ?? [];
      list.push(item.id);
      mediaByPerson.set(pid, list);
    }
  }

  if (facesJson?.faces && facesJson.faces.length > 0) {
    return facesJson.faces
      .map((f) => ({
        id: f.id,
        name: f.name,
        avatarDataUrl: f.avatarDataUrl || '',
        centroid: vectorById.get(f.id) ?? [],
        mediaIds: f.mediaIds?.length ? f.mediaIds : mediaByPerson.get(f.id) ?? [],
        faceCount: Math.max(1, f.faceCount ?? 1),
        bestScore: f.bestScore ?? 1,
      }))
      .sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.bestScore - a.bestScore);
  }

  // Fallback: if only people.bin + index.json exist without faces.json
  if (peopleBin && peopleBin.dimension === 128 && peopleBin.entries.length > 0) {
    return peopleBin.entries
      .map((e) => ({
        id: e.personId,
        name: e.name,
        avatarDataUrl: '',
        centroid: Array.from(e.vector),
        mediaIds: mediaByPerson.get(e.personId) ?? [],
        faceCount: 1,
        bestScore: 1,
      }))
      .sort((a, b) => b.mediaIds.length - a.mediaIds.length);
  }

  return [];
}

/**
 * Instant (<5 ms) matching of a selfie descriptor against pre-indexed FaceClusters.
 */
export function matchSelfieToClusters(
  selfieDescriptor: ArrayLike<number>,
  clusters: FaceCluster[],
  maxDistance = 0.62,
  topK = 6
): ClusterMatchCandidate[] {
  return clusters
    .map((cluster) => {
      const distance = euclideanDistance(selfieDescriptor, cluster.centroid);
      return {
        cluster,
        distance,
        confidence: distanceToConfidence(distance),
      };
    })
    .filter((c) => c.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, topK);
}

function triggerDownload(blob: Blob, filename: string, delayMs = 0): void {
  const fire = () => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  if (delayMs > 0) {
    setTimeout(fire, delayMs);
  } else {
    fire();
  }
}

/**
 * Exports index.json, people.bin, and faces.json directly from Admin-curated FaceClusters
 * so the Admin can drop all 3 into Google Drive — giving every guest instant matching & avatars!
 */
export function downloadIndexAndPeopleBin(
  baseIndex: WeddingIndex,
  clusters: FaceCluster[],
  indexedDriveIds: string[] = []
): void {
  const mediaToPeople = new Map<string, string[]>();
  for (const cluster of clusters) {
    for (const mid of cluster.mediaIds) {
      const arr = mediaToPeople.get(mid) ?? [];
      arr.push(cluster.id);
      mediaToPeople.set(mid, arr);
    }
  }

  const now = new Date().toISOString();
  const mergedDriveIds = Array.from(
    new Set([
      ...(baseIndex.indexedDriveIds ?? []),
      ...indexedDriveIds,
    ])
  );

  const indexPayload: WeddingIndex = {
    version: 1,
    generatedAt: now,
    title: baseIndex.title || 'Our Wedding Album',
    events: baseIndex.events,
    people: clusters.map((c) => ({
      id: c.id,
      name: c.name,
      count: c.mediaIds.length,
    })),
    items: baseIndex.items.map((item) => ({
      ...item,
      people: mediaToPeople.get(item.id) ?? [],
    })),
    indexedDriveIds: mergedDriveIds,
    source: 'index.json',
  };

  // 1. Download index.json
  triggerDownload(
    new Blob([JSON.stringify(indexPayload, null, 2)], { type: 'application/json' }),
    'index.json',
    0
  );

  // 2. Download faces.json (cropped 96px avatars + cluster counts so guests never need to scan)
  const facesPayload: FacesJsonData = {
    version: 1,
    generatedAt: now,
    faces: clusters.map((c) => ({
      id: c.id,
      name: c.name,
      avatarDataUrl: c.avatarDataUrl,
      mediaIds: c.mediaIds,
      faceCount: c.faceCount,
      bestScore: c.bestScore,
    })),
  };
  triggerDownload(
    new Blob([JSON.stringify(facesPayload)], { type: 'application/json' }),
    'faces.json',
    300
  );

  // 3. Download people.bin (JSON header + packed Float32 centroids)
  if (clusters.length > 0) {
    const dim = clusters[0].centroid.length || 128;
    const validClusters = clusters.filter((c) => c.centroid.length === dim);
    if (validClusters.length > 0) {
      const headerObj = {
        model: 'face-api-128d',
        dimension: dim,
        people: validClusters.map((c) => ({ id: c.id, name: c.name })),
      };
      const headerBytes = new TextEncoder().encode(JSON.stringify(headerObj));
      const totalBytes = 4 + headerBytes.length + validClusters.length * dim * 4;
      const buffer = new ArrayBuffer(totalBytes);
      const view = new DataView(buffer);
      view.setUint32(0, headerBytes.length, true);
      new Uint8Array(buffer, 4, headerBytes.length).set(headerBytes);
      const floatArr = new Float32Array(buffer, 4 + headerBytes.length);
      validClusters.forEach((c, idx) => {
        floatArr.set(c.centroid.slice(0, dim), idx * dim);
      });

      triggerDownload(
        new Blob([buffer], { type: 'application/octet-stream' }),
        'people.bin',
        650
      );
    }
  }
}
