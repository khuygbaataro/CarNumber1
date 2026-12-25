'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getUploadSignature,
  uploadCreditFile,
  createCreditApplication,
  type CreditDocumentKind,
  type CreditApplicationPayload,
} from '@/lib/api';
import { t } from '@/lib/labels';

/**
 * The assistant that sits under a car and talks about studying a loan.
 *
 * Everything it says comes from the server. This component types, shows,
 * attaches files and nothing else — no figures are worked out here, and
 * none are shown, because the only person who quotes a buyer a down
 * payment is the economist who rings them.
 */

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatReply {
  reply: string;
  asking: string | null;
  complete: boolean;
  payload?: CreditApplicationPayload | null;
  reference?: string;
}

const DOCS: { kind: CreditDocumentKind; label: string }[] = [
  { kind: 'cib', label: t.credit.chat.docCib },
  { kind: 'score', label: t.credit.chat.docScore },
  { kind: 'statement', label: t.credit.chat.docStatement },
];

const MAX_MB = 15;
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'];

/** A conversation id, not a person id. Dies with the tab. */
function sessionKey(vehicleId: string): string {
  const key = `vc_credit_chat_${vehicleId}`;
  let id = sessionStorage.getItem(key);
  if (!id) {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(key, id);
  }
  return id;
}

export default function CreditChat({
  vehicleId,
  wantsZeroDown = false,
}: {
  vehicleId: string;
  wantsZeroDown?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');
  const [uploaded, setUploaded] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, busy]);

  const send = useCallback(
    async (payload: Record<string, unknown>, echo?: string) => {
      setError('');
      setBusy(true);
      if (echo) setMessages((m) => [...m, { role: 'user', content: echo }]);
      try {
        const res = await fetch('/api/credit/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: sessionKey(vehicleId),
            vehicleId,
            wantsZeroDown,
            ...payload,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.message || t.credit.chat.failed);

        const data = json.data as ChatReply;
        setMessages((m) => [...m, { role: 'assistant', content: data.reply }]);
        setAsking(data.asking);
        if (data.reference) setReference(data.reference);

        // Complete means the office can have it. The submission goes to
        // the same endpoint the written form uses, from the buyer's own
        // browser, so their address is the one that gets rate-limited and
        // the files are confirmed against Cloudinary exactly as before.
        if (data.complete && data.payload && !reference) {
          const result = await createCreditApplication({
            ...data.payload,
            consent: { given: true, text: t.credit.chat.consentText },
            tenureMonths: 0,
          } as CreditApplicationPayload);
          setReference(result.reference);
        }
      } catch (e) {
        setError((e as Error).message || t.credit.chat.failed);
      } finally {
        setBusy(false);
      }
    },
    [vehicleId, wantsZeroDown, reference]
  );

  const start = () => {
    setOpen(true);
    if (started.current) return;
    started.current = true;
    void send({ message: '' });
  };

  const submitDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    void send({ message: text }, text);
  };

  const attach = async (kind: CreditDocumentKind, file: File) => {
    setError('');
    if (!ALLOWED.includes(file.type)) return setError(t.credit.chat.badType);
    if (file.size > MAX_MB * 1024 * 1024) return setError(t.credit.chat.tooBig(MAX_MB));

    setUploading(kind);
    try {
      const sig = await getUploadSignature(kind, file.name);
      await uploadCreditFile(sig, file);
      setUploaded((u) => ({ ...u, [kind]: file.name }));
      await send({
        document: {
          kind,
          publicId: sig.publicId,
          originalName: file.name,
          bytes: file.size,
          format: file.name.split('.').pop() || '',
        },
      });
    } catch (e) {
      setError((e as Error).message || t.credit.chat.failed);
    } finally {
      setUploading(null);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={start} className="btn-outline w-full">
        {t.credit.chat.open}
      </button>
    );
  }

  return (
    <div className="card overflow-hidden p-0">
      <div className="border-b border-line bg-brand-tint px-4 py-3">
        <p className="text-sm font-semibold text-brand-ink">{t.credit.chat.title}</p>
        <p className="mt-0.5 text-xs text-gray-600">{t.credit.chat.subtitle}</p>
      </div>

      <div className="max-h-96 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <p
              className={
                m.role === 'user'
                  ? 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand px-3.5 py-2 text-sm leading-relaxed text-white'
                  : 'max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-gray-100 px-3.5 py-2 text-sm leading-relaxed text-ink'
              }
            >
              {m.content}
            </p>
          </div>
        ))}
        {busy && (
          <p className="text-xs text-gray-400">{t.credit.chat.thinking}</p>
        )}
        <div ref={endRef} />
      </div>

      {asking === 'documents' && !reference && (
        <div className="space-y-2 border-t border-line bg-gray-50 px-4 py-3">
          <p className="text-xs font-medium text-gray-600">{t.credit.chat.attachTitle}</p>
          {DOCS.map((d) => (
            <label
              key={d.kind}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-white px-3 py-2"
            >
              <span className="min-w-0 flex-1 text-sm leading-snug text-ink">{d.label}</span>
              <span className="shrink-0 text-xs font-medium text-brand">
                {uploading === d.kind
                  ? t.credit.chat.uploading
                  : uploaded[d.kind]
                    ? t.credit.chat.attached
                    : t.credit.chat.choose}
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.heic"
                disabled={Boolean(uploading) || busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void attach(d.kind, file);
                }}
              />
            </label>
          ))}
          <p className="text-[11px] leading-snug text-gray-500">{t.credit.chat.privacy}</p>
        </div>
      )}

      {error && (
        <p className="border-t border-line bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>
      )}

      {reference ? (
        <div className="border-t border-line bg-emerald-50 px-4 py-4">
          <p className="text-sm font-semibold text-emerald-900">{t.credit.chat.doneTitle}</p>
          <p className="mt-1 text-sm text-emerald-800">{t.credit.chat.doneBody}</p>
          <p className="mt-2 font-mono text-sm font-semibold text-emerald-900">{reference}</p>
        </div>
      ) : (
        <form onSubmit={submitDraft} className="flex gap-2 border-t border-line px-3 py-3">
          <input
            className="input flex-1"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.credit.chat.placeholder}
            disabled={busy}
            maxLength={1500}
          />
          <button type="submit" className="btn-primary shrink-0" disabled={busy || !draft.trim()}>
            {t.credit.chat.send}
          </button>
        </form>
      )}
    </div>
  );
}
