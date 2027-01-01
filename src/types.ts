export type AppTab = 'my-photos' | 'events' | 'selfie' | 'admin';

export interface WeddingEventConfig {
  id: string;
  name: string;
  subtitle?: string;
  enabled: boolean;
}

export interface ReportContact {
  name: string;
  whatsapp?: string;
  phone?: string;
  email?: string;
}

export interface WeddingConfig {
  version: number;
  title: string;
  subtitle: string;
  activeFolderId: string;
  driveShareUrl?: string;
  admins: string[];
  events: WeddingEventConfig[];
  matchThreshold: number;
  consentNote: string;
  privacyNote: string;
  reportContact: ReportContact;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PersonRecord {
  id: string;
  name: string;
  count?: number;
  coverMediaId?: string;
  sampleDriveId?: string;
}

export interface MediaItem {
  id: string;
  name: string;
  type: 'photo' | 'video';
  event: string;
  driveId: string;
  thumbDriveId?: string;
  previewDriveId?: string;
  video720DriveId?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  durationSec?: number;
  takenAt?: string;
  people?: string[];
  thumbnailLink?: string;
}

export interface WeddingIndex {
  version?: number;
  generatedAt?: string;
  title?: string;
  events: string[];
  people: PersonRecord[];
  items: MediaItem[];
  indexedDriveIds?: string[];
  source: 'index.json' | 'drive-scan';
}

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  parents?: string[];
  imageMediaMetadata?: {
    width?: number;
    height?: number;
    time?: string;
  };
  videoMediaMetadata?: {
    width?: number;
    height?: number;
    durationMillis?: string;
  };
}

export interface DriveFolderInspection {
  folderId: string;
  folderName: string;
  webViewLink?: string;
  hasOriginals: boolean;
  hasThumbs: boolean;
  hasPreviews: boolean;
  hasVideo720: boolean;
  hasIndexJson: boolean;
  hasPeopleBin: boolean;
  hasFacesJson: boolean;
  hasConfigJson: boolean;
  indexFileId?: string;
  peopleFileId?: string;
  facesFileId?: string;
  configFileId?: string;
  originalsFolderId?: string;
  thumbsFolderId?: string;
  previewsFolderId?: string;
  video720FolderId?: string;
  eventSubfolders: DriveFileMeta[];
  rootItemsCount: number;
  rootMediaFiles: DriveFileMeta[];
  checkedAt: string;
}

export interface PeopleBinData {
  format: 'json-header' | 'raw-float32' | 'unknown';
  dimension: number;
  modelName?: string;
  entries: Array<{
    personId: string;
    name: string;
    vector: Float32Array;
  }>;
  byteLength: number;
}

export interface SelfieMatchResult {
  matchedPerson: PersonRecord | null;
  confidence: number | null;
  status: 'matched' | 'below-threshold' | 'model-mismatch' | 'no-index';
  message: string;
  candidates: Array<{
    person: PersonRecord;
    score: number;
  }>;
}

export interface BuildPhaseItem {
  id: string;
  number: string;
  title: string;
  work: string;
  doneWhen: string;
  completed: boolean;
}

export interface DetectedFaceEntry {
  descriptor: number[];
  avatarDataUrl: string;
  score: number;
  mediaId: string;
  driveId: string;
}

export interface FaceCluster {
  id: string;
  name: string;
  avatarDataUrl: string;
  centroid: number[];
  mediaIds: string[];
  faceCount: number;
  bestScore: number;
}

export interface FacesJsonEntry {
  id: string;
  name: string;
  avatarDataUrl: string;
  mediaIds: string[];
  faceCount: number;
  bestScore: number;
}

export interface FacesJsonData {
  version: number;
  generatedAt: string;
  faces: FacesJsonEntry[];
}


