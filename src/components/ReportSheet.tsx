import React, { useMemo, useState } from 'react';
import { X, MessageCircle, Mail, Smartphone, Copy, Check } from 'lucide-react';
import type { MediaItem, PersonRecord, WeddingConfig } from '../types';

interface ReportSheetProps {
  item: MediaItem;
  matchedPerson: PersonRecord | null;
  config: WeddingConfig;
  reporterEmail: string;
  onClose: () => void;
}

export const ReportSheet: React.FC<ReportSheetProps> = ({
  item,
  matchedPerson,
  config,
  reporterEmail,
  onClose,
}) => {
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  const messageText = useMemo(() => {
    const lines = [
      `Wrong match report — ${config.title}`,
      `File: ${item.name}`,
      `Event: ${item.event}`,
      `Drive ID: ${item.driveId}`,
      matchedPerson ? `Matched as: ${matchedPerson.name} (${matchedPerson.id})` : 'Matched as: General gallery',
      `Reported by: ${reporterEmail}`,
    ];
    if (note.trim()) {
      lines.push(`Note: ${note.trim()}`);
    }
    return lines.join('\n');
  }, [config.title, item, matchedPerson, reporterEmail, note]);

  const encoded = encodeURIComponent(messageText);
  const waDigits = (config.reportContact.whatsapp || config.reportContact.phone || '').replace(/[^\d]/g, '');
  const smsDigits = (config.reportContact.phone || config.reportContact.whatsapp || '').replace(/[^\d+]/g, '');
  const emailTo = config.reportContact.email?.trim() || '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Report wrong match"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl border border-zinc-200 max-h-[90vh] overflow-y-auto">
        <div className="w-10 h-1 bg-zinc-300 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-zinc-900">
              Report wrong match
            </h2>
            <p className="mt-1 text-xs text-zinc-500">
              Sends the photo ID directly to {config.reportContact.name || 'the album admin'} by message.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report sheet"
            className="min-w-[44px] min-h-[44px] -mt-2 -mr-2 rounded-full flex items-center justify-center text-zinc-500 hover:bg-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 rounded-xl bg-zinc-50 border border-zinc-200 p-3.5 text-xs text-zinc-700 space-y-1 font-mono">
          <p className="truncate"><span className="text-zinc-400">File:</span> {item.name}</p>
          <p><span className="text-zinc-400">Event:</span> {item.event}</p>
          <p className="truncate"><span className="text-zinc-400">ID:</span> {item.driveId}</p>
        </div>

        <div className="mt-4">
          <label htmlFor="report-note" className="block text-xs font-semibold text-zinc-700 mb-1.5">
            Optional note
          </label>
          <textarea
            id="report-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. This is my cousin instead of me"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-rose-900/20 focus:border-rose-900"
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5">
          {waDigits && (
            <a
              href={`https://wa.me/${waDigits}?text=${encoded}`}
              target="_blank"
              rel="noreferrer"
              className="min-h-[48px] px-4 rounded-full bg-zinc-900 text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send via WhatsApp</span>
            </a>
          )}

          {smsDigits && (
            <a
              href={`sms:${smsDigits}?body=${encoded}`}
              className="min-h-[48px] px-4 rounded-full border border-zinc-300 bg-white text-zinc-900 text-sm font-medium flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              <span>Send via SMS</span>
            </a>
          )}

          {emailTo && (
            <a
              href={`mailto:${encodeURIComponent(emailTo)}?subject=${encodeURIComponent(`Wrong match: ${item.name}`)}&body=${encoded}`}
              className="min-h-[48px] px-4 rounded-full border border-zinc-300 bg-white text-zinc-900 text-sm font-medium flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>Send via Email</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="min-h-[48px] px-4 rounded-full border border-zinc-300 bg-white text-zinc-800 text-sm font-medium flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Message copied' : 'Copy report message'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
