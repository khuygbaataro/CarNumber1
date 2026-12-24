'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/lib/adminApi';
import { CreditApplication, CreditPreview, CreditStatus } from '@/types';
import {
  CREDIT_STATUSES,
  analysisLabel,
  creditStatusClass,
  creditStatusLabel,
  employmentLabel,
  fileSize,
  money,
  shortDate,
} from '@/lib/credit';
import { t } from '@/lib/labels';

/**
 * One application on one page, which is what the spec asks for: car,
 * income, debt, ratios, score, the down payment that came out, the
 * warnings, and the original files.
 *
 * The figures and the decision are kept visibly apart. Everything above the
 * status control is what was submitted or computed; the status control and
 * the note are the only things a person changes, and the line under them
 * says so. Nothing on this page sends anything to the customer — the
 * economist rings them.
 */
export default function AdminCreditDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [app, setApp] = useState<CreditApplication | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<CreditStatus>('new');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    adminApi
      .getCreditApplication(id)
      .then((data) => {
        if (!live) return;
        setApp(data);
        setStatus(data.status);
        setNote(data.internalNote || '');
      })
      .catch(() => live && setError(t.admin.credit.notFound))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [id]);

  const save = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const updated = await adminApi.updateCreditApplication(id, {
        status,
        internalNote: note,
      });
      setApp(updated);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.admin.credit.loadError);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(t.admin.credit.confirmDelete)) return;
    try {
      await adminApi.deleteCreditApplication(id);
      router.replace('/admin/credit');
    } catch {
      setError(t.admin.credit.loadError);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <span className="h-7 w-7 animate-spin rounded-full border-2 border-gray-300 border-t-brand" />
      </div>
    );
  }
  if (!app) {
    return (
      <div className="py-16 text-center">
        <p className="text-gray-500">{error || t.admin.credit.notFound}</p>
        <Link href="/admin/credit" className="btn-outline mt-4">
          {t.admin.credit.backToList}
        </Link>
      </div>
    );
  }

  const d = app.declared;
  // Shown, not acted on. The ratio is the first thing an economist works
  // out by hand, so putting it on screen saves a step — but nothing in the
  // code reads it, and no threshold is applied to it here.
  const ratio = d.monthlyIncome > 0 ? (d.monthlyDebt / d.monthlyIncome) * 100 : 0;

  return (
    <div>
      <Link
        href="/admin/credit"
        className="text-sm font-medium text-gray-500 transition hover:text-ink"
      >
        {t.admin.credit.backToList}
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            {app.applicant.name}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            <a href={`tel:${app.applicant.phone}`} className="font-medium text-brand-text">
              {app.applicant.phone}
            </a>
            {' · '}
            {shortDate(app.createdAt)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className={`badge ${creditStatusClass(app.status)}`}>
            {creditStatusLabel(app.status)}
          </span>
          <span className="text-xs text-gray-400">{analysisLabel(app.analysisState)}</span>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* --- the car --- */}
          <Panel title={t.admin.credit.vehicle}>
            <Link
              href={`/vehicles/${app.vehicle.id}`}
              target="_blank"
              className="font-semibold text-brand-text hover:underline"
            >
              {app.vehicle.name}
            </Link>
            <p className="mt-1 text-lg font-bold text-ink">{money(app.vehicle.price)}</p>
            {app.wantsZeroDown && (
              <p className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                {t.admin.credit.wantsZeroDown}
              </p>
            )}
          </Panel>

          {/* --- what they told us --- */}
          <Panel title={t.admin.credit.declaredTitle}>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <Field label={t.admin.credit.employment} value={employmentLabel(d.employment)} />
              <Field
                label={t.admin.credit.tenure}
                value={`${d.tenureMonths} ${t.credit.monthsSuffix}`}
              />
              <Field label={t.admin.credit.income} value={money(d.monthlyIncome)} />
              <Field
                label={t.admin.credit.debt}
                value={`${money(d.monthlyDebt)}${
                  ratio > 0 ? ` (${ratio.toFixed(0)}%)` : ''
                }`}
              />
              <Field
                label={t.admin.credit.term}
                value={`${d.termMonths} ${t.credit.monthsSuffix}`}
              />
              <Field
                label={t.admin.credit.score}
                value={d.creditScore == null ? '—' : String(d.creditScore)}
              />
            </dl>
          </Panel>

          {/* --- the files --- */}
          <Panel title={t.admin.credit.documentsTitle}>
            {!app.documents?.length ? (
              <p className="text-sm text-gray-500">{t.admin.credit.noDocuments}</p>
            ) : (
              <>
                <ul className="divide-y divide-gray-100">
                  {app.documents.map((doc, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {doc.kind === 'statement'
                            ? t.admin.credit.docStatement
                            : t.admin.credit.docScore}
                          {doc.bank ? ` · ${doc.bank}` : ''}
                        </p>
                        <p className="truncate text-xs text-gray-500">
                          {doc.originalName || doc.format.toUpperCase()}
                          {doc.bytes ? ` · ${fileSize(doc.bytes)}` : ''}
                          {doc.purgeAfter
                            ? ` · ${t.admin.credit.purgeAt(
                                shortDate(doc.purgeAfter).slice(0, 10)
                              )}`
                            : ''}
                        </p>
                      </div>
                      {doc.url && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-outline shrink-0 px-4 py-1.5 text-xs"
                        >
                          {t.admin.credit.open}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-gray-500">
                  {t.admin.credit.linkNote(
                    Math.round((app.linkTtlSeconds ?? 600) / 60)
                  )}
                </p>
              </>
            )}
          </Panel>

          {/* --- the maths, once there is any --- */}
          <Panel title={t.admin.credit.assessmentTitle}>
            {app.preview?.ok ? (
              <Preview preview={app.preview} />
            ) : (
              <p className="text-sm text-gray-500">
                {app.preview?.note || app.analysisNote || t.admin.credit.noAssessment}
              </p>
            )}
            {app.warnings?.length > 0 && (
              <div className="mt-4 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                  {t.admin.credit.warningsTitle}
                </p>
                <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm text-amber-900">
                  {app.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        </div>

        {/* --- the only part a person changes --- */}
        <div className="space-y-5">
          <Panel title={t.admin.credit.colStatus}>
            <select
              className="input"
              value={status}
              onChange={(e) => setStatus(e.target.value as CreditStatus)}
            >
              {CREDIT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {creditStatusLabel(s)}
                </option>
              ))}
            </select>

            <label className="label mt-4">{t.admin.credit.noteTitle}</label>
            <textarea
              className="input min-h-[110px]"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.admin.credit.notePlaceholder}
            />

            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="btn-primary mt-3 w-full"
            >
              {saving ? t.admin.credit.saving : t.admin.credit.save}
            </button>
            {saved && (
              <p className="mt-2 text-center text-xs font-medium text-emerald-600">
                {t.admin.credit.saved}
              </p>
            )}
            {error && (
              <p className="mt-2 text-center text-xs font-medium text-accent">{error}</p>
            )}

            <p className="mt-3 border-t border-gray-100 pt-3 text-xs leading-relaxed text-gray-500">
              {t.admin.credit.decisionNote}
            </p>
          </Panel>

          <Panel title={t.admin.credit.consentTitle}>
            <p className="text-xs text-gray-500">
              {t.admin.credit.consentGivenAt(shortDate(app.consent?.at))}
            </p>
            {app.consent?.text && (
              <p className="mt-2 text-xs leading-relaxed text-gray-600">
                {app.consent.text}
              </p>
            )}
          </Panel>

          <Panel title={t.admin.credit.historyTitle}>
            <ul className="space-y-2.5">
              {[...(app.history || [])].reverse().map((h, i) => (
                <li key={i} className="text-xs">
                  <span className="block font-semibold text-ink">
                    {h.action}
                    {h.detail ? `: ${h.detail}` : ''}
                  </span>
                  <span className="block text-gray-400">
                    {shortDate(h.at)} · {h.byEmail || h.by}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <button
            type="button"
            onClick={remove}
            className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-accent transition hover:bg-accent-50"
          >
            {t.admin.credit.remove}
          </button>
        </div>
      </div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl bg-white p-5 shadow-card ring-1 ring-gray-200">
      <h2 className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-500">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-0.5 font-semibold text-ink">{value}</dd>
    </div>
  );
}


/**
 * The figure, for the economist only.
 *
 * It is deliberately plain. Nothing here is a verdict, nothing is coloured
 * green for "yes", and the line under it says what the number rests on —
 * the buyer's own word, until a statement has been read.
 */
function Preview({ preview }: { preview: CreditPreview }) {
  const p = preview;
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-3xl font-extrabold text-ink">{p.downPercent}%</span>
        <span className="text-lg font-semibold text-gray-700">{money(p.downAmount ?? 0)}</span>
        <span className="text-xs text-gray-500">{t.admin.credit.previewDown}</span>
      </div>

      <p className="mt-1 text-xs text-gray-500">
        {/* Which of the two rules decided it — the arithmetic or the band. */}
        {t.admin.credit.previewFromRatio(p.ratioPercent ?? 0)}
        {' · '}
        {t.admin.credit.previewFromTier(p.tierPercent ?? 0)}
        {p.tier ? ` (${p.tier.label})` : ''}
      </p>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
        <PreviewCell label={t.admin.credit.previewLoan} value={money(p.loanAmount ?? 0)} />
        <PreviewCell label={t.admin.credit.previewMonthly} value={money(p.monthlyPayment ?? 0)} />
        <PreviewCell label={t.admin.credit.previewCeiling} value={money(p.maxPayment ?? 0)} />
        <PreviewCell
          label={t.admin.credit.previewTier}
          value={p.tier ? `${p.tier.label} (${p.tier.minScore}+)` : '—'}
        />
      </dl>

      <p className="mt-3 text-xs text-gray-400">
        {t.admin.credit.previewTerms(p.termMonths ?? 0, p.monthlyRatePercent ?? 0)}
      </p>

      {p.overCap && (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          {t.admin.credit.previewOverCap(p.capPercent ?? 0, money(p.affordablePrice ?? 0))}
        </p>
      )}

      <p className="mt-3 border-t border-line pt-3 text-xs text-gray-500">
        {p.basedOn === 'declared' ? t.admin.credit.previewDeclared : ''}{' '}
        {t.admin.credit.previewHidden}
      </p>
    </div>
  );
}

function PreviewCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}
