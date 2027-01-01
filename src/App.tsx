import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  AppTab,
  BuildPhaseItem,
  DriveFolderInspection,
  FaceCluster,
  FacesJsonData,
  MediaItem,
  PeopleBinData,
  PersonRecord,
  WeddingConfig,
  WeddingIndex,
} from './types';
import { initAuth, googleSignIn, logout, clearAccessToken } from './lib/auth';
import {
  buildIndexFromDriveFolders,
  clearBlobCache,
  fetchBinaryFile,
  fetchJsonFile,
  inspectFolder,
} from './lib/drive';
import {
  getAdminConfigOverride,
  getSavedBuildPhases,
  getSavedFolderId,
  getSavedPersonId,
  loadCachedConfig,
  loadCachedFacesJson,
  loadCachedIndex,
  loadCachedPeopleBin,
  loadFaceClusters,
  saveCachedConfig,
  saveCachedFacesJson,
  saveCachedIndex,
  saveCachedPeopleBin,
  saveFaceClusters,
  setAdminConfigOverride,
  setSavedBuildPhases,
  setSavedFolderId,
  setSavedPersonId,
} from './lib/cache';
import {
  DEFAULT_CONFIG,
  INITIAL_BUILD_PHASES,
  isAdminEmail,
  mergeConfig,
  readFolderParamFromUrl,
} from './lib/config';
import { parsePeopleBin } from './lib/faceMatch';
import { buildClustersFromDriveFiles } from './lib/faceEngine';
import { SignInScreen } from './components/SignInScreen';
import { FolderConnectScreen } from './components/FolderConnectScreen';
import { AppShell } from './components/AppShell';
import { MyPhotosView } from './components/MyPhotosView';
import { EventsView } from './components/EventsView';
import { SelfieView, type PeopleViewMode } from './components/SelfieView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { MediaViewer } from './components/MediaViewer';
import { ReportSheet } from './components/ReportSheet';
import { AccountSheet } from './components/AccountSheet';
import { OfflineBanner } from './components/OfflineBanner';

const EMPTY_INDEX: WeddingIndex = {
  events: [],
  people: [],
  items: [],
  source: 'drive-scan',
};

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeFolderId, setActiveFolderId] = useState<string | null>(() => {
    return readFolderParamFromUrl() || getSavedFolderId();
  });
  const [config, setConfig] = useState<WeddingConfig>(DEFAULT_CONFIG);
  const [index, setIndex] = useState<WeddingIndex>(EMPTY_INDEX);
  const [peopleBin, setPeopleBin] = useState<PeopleBinData | null>(null);
  const [inspection, setInspection] = useState<DriveFolderInspection | null>(null);
  const [isLoadingFolder, setIsLoadingFolder] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param === 'events' || param === 'selfie' || param === 'my-photos') return param;
    return 'my-photos';
  });
  const [peopleViewMode, setPeopleViewMode] = useState<PeopleViewMode>(() => {
    const mode = new URLSearchParams(window.location.search).get('mode');
    return mode === 'selfie' ? 'selfie' : 'browse';
  });
  const [selectedEvent, setSelectedEvent] = useState('All');
  const [selectedPerson, setSelectedPerson] = useState<PersonRecord | null>(null);
  const [selfieMatchIds, setSelfieMatchIds] = useState<string[] | null>(null);
  const [faceClusters, setFaceClusters] = useState<FaceCluster[]>([]);
  const [indexedDriveIds, setIndexedDriveIds] = useState<string[]>([]);
  const [viewerState, setViewerState] = useState<{ item: MediaItem; list: MediaItem[] } | null>(null);
  const [reportItem, setReportItem] = useState<MediaItem | null>(null);
  const [showAccount, setShowAccount] = useState(false);
  const [buildPhases, setBuildPhases] = useState<BuildPhaseItem[]>(
    () => getSavedBuildPhases() || INITIAL_BUILD_PHASES
  );

  const userEmail = user?.email ?? '';
  const isAdmin = isAdminEmail(userEmail, config);

  const handleAuthExpired = useCallback((customMessage?: string) => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(
      customMessage || 'Your Google Drive session expired. Please sign in again to continue.'
    );
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const loadFolderData = useCallback(
    async (folderId: string, accessToken: string, forceRefresh = false) => {
      setIsLoadingFolder(true);
      setFolderError(null);
      try {
        // Hydrate cached offline data instantly when available
        let localCachedClusters: FaceCluster[] = [];
        if (!forceRefresh) {
          const [cachedCfg, cachedIdx, cachedBin, cachedFaces, cachedClusters] = await Promise.all([
            loadCachedConfig(folderId),
            loadCachedIndex(folderId),
            loadCachedPeopleBin(folderId),
            loadCachedFacesJson<FacesJsonData>(folderId),
            loadFaceClusters<FaceCluster>(folderId),
          ]);
          if (cachedCfg) {
            setConfig(mergeConfig(cachedCfg.data, getAdminConfigOverride()));
          }
          if (cachedIdx) {
            setIndex(cachedIdx.data);
            setIndexedDriveIds(cachedIdx.data.indexedDriveIds ?? []);
            setLastSyncedAt(cachedIdx.savedAt);
          }
          const parsedCachedBin = cachedBin ? parsePeopleBin(cachedBin.data) : null;
          if (parsedCachedBin) {
            setPeopleBin(parsedCachedBin);
          }
          if (cachedClusters?.data && cachedClusters.data.length > 0) {
            localCachedClusters = cachedClusters.data;
            setFaceClusters(cachedClusters.data);
          } else if (cachedIdx && (cachedFaces?.data || parsedCachedBin)) {
            const hydrated = buildClustersFromDriveFiles(
              cachedIdx.data,
              parsedCachedBin,
              cachedFaces?.data ?? null
            );
            if (hydrated.length > 0) {
              setFaceClusters(hydrated);
            }
          }
        }

        // Live inspection against Google Drive API
        const info = await inspectFolder(accessToken, folderId);
        setInspection(info);

        // Load config.json from Drive if present (single source of truth for all devices)
        let remoteConfig: Partial<WeddingConfig> | null = null;
        if (info.hasConfigJson && info.configFileId) {
          try {
            remoteConfig = await fetchJsonFile<Partial<WeddingConfig>>(accessToken, info.configFileId);
          } catch {
            // Ignore malformed config.json
          }
        }
        const mergedCfg = mergeConfig(
          { ...(remoteConfig ?? {}), activeFolderId: folderId },
          getAdminConfigOverride()
        );
        if (!remoteConfig?.title && info.folderName) {
          mergedCfg.title = getAdminConfigOverride()?.title || info.folderName;
        }
        setConfig(mergedCfg);
        await saveCachedConfig(folderId, mergedCfg);

        // Load index.json from Drive or fall back to direct event subfolder scan
        let loadedIndex: WeddingIndex;
        if (info.hasIndexJson && info.indexFileId) {
          const rawIndex = await fetchJsonFile<Partial<WeddingIndex>>(accessToken, info.indexFileId);
          loadedIndex = {
            version: rawIndex.version ?? 1,
            generatedAt: rawIndex.generatedAt,
            title: rawIndex.title ?? info.folderName,
            events: Array.isArray(rawIndex.events) ? rawIndex.events : [],
            people: Array.isArray(rawIndex.people) ? rawIndex.people : [],
            items: Array.isArray(rawIndex.items) ? rawIndex.items : [],
            indexedDriveIds: Array.isArray(rawIndex.indexedDriveIds) ? rawIndex.indexedDriveIds : [],
            source: 'index.json',
          };
        } else {
          loadedIndex = await buildIndexFromDriveFolders(accessToken, info);
        }

        setIndex(loadedIndex);
        setIndexedDriveIds(loadedIndex.indexedDriveIds ?? []);
        await saveCachedIndex(folderId, loadedIndex);

        const savedPersonId = getSavedPersonId();
        if (savedPersonId) {
          const found = loadedIndex.people.find((p) => p.id === savedPersonId) ?? null;
          setSelectedPerson(found);
        }

        // Load people.bin for instant on-device selfie matching
        let parsedPeopleBin: PeopleBinData | null = null;
        if (info.hasPeopleBin && info.peopleFileId) {
          try {
            const buf = await fetchBinaryFile(accessToken, info.peopleFileId);
            parsedPeopleBin = parsePeopleBin(buf);
            setPeopleBin(parsedPeopleBin);
            await saveCachedPeopleBin(folderId, buf);
          } catch {
            setPeopleBin(null);
          }
        } else {
          setPeopleBin(null);
        }

        // Load faces.json (published face avatars + cluster metadata from Drive)
        let remoteFacesJson: FacesJsonData | null = null;
        if (info.hasFacesJson && info.facesFileId) {
          try {
            remoteFacesJson = await fetchJsonFile<FacesJsonData>(accessToken, info.facesFileId);
            await saveCachedFacesJson(folderId, remoteFacesJson);
          } catch {
            remoteFacesJson = null;
          }
        }

        // Prefer Drive-published clusters so guests immediately see everyone with zero scan;
        // if not published yet, keep any local Admin draft clusters in IndexedDB.
        const remoteClusters = buildClustersFromDriveFiles(
          loadedIndex,
          parsedPeopleBin,
          remoteFacesJson
        );
        if (remoteClusters.length > 0 && (remoteFacesJson || localCachedClusters.length === 0)) {
          setFaceClusters(remoteClusters);
          await saveFaceClusters(folderId, remoteClusters);
        } else if (forceRefresh) {
          const existingLocal = await loadFaceClusters<FaceCluster>(folderId);
          if (existingLocal?.data) {
            setFaceClusters(existingLocal.data);
          }
        }

        setSavedFolderId(folderId);
        setActiveFolderId(folderId);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (err instanceof Error && err.name === 'DriveAuthError') {
          handleAuthExpired(err.message);
          return;
        }
        setFolderError(err instanceof Error ? err.message : 'Unable to read that Google Drive folder.');
        throw err;
      } finally {
        setIsLoadingFolder(false);
      }
    },
    [handleAuthExpired]
  );

  // Auto-load saved / invited folder once signed in
  useEffect(() => {
    if (!needsAuth && token && activeFolderId && !inspection && !isLoadingFolder && !folderError) {
      void loadFolderData(activeFolderId, token).catch(() => {
        // Error surfaced in FolderConnectScreen
      });
    }
  }, [needsAuth, token, activeFolderId, inspection, isLoadingFolder, folderError, loadFolderData]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      setFolderError(null);
    } catch (err) {
      setAuthNotice(
        err instanceof Error && err.message.includes('Google Drive')
          ? err.message
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    clearBlobCache();
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setInspection(null);
    setShowAccount(false);
    setActiveTab('my-photos');
  };

  const handleSwitchFolder = async (folderId: string) => {
    if (!token) return;
    clearBlobCache();
    setSelectedPerson(null);
    setSelfieMatchIds(null);
    setFaceClusters([]);
    setIndexedDriveIds([]);
    setSavedPersonId(null);
    setSelectedEvent('All');
    await loadFolderData(folderId, token, true);
  };

  const handleSaveLocalConfig = (next: WeddingConfig) => {
    setAdminConfigOverride(next);
    setConfig(next);
  };

  const handleResetLocalOverride = () => {
    setAdminConfigOverride(null);
    if (token && activeFolderId) {
      void loadFolderData(activeFolderId, token, true);
    }
  };

  const handleTogglePhase = (phaseId: string) => {
    const next = buildPhases.map((p) =>
      p.id === phaseId ? { ...p, completed: !p.completed } : p
    );
    setBuildPhases(next);
    setSavedBuildPhases(next);
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#FCFCFC] flex items-center justify-center">
        <div className="w-7 h-7 rounded-full border-2 border-zinc-200 border-t-rose-900 animate-spin" />
      </div>
    );
  }

  if (needsAuth || !token) {
    return (
      <>
        <SignInScreen
          onSignIn={() => void handleLogin()}
          isSigningIn={isLoggingIn}
          notice={authNotice}
          hasInviteFolder={!!readFolderParamFromUrl()}
        />
        <OfflineBanner />
      </>
    );
  }

  if (!activeFolderId || (!inspection && !isLoadingFolder && folderError)) {
    return (
      <>
        <FolderConnectScreen
          token={token}
          userEmail={userEmail}
          isAdmin={isAdmin}
          onSelectFolder={async (folderId) => {
            await handleSwitchFolder(folderId);
          }}
          onSignOut={() => void handleSignOut()}
          onAuthError={handleAuthExpired}
          initialError={folderError}
        />
        <OfflineBanner />
      </>
    );
  }

  if (isLoadingFolder && index.items.length === 0 && !inspection) {
    return (
      <div className="min-h-screen bg-[#FCFCFC] flex flex-col items-center justify-center px-6 text-center space-y-4">
        <div className="w-8 h-8 rounded-full border-2 border-zinc-200 border-t-rose-900 animate-spin" />
        <p className="font-display text-2xl font-semibold text-zinc-900">
          Opening wedding folder…
        </p>
        <p className="text-xs text-zinc-500 max-w-sm">
          Reading index.json and shared event albums straight from Google Drive.
        </p>
      </div>
    );
  }

  return (
    <>
      <AppShell
        title={config.title || 'Keepsake'}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        isAdmin={isAdmin}
        userPhotoUrl={user?.photoURL}
        userName={user?.displayName}
        onOpenAccount={() => setShowAccount(true)}
      >
        {activeTab === 'my-photos' && (
          <MyPhotosView
            token={token}
            config={config}
            index={index}
            selectedPerson={selectedPerson}
            selfieMatchIds={selfieMatchIds}
            selectedEvent={selectedEvent}
            onEventChange={setSelectedEvent}
            onClearPerson={() => {
              setSelectedPerson(null);
              setSelfieMatchIds(null);
              setSavedPersonId(null);
            }}
            onOpenSelfie={() => {
              setPeopleViewMode('selfie');
              setActiveTab('selfie');
            }}
            onOpenPeople={() => {
              setPeopleViewMode('browse');
              setActiveTab('selfie');
            }}
            onOpenMedia={(item, list) => setViewerState({ item, list })}
            onRefresh={() => {
              if (activeFolderId) void loadFolderData(activeFolderId, token, true);
            }}
            isRefreshing={isLoadingFolder}
            onAuthError={handleAuthExpired}
          />
        )}

        {activeTab === 'events' && (
          <EventsView
            config={config}
            index={index}
            onSelectEvent={(eventName) => {
              setSelectedEvent(eventName);
              setActiveTab('my-photos');
            }}
          />
        )}

        {activeTab === 'selfie' && (
          <SelfieView
            config={config}
            index={index}
            peopleBin={peopleBin}
            clusters={faceClusters}
            selectedPerson={selectedPerson}
            isAdmin={isAdmin}
            mode={peopleViewMode}
            onModeChange={setPeopleViewMode}
            onSelectCluster={(cluster) => {
              setSelectedPerson({
                id: cluster.id,
                name: cluster.name,
                count: cluster.mediaIds.length,
              });
              setSelfieMatchIds(cluster.mediaIds);
              setSelectedEvent('All');
              setActiveTab('my-photos');
            }}
            onSelectPerson={(person) => {
              setSelectedPerson(person);
              setSelfieMatchIds(null);
              setSavedPersonId(person.id);
              setActiveTab('my-photos');
            }}
            onBrowseAll={() => {
              setSelectedPerson(null);
              setSelfieMatchIds(null);
              setSavedPersonId(null);
              setSelectedEvent('All');
              setActiveTab('my-photos');
            }}
            onOpenAdmin={() => setActiveTab('admin')}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminConsoleView
            token={token}
            folderId={activeFolderId}
            userEmail={userEmail}
            config={config}
            inspection={inspection}
            index={index}
            clusters={faceClusters}
            indexedDriveIds={indexedDriveIds}
            buildPhases={buildPhases}
            onSwitchFolder={handleSwitchFolder}
            onSaveLocalConfig={handleSaveLocalConfig}
            onResetLocalOverride={handleResetLocalOverride}
            onTogglePhase={handleTogglePhase}
            onRefreshFolder={async () => {
              if (activeFolderId) await loadFolderData(activeFolderId, token, true);
            }}
            onClustersUpdated={(nextClusters, nextIndexedDriveIds) => {
              setFaceClusters(nextClusters);
              setIndexedDriveIds(nextIndexedDriveIds);
              void saveFaceClusters(activeFolderId, nextClusters);
            }}
            onRenameCluster={(clusterId, newName) => {
              setFaceClusters((prev) => {
                const updated = prev.map((c) =>
                  c.id === clusterId ? { ...c, name: newName } : c
                );
                void saveFaceClusters(activeFolderId, updated);
                return updated;
              });
              if (selectedPerson?.id === clusterId) {
                setSelectedPerson({ ...selectedPerson, name: newName });
              }
            }}
            onHideCluster={(clusterId) => {
              setFaceClusters((prev) => {
                const updated = prev.filter((c) => c.id !== clusterId);
                void saveFaceClusters(activeFolderId, updated);
                return updated;
              });
              if (selectedPerson?.id === clusterId) {
                setSelectedPerson(null);
                setSelfieMatchIds(null);
                setSavedPersonId(null);
              }
            }}
            onAuthError={handleAuthExpired}
            isRefreshing={isLoadingFolder}
          />
        )}
      </AppShell>

      {viewerState && (
        <MediaViewer
          token={token}
          item={viewerState.item}
          list={viewerState.list}
          onClose={() => setViewerState(null)}
          onNavigate={(nextItem) => setViewerState({ item: nextItem, list: viewerState.list })}
          onReport={(item) => setReportItem(item)}
          onAuthError={handleAuthExpired}
        />
      )}

      {reportItem && (
        <ReportSheet
          item={reportItem}
          matchedPerson={selectedPerson}
          config={config}
          reporterEmail={userEmail}
          onClose={() => setReportItem(null)}
        />
      )}

      {showAccount && (
        <AccountSheet
          userName={user?.displayName}
          userEmail={userEmail}
          isAdmin={isAdmin}
          folderName={inspection?.folderName || config.title}
          lastSyncedAt={lastSyncedAt}
          onSyncNow={() => {
            if (activeFolderId) void loadFolderData(activeFolderId, token, true);
          }}
          onChangeFolder={() => {
            setInspection(null);
            setFolderError(null);
            setActiveFolderId(null);
            setSavedFolderId('');
          }}
          onSignOut={() => void handleSignOut()}
          onClose={() => setShowAccount(false)}
        />
      )}

      <OfflineBanner />
    </>
  );
}
