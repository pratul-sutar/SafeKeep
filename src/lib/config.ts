import type { BuildPhaseItem, WeddingConfig } from '../types';

export const BOOTSTRAP_ADMINS = ['pratu16april@gmail.com'];

export const DEFAULT_EVENTS = [
  { id: 'haldi', name: 'Haldi', subtitle: 'Morning ceremony & turmeric blessings', enabled: true },
  { id: 'mehendi', name: 'Mehendi', subtitle: 'Henna artistry & daytime gathering', enabled: true },
  { id: 'sangeet', name: 'Sangeet', subtitle: 'Music, performances & evening celebration', enabled: true },
  { id: 'wedding', name: 'Wedding', subtitle: 'Sacred vows & family portraits', enabled: true },
  { id: 'reception', name: 'Reception', subtitle: 'Dinner toast & closing celebrations', enabled: true },
];

export const DEFAULT_CONFIG: WeddingConfig = {
  version: 1,
  title: 'Our Wedding Album',
  subtitle: 'Family photo & video collection',
  activeFolderId: '',
  driveShareUrl: '',
  admins: [...BOOTSTRAP_ADMINS],
  events: DEFAULT_EVENTS,
  matchThreshold: 0.42,
  consentNote:
    'Your selfie is processed strictly on this device to match your face against the wedding index and is never uploaded or stored anywhere.',
  privacyNote:
    'Google Drive is the only storage for this app. Anyone the shared folder is shared with can view the full wedding collection. Remove someone from Google Drive sharing to revoke access.',
  reportContact: {
    name: 'Album Admin',
    whatsapp: '',
    phone: '',
    email: 'pratu16april@gmail.com',
  },
};

export const INITIAL_BUILD_PHASES: BuildPhaseItem[] = [
  {
    id: 'pilot',
    number: '01',
    title: 'Pilot',
    work: 'Index 500 photos',
    doneWhen: 'Matches are accurate enough on makeup, veils, turbans and group shots',
    completed: false,
  },
  {
    id: 'sign-in',
    number: '02',
    title: 'Sign-in',
    work: 'App reads a shared test folder',
    doneWhen: 'It works on a relative’s Google account',
    completed: false,
  },
  {
    id: 'matching',
    number: '03',
    title: 'Matching',
    work: 'Selfie match on the phone',
    doneWhen: 'Results agree with the laptop indexer',
    completed: false,
  },
  {
    id: 'full-index',
    number: '04',
    title: 'Full index',
    work: 'All 20,000 photos',
    doneWhen: 'No unexplained failed files',
    completed: false,
  },
  {
    id: 'video',
    number: '05',
    title: 'Video',
    work: '720p copies and face sampling',
    doneWhen: 'Videos play smoothly on iOS and Android',
    completed: false,
  },
  {
    id: 'release',
    number: '06',
    title: 'Release',
    work: 'Share invite link & install guide',
    doneWhen: 'Five relatives have tested it on iOS and Android',
    completed: false,
  },
];

export function isAdminEmail(email: string | null | undefined, config?: WeddingConfig | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const list = new Set([
    ...BOOTSTRAP_ADMINS.map((e) => e.trim().toLowerCase()),
    ...(config?.admins ?? []).map((e) => e.trim().toLowerCase()),
  ]);
  return list.has(normalized);
}

export function buildInviteUrl(folderId: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  if (folderId.trim()) {
    url.searchParams.set('folder', folderId.trim());
  }
  return url.toString();
}

export function readFolderParamFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('folder') || params.get('driveFolderId');
    return val ? val.trim() : null;
  } catch {
    return null;
  }
}

export function mergeConfig(remote: Partial<WeddingConfig> | null | undefined, local?: Partial<WeddingConfig> | null): WeddingConfig {
  const adminsSet = new Set<string>([
    ...BOOTSTRAP_ADMINS.map((e) => e.toLowerCase()),
    ...(remote?.admins ?? []).map((e) => e.toLowerCase()),
    ...(local?.admins ?? []).map((e) => e.toLowerCase()),
  ]);

  const events =
    (local?.events && local.events.length > 0 ? local.events : undefined) ??
    (remote?.events && remote.events.length > 0 ? remote.events : undefined) ??
    DEFAULT_EVENTS;

  return {
    ...DEFAULT_CONFIG,
    ...remote,
    ...local,
    admins: Array.from(adminsSet).filter(Boolean),
    events,
    reportContact: {
      ...DEFAULT_CONFIG.reportContact,
      ...(remote?.reportContact ?? {}),
      ...(local?.reportContact ?? {}),
    },
  };
}

export const SAMPLE_INDEX_SCHEMA = `{
  "version": 1,
  "generatedAt": "2027-01-01T12:00:00Z",
  "title": "Wedding Collection",
  "events": ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception"],
  "people": [
    {
      "id": "person_001",
      "name": "Aarav Sharma",
      "coverMediaId": "m_0001"
    }
  ],
  "items": [
    {
      "id": "m_0001",
      "name": "HAL_0042.jpg",
      "type": "photo",
      "event": "Haldi",
      "driveId": "ORIGINAL_DRIVE_FILE_ID",
      "thumbDriveId": "THUMB_DRIVE_FILE_ID",
      "previewDriveId": "PREVIEW_DRIVE_FILE_ID",
      "width": 4000,
      "height": 2667,
      "people": ["person_001"]
    },
    {
      "id": "v_0001",
      "name": "SAN_dance_01.mp4",
      "type": "video",
      "event": "Sangeet",
      "driveId": "ORIGINAL_VIDEO_DRIVE_ID",
      "video720DriveId": "VIDEO_720_DRIVE_ID",
      "thumbDriveId": "THUMB_DRIVE_FILE_ID",
      "durationSec": 94,
      "people": ["person_001"]
    }
  ]
}`;
