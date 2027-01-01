import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  ShieldCheck,
  Check,
  AlertCircle,
  Users,
  ScanFace,
  ArrowRight,
  Settings2,
  Search,
} from 'lucide-react';
import type {
  FaceCluster,
  PeopleBinData,
  PersonRecord,
  WeddingConfig,
  WeddingIndex,
} from '../types';
import {
  distanceToConfidence,
  extractSelfieDescriptor,
  loadFaceModels,
  matchSelfieToClusters,
  type ClusterMatchCandidate,
} from '../lib/faceEngine';

export type PeopleViewMode = 'browse' | 'selfie';

interface SelfieViewProps {
  config: WeddingConfig;
  index: WeddingIndex;
  peopleBin: PeopleBinData | null;
  clusters: FaceCluster[];
  selectedPerson: PersonRecord | null;
  isAdmin: boolean;
  mode: PeopleViewMode;
  onModeChange: (mode: PeopleViewMode) => void;
  onSelectCluster: (cluster: FaceCluster) => void;
  onSelectPerson: (person: PersonRecord) => void;
  onBrowseAll: () => void;
  onOpenAdmin: () => void;
}

export const SelfieView: React.FC<SelfieViewProps> = ({
  config,
  index,
  peopleBin,
  clusters,
  selectedPerson,
  isAdmin,
  mode,
  onModeChange,
  onSelectCluster,
  onSelectPerson,
  onBrowseAll,
  onOpenAdmin,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const [consented, setConsented] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [matchingSelfie, setMatchingSelfie] = useState(false);
  const [candidates, setCandidates] = useState<ClusterMatchCandidate[]>([]);
  const [selfieEvaluated, setSelfieEvaluated] = useState(false);

  const [peopleQuery, setPeopleQuery] = useState('');
  const [sortBy, setSortBy] = useState<'count' | 'name'>('count');

  const matchableClusters = clusters.filter((c) => c.centroid.length === 128);
  const hasPublishedPeople =
    clusters.length > 0 || index.people.length > 0 || (peopleBin?.entries.length ?? 0) > 0;
  const canInstantMatch =
    matchableClusters.length > 0 || (peopleBin?.dimension === 128 && peopleBin.entries.length > 0);

  const clearPreview = () => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
    setCameraStarting(false);
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      clearPreview();
    };
  }, []);

  useEffect(() => {
    if (mode !== 'selfie') {
      stopCamera();
    }
  }, [mode]);

  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;

    const markReady = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) setCameraReady(true);
    };

    video.addEventListener('loadedmetadata', markReady);
    video.addEventListener('canplay', markReady);
    video.addEventListener('playing', markReady);
    video.play().then(markReady).catch(() => {
      setCameraError('Live camera preview could not start. Use "Camera" or "Upload" instead.');
    });

    return () => {
      video.removeEventListener('loadedmetadata', markReady);
      video.removeEventListener('canplay', markReady);
      video.removeEventListener('playing', markReady);
    };
  }, [cameraActive]);

  const handleSelfieImage = async (img: HTMLImageElement) => {
    setCameraError(null);
    setCandidates([]);
    setSelfieEvaluated(false);

    if (!canInstantMatch) {
      setCameraError(
        isAdmin
          ? 'Face index is not ready yet. Open Admin to scan all photos once and publish the index to Google Drive.'
          : 'Face matching has not been published for this album yet. You can still browse all wedding photos or ask the host.'
      );
      return;
    }

    setMatchingSelfie(true);
    try {
      await loadFaceModels('fast');
      const { descriptor } = await extractSelfieDescriptor(img);

      if (matchableClusters.length > 0) {
        const found = matchSelfieToClusters(descriptor, matchableClusters, 0.68, 6);
        setCandidates(found);
        setSelfieEvaluated(true);
      } else if (peopleBin && peopleBin.dimension === 128 && peopleBin.entries.length > 0) {
        const matched = peopleBin.entries
          .map((e) => {
            let sum = 0;
            for (let i = 0; i < descriptor.length; i++) {
              const d = descriptor[i] - e.vector[i];
              sum += d * d;
            }
            const dist = Math.sqrt(sum);
            return {
              cluster: {
                id: e.personId,
                name: e.name,
                avatarDataUrl: '',
                centroid: Array.from(e.vector),
                mediaIds: index.items.filter((i) => i.people?.includes(e.personId)).map((i) => i.id),
                faceCount: 1,
                bestScore: 1,
              },
              distance: dist,
              confidence: distanceToConfidence(dist),
            };
          })
          .filter((x) => x.distance <= 0.68)
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 6);
        setCandidates(matched);
        setSelfieEvaluated(true);
      }
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Could not detect a face in that selfie.'
      );
    } finally {
      setMatchingSelfie(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setCandidates([]);
    setSelfieEvaluated(false);
    clearPreview();

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setCameraError('Live camera is unavailable in this view. Use "Camera" or "Upload".');
      return;
    }

    setCameraStarting(true);
    const attempts: MediaStreamConstraints[] = [
      { video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 640 } }, audio: false },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false },
    ];

    let stream: MediaStream | null = null;
    for (const c of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(c);
        break;
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'NotFoundError') {
          setCameraError('Camera access was blocked or not found. Use "Camera" or "Upload" instead.');
          setCameraStarting(false);
          return;
        }
      }
    }

    if (!stream) {
      setCameraStarting(false);
      setCameraError('Could not open the live camera. Try "Camera" or "Upload".');
      return;
    }

    streamRef.current = stream;
    setCameraReady(false);
    setCameraStarting(false);
    setCameraActive(true);
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      setCameraError('Camera is still warming up. Wait a moment and tap Capture again.');
      return;
    }
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.85);
    clearPreview();
    setPreviewUrl(dataUrl);
    stopCamera();

    const img = new Image();
    img.onload = () => void handleSelfieImage(img);
    img.src = dataUrl;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError(null);
    stopCamera();
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      clearPreview();
      setPreviewUrl(url);
      void handleSelfieImage(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setCameraError('Could not read that photo. Please try a JPG or PNG.');
    };
    img.src = url;
    e.target.value = '';
  };

  const filteredClusters = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    const list = clusters.filter((c) => c.name.toLowerCase().includes(q));
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return [...list].sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.bestScore - a.bestScore);
  }, [clusters, peopleQuery, sortBy]);

  const filteredIndexPeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    const list = index.people.filter((p) => p.name.toLowerCase().includes(q));
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return [...list].sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
  }, [index.people, peopleQuery, sortBy]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
        <div className="space-y-1.5">
          <p className="text-xs text-zinc-500 tabular-nums">
            {hasPublishedPeople
              ? `${clusters.length || index.people.length} people mapped · browse faces or match with a selfie`
              : 'Waiting for album host to publish face index'}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-zinc-900">
            Find your photos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Two clear guest options: Browse scanned faces vs Match with Selfie */}
          <div
            role="tablist"
            aria-label="Choose how to find photos"
            className="inline-flex items-center p-1 rounded-full bg-zinc-100 border border-zinc-200/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'browse'}
              onClick={() => onModeChange('browse')}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                mode === 'browse'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Browse by scan</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'selfie'}
              onClick={() => onModeChange('selfie')}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                mode === 'selfie'
                  ? 'bg-rose-900 text-white shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Find by selfie</span>
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Manage scan (Admin)</span>
            </button>
          )}
        </div>
      </section>

      {/* OPTION 1: Browse everyone found in the scan */}
      {mode === 'browse' && (
        <section className="space-y-5">
          {hasPublishedPeople && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={peopleQuery}
                  onChange={(e) => setPeopleQuery(e.target.value)}
                  placeholder="Search name…"
                  aria-label="Search people by name"
                  className="w-full min-h-[42px] pl-10 pr-4 rounded-full border border-zinc-200 bg-white text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center p-1 rounded-full bg-zinc-100">
                  <button
                    type="button"
                    onClick={() => setSortBy('count')}
                    className={`min-h-[32px] px-3 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                      sortBy === 'count' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Most photos
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('name')}
                    className={`min-h-[32px] px-3 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                      sortBy === 'name' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    A–Z
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onModeChange('selfie')}
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full border border-rose-200 bg-rose-50/70 text-xs font-medium text-rose-900 hover:bg-rose-100/70 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Try selfie match instead</span>
                </button>
              </div>
            </div>
          )}

          {clusters.length > 0 ? (
            filteredClusters.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5">
                {filteredClusters.map((cluster) => {
                  const active = selectedPerson?.id === cluster.id;
                  return (
                    <button
                      key={cluster.id}
                      type="button"
                      onClick={() => onSelectCluster(cluster)}
                      className={`group rounded-2xl border bg-white p-2.5 text-left transition-all cursor-pointer ${
                        active
                          ? 'border-rose-900 ring-1 ring-rose-900/20'
                          : 'border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      <div className="aspect-square rounded-xl overflow-hidden bg-zinc-100">
                        {cluster.avatarDataUrl ? (
                          <img
                            src={cluster.avatarDataUrl}
                            alt={cluster.name}
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-400">
                            <Users className="w-7 h-7" />
                          </div>
                        )}
                      </div>
                      <div className="mt-2.5 px-0.5">
                        <p className="text-xs font-semibold text-zinc-900 truncate">
                          {cluster.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                          {cluster.mediaIds.length} photo{cluster.mediaIds.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center space-y-2">
                <p className="text-sm font-medium text-zinc-900">No people match “{peopleQuery}”</p>
                <button
                  type="button"
                  onClick={() => setPeopleQuery('')}
                  className="text-xs font-medium text-rose-900 hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            )
          ) : index.people.length > 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white divide-y divide-zinc-100 max-w-2xl">
              {filteredIndexPeople.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => onSelectPerson(person)}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between text-left hover:bg-zinc-50 cursor-pointer"
                >
                  <span className="text-sm font-medium text-zinc-900">{person.name}</span>
                  <span className="font-mono text-xs text-zinc-500 tabular-nums">
                    {(person.count ?? index.items.filter((i) => i.people?.includes(person.id)).length).toLocaleString()} photos
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center space-y-4">
              <Users className="w-8 h-8 text-zinc-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-zinc-900">
                  Face scan not published yet
                </p>
                <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                  {isAdmin
                    ? 'Open the Admin tab to scan all photos once and upload index.json, faces.json, and people.bin to Google Drive so every guest can browse faces and match with a selfie.'
                    : 'The album host hasn’t published everyone’s scanned faces yet. Meanwhile, feel free to browse all wedding photos and events.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="min-h-[44px] px-6 rounded-full bg-rose-900 text-white text-xs font-medium hover:bg-rose-950 cursor-pointer"
                  >
                    Open Admin to scan &amp; publish
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBrowseAll}
                  className="min-h-[44px] px-5 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                >
                  Browse all photos
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* OPTION 2: Match using a selfie */}
      {mode === 'selfie' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-6 space-y-4">
            {!consented ? (
              <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-rose-900 shrink-0" />
                  <h2 className="font-display text-2xl font-semibold text-zinc-900">
                    Find yourself with a selfie
                  </h2>
                </div>
                <p className="text-sm text-zinc-600 leading-relaxed">{config.consentNote}</p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setConsented(true)}
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-full bg-rose-900 text-white text-sm font-medium hover:bg-rose-950 transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Continue to selfie</span>
                  </button>
                  {hasPublishedPeople && (
                    <button
                      type="button"
                      onClick={() => onModeChange('browse')}
                      className="min-h-[46px] px-5 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                    >
                      Or browse faces
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-200 bg-white overflow-hidden">
                <div className="relative aspect-[4/3] bg-zinc-950 flex items-center justify-center overflow-hidden">
                  {cameraActive ? (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover scale-x-[-1]"
                      />
                      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                        <div className="w-40 h-52 rounded-full border-2 border-white/75 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
                      </div>
                    </>
                  ) : previewUrl ? (
                    <img src={previewUrl} alt="Your selfie" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center px-6 py-8 space-y-2.5 text-zinc-300">
                      <ScanFace className="w-9 h-9 mx-auto text-zinc-400" />
                      <p className="text-sm font-medium text-white">
                        {cameraStarting ? 'Opening camera…' : 'Take or upload a clear selfie'}
                      </p>
                      <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                        Matches privately on your phone in under a second against the album’s scanned faces.
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-4 flex flex-col gap-2">
                  {cameraActive ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCapture}
                        disabled={!cameraReady}
                        className="flex-1 min-h-[46px] rounded-full bg-rose-900 text-white text-sm font-medium hover:bg-rose-950 disabled:opacity-50 cursor-pointer"
                      >
                        {cameraReady ? 'Capture & Match' : 'Warming up…'}
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="min-h-[46px] px-4 rounded-full border border-zinc-300 text-sm text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        disabled={cameraStarting || matchingSelfie || !canInstantMatch}
                        className="min-h-[44px] px-3 rounded-full bg-zinc-900 text-white text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        <span>Live</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => nativeCameraInputRef.current?.click()}
                        disabled={matchingSelfie || !canInstantMatch}
                        className="min-h-[44px] px-3 rounded-full border border-zinc-300 bg-white text-zinc-800 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        <span>Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={matchingSelfie || !canInstantMatch}
                        className="min-h-[44px] px-3 rounded-full border border-zinc-300 bg-white text-zinc-800 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span>Upload</span>
                      </button>
                    </div>
                  )}
                  <input ref={nativeCameraInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={handleFileChange} />
                  <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </div>
              </div>
            )}

            {matchingSelfie && (
              <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 flex items-center gap-2.5 text-xs text-zinc-700">
                <div className="w-4 h-4 rounded-full border-2 border-zinc-200 border-t-rose-900 animate-spin" />
                <span>Matching your face…</span>
              </div>
            )}

            {cameraError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2 text-xs text-rose-900">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{cameraError}</span>
              </div>
            )}
          </section>

          <section className="lg:col-span-6 space-y-4">
            {selfieEvaluated ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-zinc-900">
                    {candidates.length > 0 ? 'Confirm your face' : 'No close match yet'}
                  </h2>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    {candidates.length > 0
                      ? 'Tap your face below to open every photo of you across all events.'
                      : 'Try another selfie in brighter light, or pick your face directly from the scan.'}
                  </p>
                </div>

                {candidates.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {candidates.map((cand, idx) => (
                      <button
                        key={cand.cluster.id}
                        type="button"
                        onClick={() => onSelectCluster(cand.cluster)}
                        className={`group rounded-xl border p-2.5 bg-white text-left transition-all cursor-pointer hover:border-rose-900 ${
                          idx === 0 ? 'border-rose-400 shadow-sm' : 'border-zinc-200'
                        }`}
                      >
                        <div className="aspect-square rounded-lg overflow-hidden bg-zinc-100">
                          {cand.cluster.avatarDataUrl ? (
                            <img
                              src={cand.cluster.avatarDataUrl}
                              alt={cand.cluster.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-zinc-400">
                              <Users className="w-6 h-6" />
                            </div>
                          )}
                        </div>
                        <p className="mt-2 text-xs font-semibold text-zinc-900 truncate">
                          {cand.cluster.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 font-mono tabular-nums">
                          {cand.confidence}% match · {cand.cluster.mediaIds.length} photos
                        </p>
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-900">
                          <span>That’s me</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onModeChange('browse')}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>Browse all scanned faces</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center space-y-3">
                <ScanFace className="w-8 h-8 text-zinc-400 mx-auto" />
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-semibold text-zinc-900">
                    Your best matches appear here
                  </h2>
                  <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                    After you snap or upload a selfie, we’ll show the closest faces from the album so you can confirm yourself with one tap.
                  </p>
                </div>
                {hasPublishedPeople && (
                  <button
                    type="button"
                    onClick={() => onModeChange('browse')}
                    className="inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Or browse all {clusters.length || index.people.length} faces</span>
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
