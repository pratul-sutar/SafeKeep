import React, { useState } from 'react';
import {
  Link2,
  Copy,
  Check,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  ExternalLink,
  Share2,
} from 'lucide-react';
import type {
  BuildPhaseItem,
  DriveFolderInspection,
  FaceCluster,
  WeddingConfig,
  WeddingEventConfig,
  WeddingIndex,
} from '../types';
import { extractFolderId } from '../lib/drive';
import {
  BOOTSTRAP_ADMINS,
  buildInviteUrl,
  SAMPLE_INDEX_SCHEMA,
} from '../lib/config';
import { downloadIndexerScript } from '../lib/indexerScript';
import { AdminFaceIndexerCard } from './AdminFaceIndexerCard';

interface AdminConsoleViewProps {
  token: string;
  folderId: string;
  userEmail: string;
  config: WeddingConfig;
  inspection: DriveFolderInspection | null;
  index: WeddingIndex;
  clusters: FaceCluster[];
  indexedDriveIds: string[];
  buildPhases: BuildPhaseItem[];
  onSwitchFolder: (folderId: string) => Promise<void>;
  onSaveLocalConfig: (next: WeddingConfig) => void;
  onResetLocalOverride: () => void;
  onTogglePhase: (phaseId: string) => void;
  onRefreshFolder: () => Promise<void>;
  onClustersUpdated: (clusters: FaceCluster[], indexedDriveIds: string[]) => void;
  onRenameCluster: (clusterId: string, newName: string) => void;
  onHideCluster: (clusterId: string) => void;
  onAuthError: (message?: string) => void;
  isRefreshing: boolean;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  token,
  folderId,
  userEmail,
  config,
  inspection,
  index,
  clusters,
  indexedDriveIds,
  buildPhases,
  onSwitchFolder,
  onSaveLocalConfig,
  onResetLocalOverride,
  onTogglePhase,
  onRefreshFolder,
  onClustersUpdated,
  onRenameCluster,
  onHideCluster,
  onAuthError,
  isRefreshing,
}) => {
  const [driveInput, setDriveInput] = useState(
    config.driveShareUrl || (config.activeFolderId ? `https://drive.google.com/drive/folders/${config.activeFolderId}` : '')
  );
  const [draft, setDraft] = useState<WeddingConfig>(config);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newEventName, setNewEventName] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const inviteUrl = buildInviteUrl(config.activeFolderId);

  const flashCopied = (key: string) => {
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleApplyDriveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    const id = extractFolderId(driveInput);
    if (!id) {
      setErrorMessage('Enter a valid Google Drive shared folder URL or folder ID.');
      return;
    }
    setSwitching(true);
    try {
      await onSwitchFolder(id);
      const updated: WeddingConfig = {
        ...draft,
        activeFolderId: id,
        driveShareUrl: driveInput.trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: userEmail,
      };
      setDraft(updated);
      onSaveLocalConfig(updated);
      setStatusMessage('Connected and switched to the new Google Drive folder.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to open that Drive folder.');
    } finally {
      setSwitching(false);
    }
  };

  const handleSaveSettings = () => {
    const updated: WeddingConfig = {
      ...draft,
      updatedAt: new Date().toISOString(),
      updatedBy: userEmail,
    };
    onSaveLocalConfig(updated);
    setStatusMessage('Settings saved locally for preview. Download config.json below and place it in your Google Drive folder so every relative sees these changes.');
    setErrorMessage(null);
  };

  const handleDownloadConfigJson = () => {
    const exportPayload: WeddingConfig = {
      ...draft,
      activeFolderId: config.activeFolderId,
      updatedAt: new Date().toISOString(),
      updatedBy: userEmail,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    setStatusMessage('Downloaded config.json. Upload it to the root of your shared Google Drive folder to publish to all relatives.');
  };

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    flashCopied('invite');
  };

  const handleShareInvite = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: draft.title,
          text: `Open ${draft.title} on iPhone or Android:`,
          url: inviteUrl,
        });
      } else {
        await handleCopyInvite();
      }
    } catch {
      // cancelled
    }
  };

  const handleAddEvent = () => {
    const name = newEventName.trim();
    if (!name) return;
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    if (draft.events.some((ev) => ev.name.toLowerCase() === name.toLowerCase())) return;
    const nextEvent: WeddingEventConfig = { id, name, subtitle: 'Wedding ceremony & portraits', enabled: true };
    setDraft({ ...draft, events: [...draft.events, nextEvent] });
    setNewEventName('');
  };

  const handleAddAdmin = () => {
    const email = newAdminEmail.trim().toLowerCase();
    if (!email || !email.includes('@')) return;
    if (draft.admins.includes(email)) return;
    setDraft({ ...draft, admins: [...draft.admins, email] });
    setNewAdminEmail('');
  };

  const folderChecks = [
    { label: 'originals/', ok: inspection?.hasOriginals ?? false, detail: 'Full-size photos & videos' },
    { label: 'thumbs/', ok: inspection?.hasThumbs ?? false, detail: 'Small fast-scrolling copies' },
    { label: 'previews/', ok: inspection?.hasPreviews ?? false, detail: 'Screen-sized viewer copies' },
    { label: 'video720/', ok: inspection?.hasVideo720 ?? false, detail: 'Phone-friendly 720p videos' },
    { label: 'index.json', ok: inspection?.hasIndexJson ?? false, detail: 'Files, events, Drive IDs & people' },
    { label: 'faces.json', ok: inspection?.hasFacesJson ?? false, detail: 'Cropped face avatars for instant guest browsing' },
    { label: 'people.bin', ok: inspection?.hasPeopleBin ?? false, detail: 'Face signatures for instant selfie match' },
    { label: 'config.json', ok: inspection?.hasConfigJson ?? false, detail: 'Shared admin settings for all devices' },
  ];

  const completedPhases = buildPhases.filter((p) => p.completed).length;

  return (
    <div className="max-w-5xl mx-auto space-y-10">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-zinc-200">
        <div className="space-y-1.5">
          <p className="text-xs text-zinc-500">
            Admin Console · {userEmail} · Google Drive DB
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight text-zinc-900">
            Admin &amp; Drive settings
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void onRefreshFolder()}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Re-scan Drive folder</span>
        </button>
      </section>

      {statusMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {errorMessage}
        </div>
      )}

      {/* 1. Google Drive Folder Link & Family Invite */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-zinc-900">
            01. Google Drive folder link
          </h2>
          <p className="text-sm text-zinc-600">
            Change the active wedding folder here. Share the generated invite link so relatives on iOS and Android open this exact folder automatically.
          </p>
        </div>

        <form onSubmit={handleApplyDriveLink} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Link2 className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={driveInput}
              onChange={(e) => setDriveInput(e.target.value)}
              placeholder="https://drive.google.com/drive/folders/..."
              className="w-full min-h-[48px] pl-10 pr-4 rounded-xl border border-zinc-300 bg-[#FCFCFC] text-sm font-mono text-zinc-900 focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
          <button
            type="submit"
            disabled={switching}
            className="min-h-[48px] px-6 rounded-xl bg-rose-900 text-white text-sm font-medium hover:bg-rose-950 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {switching ? 'Switching…' : 'Update Drive Link'}
          </button>
        </form>

        <div className="pt-5 border-t border-zinc-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-700">Shareable family invite link</span>
            {inspection?.webViewLink && (
              <a
                href={inspection.webViewLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-rose-900 hover:underline"
              >
                <span>Open in Drive</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-zinc-200 bg-zinc-50 text-xs font-mono text-zinc-700"
            />
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-zinc-300 bg-white text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'invite' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'invite' ? 'Copied' : 'Copy link'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShareInvite()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Admin-only Face Indexing & Publishing */}
      <AdminFaceIndexerCard
        token={token}
        folderId={folderId}
        driveFolderUrl={inspection?.webViewLink}
        index={index}
        clusters={clusters}
        indexedDriveIds={indexedDriveIds}
        onClustersUpdated={onClustersUpdated}
        onRenameCluster={onRenameCluster}
        onHideCluster={onHideCluster}
        onAuthError={onAuthError}
      />

      {/* 3. Drive Folder Structure Check */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-zinc-900">
            03. Drive folder structure check
          </h2>
          <span className="text-xs text-zinc-500 font-mono tabular-nums">
            {index.items.length.toLocaleString()} items loaded ({index.source})
          </span>
        </div>

        <div className="divide-y divide-zinc-100 border-t border-b border-zinc-100">
          {folderChecks.map((check) => (
            <div key={check.label} className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium text-zinc-900">{check.label}</p>
                <p className="text-xs text-zinc-500">{check.detail}</p>
              </div>
              <span
                className={`text-xs font-medium whitespace-nowrap ${
                  check.ok ? 'text-emerald-700' : 'text-zinc-400'
                }`}
              >
                {check.ok ? 'Found' : 'Not yet'}
              </span>
            </div>
          ))}
        </div>

        <p className="text-xs text-zinc-500 leading-relaxed">
          Why Google Drive instead of Google Photos? Google permanently removed full-library and shared-album read APIs from Google Photos in March 2025. Keeping everything inside Google Drive lets relatives automatically browse all 20,000+ photos, 720p videos, <span className="font-mono text-zinc-700">index.json</span>, and <span className="font-mono text-zinc-700">config.json</span> with no external database.
        </p>
      </section>

      {/* 3. Album Settings, Events, Report Contact & Admins */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-zinc-900">
            04. Album, events &amp; contact settings
          </h2>
          <p className="text-sm text-zinc-600">
            Edit details below, save locally to preview, then download <span className="font-mono text-xs text-zinc-800">config.json</span> and place it in your shared Google Drive folder so every relative picks up the updates automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Album title</label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Subtitle</label>
            <input
              type="text"
              value={draft.subtitle}
              onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Report contact name</label>
            <input
              type="text"
              value={draft.reportContact.name}
              onChange={(e) =>
                setDraft({ ...draft, reportContact: { ...draft.reportContact, name: e.target.value } })
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">WhatsApp / Phone number</label>
            <input
              type="tel"
              value={draft.reportContact.whatsapp || ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  reportContact: { ...draft.reportContact, whatsapp: e.target.value, phone: e.target.value },
                })
              }
              placeholder="+91 98765 43210"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Report email</label>
            <input
              type="email"
              value={draft.reportContact.email || ''}
              onChange={(e) =>
                setDraft({ ...draft, reportContact: { ...draft.reportContact, email: e.target.value } })
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
              Selfie match threshold ({Math.round(draft.matchThreshold * 100)}%)
            </label>
            <input
              type="range"
              min="0.2"
              max="0.9"
              step="0.02"
              value={draft.matchThreshold}
              onChange={(e) => setDraft({ ...draft, matchThreshold: Number(e.target.value) })}
              className="w-full accent-rose-900 mt-3 cursor-pointer"
            />
          </div>
        </div>

        {/* Events Manager */}
        <div className="pt-4 border-t border-zinc-100 space-y-3">
          <p className="text-xs font-semibold text-zinc-700">Events</p>
          <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl overflow-hidden">
            {draft.events.map((ev, idx) => (
              <div key={ev.id} className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white">
                <label className="flex items-center gap-3 cursor-pointer min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={ev.enabled}
                    onChange={(e) => {
                      const next = [...draft.events];
                      next[idx] = { ...ev, enabled: e.target.checked };
                      setDraft({ ...draft, events: next });
                    }}
                    className="w-4 h-4 accent-rose-900"
                  />
                  <span className="text-sm text-zinc-900 truncate">{ev.name}</span>
                </label>
                <button
                  type="button"
                  aria-label={`Remove ${ev.name}`}
                  onClick={() =>
                    setDraft({ ...draft, events: draft.events.filter((item) => item.id !== ev.id) })
                  }
                  className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-zinc-400 hover:text-rose-900 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newEventName}
              onChange={(e) => setNewEventName(e.target.value)}
              placeholder="Add event (e.g. Engagement)"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
            <button
              type="button"
              onClick={handleAddEvent}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Admin Email Allowlist */}
        <div className="pt-4 border-t border-zinc-100 space-y-3">
          <p className="text-xs font-semibold text-zinc-700">Admin accounts</p>
          <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl overflow-hidden">
            {draft.admins.map((email) => {
              const locked = BOOTSTRAP_ADMINS.includes(email.toLowerCase());
              return (
                <div key={email} className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white">
                  <span className="font-mono text-xs text-zinc-800 truncate">{email}</span>
                  {locked ? (
                    <span className="text-xs text-zinc-400">Primary</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, admins: draft.admins.filter((a) => a !== email) })}
                      className="text-xs text-rose-900 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              type="email"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="Add co-admin Gmail address"
              className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-zinc-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
            />
            <button
              type="button"
              onClick={handleAddAdmin}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-zinc-300 bg-white text-xs font-medium text-zinc-900 hover:bg-zinc-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-zinc-100 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleSaveSettings}
            className="min-h-[46px] px-6 rounded-full bg-zinc-900 text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer"
          >
            Save preview locally
          </button>
          <button
            type="button"
            onClick={handleDownloadConfigJson}
            className="inline-flex items-center gap-2 min-h-[46px] px-6 rounded-full bg-rose-900 text-white text-sm font-medium hover:bg-rose-950 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download config.json for Drive</span>
          </button>
          <button
            type="button"
            onClick={onResetLocalOverride}
            className="min-h-[46px] px-5 rounded-full border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            Reset to Drive config.json
          </button>
        </div>
      </section>

      {/* 4. Build Phases Checklist & Sample Schema */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-2xl font-semibold text-zinc-900">
              05. Launch checklist
            </h2>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">
              {completedPhases} / {buildPhases.length}
            </span>
          </div>
          <div className="divide-y divide-zinc-100">
            {buildPhases.map((phase) => (
              <button
                key={phase.id}
                type="button"
                onClick={() => onTogglePhase(phase.id)}
                className="w-full py-3.5 flex items-start gap-3 text-left hover:bg-zinc-50/70 transition-colors cursor-pointer"
              >
                {phase.completed ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-5 h-5 text-zinc-300 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${phase.completed ? 'line-through text-zinc-400' : 'text-zinc-900'}`}>
                    {phase.number}. {phase.title} — {phase.work}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">{phase.doneWhen}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-semibold text-zinc-900">
              index.json format
            </h2>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(SAMPLE_INDEX_SCHEMA);
                flashCopied('schema');
              }}
              className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full border border-zinc-300 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              {copiedKey === 'schema' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'schema' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-3.5 rounded-xl bg-zinc-950 text-zinc-100 text-[11px] font-mono overflow-x-auto leading-relaxed max-h-[260px]">
            {SAMPLE_INDEX_SCHEMA}
          </pre>
          <button
            type="button"
            onClick={downloadIndexerScript}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download index_wedding.py</span>
          </button>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Run once on your laptop with Python + InsightFace to build <span className="font-mono text-zinc-700">index.json</span> and <span className="font-mono text-zinc-700">people.bin</span>, then upload both to the root of your Google Drive folder.
          </p>
        </section>
      </div>
    </div>
  );
};
