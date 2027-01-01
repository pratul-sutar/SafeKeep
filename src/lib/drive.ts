import type {
  DriveFileMeta,
  DriveFolderInspection,
  MediaItem,
  WeddingIndex,
} from '../types';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function extractFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Raw Drive folder ID
  if (/^[a-zA-Z0-9_-]{15,80}$/.test(trimmed)) {
    return trimmed;
  }

  // Standard folder URLs: https://drive.google.com/drive/folders/ID or /u/0/folders/ID
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];

  // Query parameter ?id=ID
  try {
    const url = new URL(trimmed);
    const idParam = url.searchParams.get('id') || url.searchParams.get('folder');
    if (idParam && /^[a-zA-Z0-9_-]{10,80}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    // Not a full URL
  }

  return null;
}

async function driveFetch(url: string, token: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = '';
    let reason = '';
    try {
      const json = await res.json();
      detail = json?.error?.message || '';
      reason = json?.error?.errors?.[0]?.reason || '';
    } catch {
      detail = await res.text();
    }
    const lowerDetail = detail.toLowerCase();
    if (
      res.status === 403 &&
      (lowerDetail.includes('insufficient authentication scopes') ||
        lowerDetail.includes('insufficient permission') ||
        reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ||
        reason === 'insufficientPermissions')
    ) {
      throw new DriveAuthError(
        'Google Drive permission is missing from this sign-in session. Please click "Sign in with Google" again and check the box for Google Drive access.'
      );
    }
    if (res.status === 404) {
      throw new Error(
        'Folder not found for this Google account. Make sure you signed in with the exact Google account that owns or can view this Drive folder.'
      );
    }
    throw new Error(detail || `Google Drive request failed (${res.status})`);
  }
  return res;
}

export async function listFolderFiles(
  token: string,
  folderId: string,
  maxItems = 500
): Promise<DriveFileMeta[]> {
  const items: DriveFileMeta[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`,
      fields:
        'nextPageToken,files(id,name,mimeType,size,modifiedTime,thumbnailLink,parents,imageMediaMetadata,videoMediaMetadata)',
      pageSize: String(Math.min(100, maxItems - items.length)),
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
      orderBy: 'name',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await driveFetch(`${DRIVE_API}/files?${params.toString()}`, token);
    const data = (await res.json()) as { nextPageToken?: string; files?: DriveFileMeta[] };
    if (data.files) {
      items.push(...data.files);
    }
    pageToken = data.nextPageToken;
  } while (pageToken && items.length < maxItems);

  return items;
}

export async function searchWeddingFolders(token: string): Promise<Array<{ id: string; name: string; reason: string; modifiedTime?: string }>> {
  const discovered = new Map<string, { id: string; name: string; reason: string; modifiedTime?: string }>();

  // 1. Find folders containing index.json or config.json
  const indexParams = new URLSearchParams({
    q: `(name = 'index.json' or name = 'config.json') and trashed = false`,
    fields: 'files(id,name,parents,modifiedTime)',
    pageSize: '25',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const indexRes = await driveFetch(`${DRIVE_API}/files?${indexParams.toString()}`, token);
  const indexData = (await indexRes.json()) as { files?: DriveFileMeta[] };

  const parentIds = new Set<string>();
  for (const f of indexData.files ?? []) {
    for (const pid of f.parents ?? []) {
      parentIds.add(pid);
    }
  }

  for (const pid of parentIds) {
    try {
      const metaRes = await driveFetch(
        `${DRIVE_API}/files/${pid}?fields=id,name,modifiedTime&supportsAllDrives=true`,
        token
      );
      const meta = (await metaRes.json()) as { id: string; name: string; modifiedTime?: string };
      discovered.set(meta.id, {
        id: meta.id,
        name: meta.name,
        reason: 'Contains wedding index / config',
        modifiedTime: meta.modifiedTime,
      });
    } catch {
      // Skip inaccessible parent
    }
  }

  // 2. Also list shared folders or folders matching wedding keywords
  const folderParams = new URLSearchParams({
    q: `mimeType = '${FOLDER_MIME}' and trashed = false and (sharedWithMe = true or name contains 'wedding' or name contains 'Wedding' or name contains 'Haldi' or name contains 'Sangeet')`,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '25',
    orderBy: 'modifiedTime desc',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const folderRes = await driveFetch(`${DRIVE_API}/files?${folderParams.toString()}`, token);
  const folderData = (await folderRes.json()) as { files?: DriveFileMeta[] };

  for (const f of folderData.files ?? []) {
    if (!discovered.has(f.id)) {
      discovered.set(f.id, {
        id: f.id,
        name: f.name,
        reason: 'Shared or matching folder',
        modifiedTime: f.modifiedTime,
      });
    }
  }

  return Array.from(discovered.values());
}

export async function inspectFolder(
  token: string,
  folderId: string
): Promise<DriveFolderInspection> {
  const metaRes = await driveFetch(
    `${DRIVE_API}/files/${folderId}?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`,
    token
  );
  const folderMeta = (await metaRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
    webViewLink?: string;
  };
  if (folderMeta.mimeType !== FOLDER_MIME) {
    throw new Error('That Google Drive link does not point to a folder. Please copy the shared folder link.');
  }

  const children = await listFolderFiles(token, folderId, 400);
  const lowerMap = new Map<string, DriveFileMeta>();
  const reservedNames = new Set(['originals', 'thumbs', 'previews', 'video720']);
  const eventSubfolders: DriveFileMeta[] = [];
  const rootMediaFiles: DriveFileMeta[] = [];

  for (const item of children) {
    const lower = item.name.toLowerCase();
    lowerMap.set(lower, item);
    if (item.mimeType === FOLDER_MIME && !reservedNames.has(lower)) {
      eventSubfolders.push(item);
    } else if (item.mimeType.startsWith('image/') || item.mimeType.startsWith('video/')) {
      rootMediaFiles.push(item);
    }
  }

  const originals = lowerMap.get('originals');
  const thumbs = lowerMap.get('thumbs');
  const previews = lowerMap.get('previews');
  const video720 = lowerMap.get('video720');
  const indexJson = lowerMap.get('index.json');
  const peopleBin = lowerMap.get('people.bin');
  const facesJson = lowerMap.get('faces.json');
  const configJson = lowerMap.get('config.json');

  return {
    folderId: folderMeta.id,
    folderName: folderMeta.name,
    webViewLink: folderMeta.webViewLink,
    hasOriginals: originals?.mimeType === FOLDER_MIME,
    hasThumbs: thumbs?.mimeType === FOLDER_MIME,
    hasPreviews: previews?.mimeType === FOLDER_MIME,
    hasVideo720: video720?.mimeType === FOLDER_MIME,
    hasIndexJson: !!indexJson,
    hasPeopleBin: !!peopleBin,
    hasFacesJson: !!facesJson,
    hasConfigJson: !!configJson,
    indexFileId: indexJson?.id,
    peopleFileId: peopleBin?.id,
    facesFileId: facesJson?.id,
    configFileId: configJson?.id,
    originalsFolderId: originals?.mimeType === FOLDER_MIME ? originals.id : undefined,
    thumbsFolderId: thumbs?.mimeType === FOLDER_MIME ? thumbs.id : undefined,
    previewsFolderId: previews?.mimeType === FOLDER_MIME ? previews.id : undefined,
    video720FolderId: video720?.mimeType === FOLDER_MIME ? video720.id : undefined,
    eventSubfolders,
    rootItemsCount: children.length,
    rootMediaFiles,
    checkedAt: new Date().toISOString(),
  };
}

export async function fetchJsonFile<T>(token: string, fileId: string): Promise<T> {
  const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`, token);
  return (await res.json()) as T;
}

export async function fetchBinaryFile(token: string, fileId: string): Promise<ArrayBuffer> {
  const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`, token);
  return res.arrayBuffer();
}

export async function buildIndexFromDriveFolders(
  token: string,
  inspection: DriveFolderInspection
): Promise<WeddingIndex> {
  const items: MediaItem[] = [];
  const eventsSet = new Set<string>();

  const toMediaItem = (file: DriveFileMeta, eventName: string): MediaItem => {
    const isVideo = file.mimeType.startsWith('video/');
    const durationMs = file.videoMediaMetadata?.durationMillis
      ? Number(file.videoMediaMetadata.durationMillis)
      : undefined;
    return {
      id: file.id,
      name: file.name,
      type: isVideo ? 'video' : 'photo',
      event: eventName,
      driveId: file.id,
      mimeType: file.mimeType,
      width: file.imageMediaMetadata?.width ?? file.videoMediaMetadata?.width,
      height: file.imageMediaMetadata?.height ?? file.videoMediaMetadata?.height,
      sizeBytes: file.size ? Number(file.size) : undefined,
      durationSec: durationMs ? Math.round(durationMs / 1000) : undefined,
      takenAt: file.imageMediaMetadata?.time ?? file.modifiedTime,
      thumbnailLink: file.thumbnailLink,
    };
  };

  // Scan named event subfolders directly in root
  for (const sub of inspection.eventSubfolders) {
    eventsSet.add(sub.name);
    const files = await listFolderFiles(token, sub.id, 300);
    for (const file of files) {
      if (file.mimeType.startsWith('image/') || file.mimeType.startsWith('video/')) {
        items.push(toMediaItem(file, sub.name));
      }
    }
  }

  // Also scan originals/ subfolders if present and no root event folders
  if (inspection.originalsFolderId) {
    const origChildren = await listFolderFiles(token, inspection.originalsFolderId, 300);
    for (const child of origChildren) {
      if (child.mimeType === FOLDER_MIME) {
        eventsSet.add(child.name);
        const files = await listFolderFiles(token, child.id, 300);
        for (const f of files) {
          if (f.mimeType.startsWith('image/') || f.mimeType.startsWith('video/')) {
            items.push(toMediaItem(f, child.name));
          }
        }
      } else if (child.mimeType.startsWith('image/') || child.mimeType.startsWith('video/')) {
        eventsSet.add('Wedding');
        items.push(toMediaItem(child, 'Wedding'));
      }
    }
  }

  // Include root-level media files
  if (inspection.rootMediaFiles.length > 0) {
    eventsSet.add('Wedding');
    for (const file of inspection.rootMediaFiles) {
      items.push(toMediaItem(file, 'Wedding'));
    }
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    title: inspection.folderName,
    events: Array.from(eventsSet),
    people: [],
    items,
    source: 'drive-scan',
  };
}

// LRU in-memory blob URL cache for authenticated Drive media
const blobCache = new Map<string, string>();
const MAX_BLOB_CACHE = 120;
const inflightRequests = new Map<string, Promise<string>>();

export async function fetchAuthenticatedBlobUrl(
  token: string,
  fileId: string
): Promise<string> {
  const existing = blobCache.get(fileId);
  if (existing) {
    // refresh LRU order
    blobCache.delete(fileId);
    blobCache.set(fileId, existing);
    return existing;
  }

  const inflight = inflightRequests.get(fileId);
  if (inflight) return inflight;

  const promise = (async () => {
    const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`, token);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);

    if (blobCache.size >= MAX_BLOB_CACHE) {
      const oldestKey = blobCache.keys().next().value;
      if (oldestKey) {
        const oldestUrl = blobCache.get(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
        blobCache.delete(oldestKey);
      }
    }
    blobCache.set(fileId, url);
    return url;
  })();

  inflightRequests.set(fileId, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(fileId);
  }
}

export async function downloadOriginalFile(
  token: string,
  fileId: string,
  filename: string
): Promise<void> {
  const res = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media&supportsAllDrives=true`, token);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function clearBlobCache(): void {
  for (const url of blobCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobCache.clear();
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
