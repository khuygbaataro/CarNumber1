'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/lib/adminApi';
import { API_URL } from '@/lib/api';
import {
  AssistantTurn,
  CreditApplication,
  CreditUnderwriting,
  Gate,
  CreditReview,
  CreditScreeningLoan,
  CreditStatus,
  StatementReading,
} from '@/types';
import {
  CREDIT_STATUSES,
  analysisLabel,
  creditStatusClass,
  creditStatusLabel,
  fileSize,
  money,
  shortDate,
} from '@/lib/credit';
import { t } from '@/lib/labels';
import { SECTORS } from '@/lib/sectors';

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
/** The AI assistant panel. Off while the statement reading is settled. */
const SHOW_ASSISTANT = false;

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

  // What the office found out. Kept in its own state so the economist can
  // type a score, save, and watch the gates below re-run on the answer.
  const [reading, setReading] = useState<StatementReading | null>(null);
  const [readingBusy, setReadingBusy] = useState(false);
  const [readingError, setReadingError] = useState('');
  /** Descriptions the economist has ticked but not yet ruled on. */
  const [picked, setPicked] = useState<string[]>([]);

  const [uw, setUw] = useState<CreditUnderwriting>(BLANK_UNDERWRITING);

  // The assistant's notes on this file. Loaded with the record, so an
  // economist coming back to it weeks later sees what was said last time.
  const [thread, setThread] = useState<AssistantTurn[]>([]);
  const [ask, setAsk] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState('');

  useEffect(() => {
    let live = true;
    adminApi
      .getCreditApplication(id)
      .then((data) => {
        if (!live) return;
        setApp(data);
        setStatus(data.status);
        setNote(data.internalNote || '');
        setUw({ ...BLANK_UNDERWRITING, ...(data.underwriting || {}) });
    setThread(data.assistantThread || []);
      })
      .catch(() => live && setError(t.admin.credit.notFound))
      .finally(() => live && setLoading(false));
  return () => {
      live = false;
    };
  }, [id]);

  /** Reading the statements is the economist asking, so it runs on a click. */
  /**
   * Say what a set of descriptions really is, and take back the whole
   * reading worked out again on that basis.
   */
  const rule = async (notes: string[], bin: string) => {
    if (!notes.length) return;
    setReadingBusy(true);
    setReadingError('');
    try {
      setReading(await adminApi.setStatementBins(id, notes, bin));
      setPicked([]);
    } catch {
      setReadingError(t.admin.credit.stFailed);
    } finally {
      setReadingBusy(false);
    }
  };

  const runReading = async () => {
    setReadingBusy(true);
    setReadingError('');
    try {
      setReading(await adminApi.analyseStatement(id));
    } catch {
      setReadingError(t.admin.credit.stFailed);
    } finally {
      setReadingBusy(false);
    }
  };

  /**
   * One turn with the assistant. An empty box means "read it and tell me
   * what you see", which is the first thing an economist wants.
   */
  const runAssistant = async (message: string) => {
    setAskError('');
    setAsking(true);
    try {
      const data = await adminApi.askCreditAssistant(id, message.trim());
      setThread(data.thread || []);
      setAsk('');
    } catch (e) {
      setAskError((e as Error).message || t.admin.credit.assistantFailed);
    } finally {
      setAsking(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const updated = await adminApi.updateCreditApplication(id, {
        status,
        internalNote: note,
        underwriting: {
          cib: {
            pulled: uw.cib.pulled,
            hasBadLoans: uw.cib.hasBadLoans,
            badLoansTelecomOnly: uw.cib.badLoansTelecomOnly,
            badLoans: uw.cib.badLoans || [],
            note: uw.cib.note,
          },
          score: uw.score,
          business: uw.business,
          vehicleValuation: uw.vehicleValuation,
        },
      });
      // PATCH answers with the record; the gates are only worked out on a
      // GET, so re-read rather than show a page with stale ones.
      setApp(await adminApi.getCreditApplication(id));
      void updated;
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
            {/* What the buyer said they would put down, against what the
                car costs. The share is the figure the house rule turns
                on, so it is spelled out rather than left to be worked
                out from two numbers. */}
            <p className="mt-1.5 text-sm text-gray-600">
              {t.admin.credit.downPayment}: {money(app.downPayment || 0)}
              {app.vehicle.price > 0
                ? ` · ${(((app.downPayment || 0) / app.vehicle.price) * 100).toFixed(1)}%`
                : ''}
            </p>
            {app.wantsZeroDown && (
              <p className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                {t.admin.credit.wantsZeroDown}
              </p>
            )}
          </Panel>

          {/* --- what they told us --- */}
          <Panel title={t.admin.credit.declaredTitle}>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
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

          {/* --- the second borrower, when the house rule called for one --- */}
          {app.coBorrower?.suggested && (
            <Panel title={t.admin.credit.coTitle}>
              {!app.coBorrower.filledAt ? (
                <>
                  <p className="text-sm text-amber-800">{t.admin.credit.coWaiting}</p>
                  {app.coBorrower.invitedAt && (
                    <p className="mt-1 text-xs text-gray-500">
                      {t.admin.credit.coWaitingSince(shortDate(app.coBorrower.invitedAt))}
                    </p>
                  )}
                  {/* The link again, because the first message does get
                      lost and the economist is the one who takes the
                      call about it. */}
                  {app.coBorrower.token && <CoLink token={app.coBorrower.token} />}
                </>
              ) : (
                <>
                  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    <Field label={t.admin.credit.coName} value={app.coBorrower.fullName || '—'} />
                    <Field label={t.admin.credit.coPhone} value={app.coBorrower.phone || '—'} />
                    <Field label={t.admin.credit.coSector} value={app.coBorrower.sector || '—'} />
                    <Field
                      label={t.admin.credit.coTenure}
                      value={`${app.coBorrower.tenureMonths || 0} ${t.credit.monthsSuffix}`}
                    />
                    <Field
                      label={t.admin.credit.coIncome}
                      value={money(app.coBorrower.monthlyIncome || 0)}
                    />
                    <Field
                      label={t.admin.credit.coDebt}
                      value={money(app.coBorrower.monthlyDebt || 0)}
                    />
                    <Field
                      label={t.admin.credit.coScore}
                      value={
                        app.coBorrower.creditScore == null
                          ? '—'
                          : String(app.coBorrower.creditScore)
                      }
                    />
                  </dl>

                  {app.coBorrower.activity && (
                    <div className="mt-4">
                      <p className="label">{t.admin.credit.coActivity}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">
                        {app.coBorrower.activity}
                      </p>
                    </div>
                  )}

                  {!!app.coBorrower.documents?.length && (
                    <div className="mt-5">
                      <p className="label">{t.admin.credit.coDocs}</p>
                      <ul className="mt-1 divide-y divide-gray-100">
                        {app.coBorrower.documents.map((doc, i) => (
                          <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-ink">
                                {doc.kind === 'statement'
                                  ? t.admin.credit.docStatement
                                  : doc.kind === 'cib'
                                    ? t.admin.credit.docCib
                                    : t.admin.credit.docScore}
                              </p>
                              <p className="truncate text-xs text-gray-500">
                                {doc.originalName || doc.format?.toUpperCase()}
                                {doc.bytes ? ` · ${fileSize(doc.bytes)}` : ''}
                              </p>
                            </div>
                            {/* Addressed in the co-borrower's own list. */}
                            <OpenDoc appId={app._id} docId={`co-${i}`} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="mt-4 text-xs text-gray-500">
                    {t.admin.credit.coFilledAt(shortDate(app.coBorrower.filledAt))}
                  </p>
                  <p className="mt-3 rounded-lg bg-brand-tint px-3 py-2.5 text-xs leading-relaxed text-brand-ink">
                    {t.admin.credit.coBoth}
                  </p>
                </>
              )}
            </Panel>
          )}

          {/* --- what the gates read, before anybody typed anything --- */}
          {app.screening && app.screening.cib.state !== 'none' && (
            <Panel title={t.admin.credit.autoTitle}>
              {/*
                Anything odd about the pair of papers, said before the
                numbers are read — a stale reference or two documents that
                disagree changes how much the rest of this panel is worth.
              */}
              {app.documentWarnings?.length ? (
                <ul className="mb-4 space-y-2">
                  {app.documentWarnings.map((w, i) => (
                    <li
                      key={i}
                      className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-900"
                    >
                      <span aria-hidden className="select-none">!</span>
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {/* The score first: it is the one number the office asks for. */}
              <ScreenVerdict
                label={t.admin.credit.autoScore}
                state={app.screening.score.state}
                message={app.screening.score.message}
                detail={app.screening.score.detail}
                figure={
                  app.screening.score.value == null
                    ? undefined
                    : String(app.screening.score.value)
                }
                note={app.screening.score.band}
                flag={app.screening.score.declared ? t.admin.credit.autoDeclared : undefined}
              />

              {/* Then the reference, in summary before in detail. */}
              <div className="mt-4">
                <ScreenVerdict
                  label={t.admin.credit.autoCib}
                  state={app.screening.cib.state}
                  message={app.screening.cib.message}
                  detail={app.screening.cib.detail}
                />
              </div>

              {!!app.screening.cib.loans?.length &&
                (() => {
                  const loans = app.screening!.cib.loans!;
                  const bad = loans.filter((l) => l.bad && !l.closed);
                  const closed = loans.filter((l) => l.closed);
                  const counts = [
                    [t.admin.credit.autoTotal, loans.length],
                    [t.admin.credit.autoOpen, loans.length - closed.length],
                    [t.admin.credit.autoClosed, closed.length],
                    [t.admin.credit.autoOverdue, bad.length],
                  ] as const;
                  return (
                    <>
                      <dl className="mt-3 grid grid-cols-4 gap-2">
                        {counts.map(([label, n], i) => (
                          <div
                            key={label}
                            className={`rounded-lg px-2 py-2 text-center ${
                              i === 3 && n > 0 ? 'bg-red-50' : 'bg-gray-50'
                            }`}
                          >
                            <dt className="text-[11px] leading-tight text-gray-500">{label}</dt>
                            <dd
                              className={`mt-0.5 text-lg font-bold tabular-nums ${
                                i === 3 && n > 0 ? 'text-red-600' : 'text-ink'
                              }`}
                            >
                              {n}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {bad.length === 0 ? (
                        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                          {t.admin.credit.autoNoBad}
                        </p>
                      ) : (
                        <div className="mt-3">
                          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-red-600">
                            {t.admin.credit.autoBadTitle}
                          </p>
                          <LoanTable rows={bad} />
                        </div>
                      )}

                      <details className="group mt-3">
                        <summary className="cursor-pointer list-none text-sm font-medium text-brand-ink hover:underline">
                          {t.admin.credit.autoAllLoans(loans.length)}
                        </summary>
                        <div className="mt-2">
                          <LoanTable rows={loans} />
                        </div>
                      </details>
                    </>
                  );
                })()}
            </Panel>
          )}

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
                            : doc.kind === 'cib'
                              ? t.admin.credit.docCib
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
                      <OpenDoc appId={app._id} docId={doc.id} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>

          {/* --- what the statements say --- */}
          {app.documents?.some((d) => d.kind === 'statement') && (
            <Panel title={t.admin.credit.stTitle}>
              <button
                type="button"
                onClick={runReading}
                disabled={readingBusy}
                className="btn-outline text-sm"
              >
                {readingBusy
                  ? t.admin.credit.stRunning
                  : reading
                    ? t.admin.credit.stAgain
                    : t.admin.credit.stRun}
              </button>

              {readingError && <p className="mt-3 text-sm text-red-600">{readingError}</p>}

              {reading && !reading.ok && (
                <div className="mt-3 space-y-1">
                  <p className="text-sm text-gray-600">
                    {reading.message || t.admin.credit.stNone}
                  </p>
                  {/* The reason used to be inside the results, which is
                      the one place it could not be read when there were
                      none. */}
                  {!!(reading.unreadable || []).length && (
                    <>
                      <p className="pt-1 text-xs font-medium text-gray-500">
                        {t.admin.credit.stWhy}
                      </p>
                      {(reading.unreadable || []).map(
                        (u: { name: string; reason: string }, i: number) => (
                          <p key={i} className="text-xs text-amber-700">
                            {t.admin.credit.stUnreadable(u.name, u.reason)}
                          </p>
                        )
                      )}
                    </>
                  )}
                </div>
              )}

              {reading?.summary && (
                <div className="mt-4 space-y-4">
                  {reading.generic && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      {t.admin.credit.stGeneric}
                    </p>
                  )}
                  <p className="text-sm text-gray-600">
                    {t.admin.credit.stPeriod}:{' '}
                    <span className="font-semibold text-ink">
                      {(reading.summary.from || '').slice(0, 10)} —{' '}
                      {(reading.summary.to || '').slice(0, 10)}
                    </span>{' '}
                    · {t.admin.credit.stMonths(reading.summary.months)} ·{' '}
                    {t.admin.credit.stRows(reading.summary.rowCount)}
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Figure label={t.admin.credit.stIn} value={reading.summary.credit.total} />
                    <Figure label={t.admin.credit.stOut} value={reading.summary.debit.total} />
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-line bg-white p-3">
                    <Line
                      label={t.admin.credit.stSalary}
                      value={reading.summary.credit.salary}
                      note={`${t.admin.credit.stSalaryMonthly}: ${money(reading.summary.salaryMonthly)}`}
                    />
                    <Line
                      label={t.admin.credit.stLoanOut}
                      value={reading.summary.credit.loan_out}
                      note={t.admin.credit.stLoanOutNote}
                    />
                    <Line
                      label={t.admin.credit.stLoanPay}
                      value={reading.summary.debit.loan_pay}
                      note={money(reading.summary.loanPaymentMonthly)}
                    />
                    <Line label={t.admin.credit.stOwn} value={reading.summary.credit.own} />
                    <Line
                      label={t.admin.credit.stOther}
                      value={reading.summary.credit.other}
                      note={t.admin.credit.stOtherNote(reading.summary.unexplainedCount)}
                    />
                  </div>

                  {reading.summary.unexplained.length > 0 && (
                    <div>
                      <p className="eyebrow mb-2">{t.admin.credit.stBiggest}</p>
                      <ul className="divide-y divide-gray-100 rounded-xl border border-line bg-white">
                        {reading.summary.unexplained.map(
                          (u: { date: string; amount: number; note: string }, i: number) => (
                            <li key={i} className="flex items-center gap-3 px-3 py-2">
                              <input
                                type="checkbox"
                                className="h-4 w-4 shrink-0 rounded border-gray-300 text-brand focus:ring-brand"
                                checked={picked.includes(u.note)}
                                onChange={(e) =>
                                  setPicked((p) =>
                                    e.target.checked
                                      ? [...p, u.note]
                                      : p.filter((n) => n !== u.note)
                                  )
                                }
                              />
                              <span className="min-w-0 flex-1 truncate text-xs text-gray-600">
                                <span className="text-gray-400">
                                  {String(u.date).slice(0, 10)}
                                </span>{' '}
                                {u.note || '—'}
                              </span>
                              <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                                {money(u.amount)}
                              </span>
                            </li>
                          )
                        )}
                      </ul>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <button
                          type="button"
                          className="btn-outline px-3 py-1.5 text-xs"
                          disabled={!picked.length || readingBusy}
                          onClick={() => void rule(picked, 'salary')}
                        >
                          {readingBusy
                            ? t.admin.credit.stPinning
                            : t.admin.credit.stPinSalary}
                        </button>
                        <span className="text-xs text-gray-500">
                          {t.admin.credit.stPinHint}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* What has already been ruled on, and a way back out of
                      it. A correction nobody can see or undo is worse than
                      no correction. */}
                  {!!reading.bins &&
                    Object.values(reading.bins).some((b) => b === 'salary') && (
                      <div>
                        <p className="eyebrow mb-2">{t.admin.credit.stPinned}</p>
                        <ul className="divide-y divide-gray-100 rounded-xl border border-line bg-white">
                          {Object.entries(reading.bins)
                            .filter(([, b]) => b === 'salary')
                            .map(([key]) => (
                              <li
                                key={key}
                                className="flex items-center justify-between gap-3 px-3 py-2"
                              >
                                <span className="min-w-0 flex-1 truncate text-xs text-gray-600">
                                  {key}
                                </span>
                                <button
                                  type="button"
                                  className="btn-ghost shrink-0 px-2 py-1 text-xs"
                                  disabled={readingBusy}
                                  onClick={() => void rule([key], 'other')}
                                >
                                  {t.admin.credit.stUnpin}
                                </button>
                              </li>
                            ))}
                        </ul>
                        {!!reading.binsAt && (
                          <p className="mt-1 text-xs text-gray-400">
                            {t.admin.credit.stPinnedBy(
                              reading.binsBy || '',
                              new Date(reading.binsAt).toLocaleString('mn-MN')
                            )}
                          </p>
                        )}
                      </div>
                    )}

                  {reading.summary.tallies && (
                    <p
                      className={`text-xs ${
                        reading.summary.tallies.agrees ? 'text-gray-500' : 'font-semibold text-red-600'
                      }`}
                    >
                      {reading.summary.tallies.agrees
                        ? t.admin.credit.stAgrees
                        : t.admin.credit.stDisagrees}
                    </p>
                  )}

                  {reading.opinion && (
                    <div className="rounded-xl border border-line bg-brand-tint/40 p-4">
                      {reading.opinion.ok ? (
                        <>
                          {/* Read on screen by somebody deciding a loan, so
                              the lines are given room to breathe rather
                              than packed tight. The model's name was in
                              the heading and told the reader nothing. */}
                          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                            {t.admin.credit.stOpinion}
                          </p>
                          {([
                            ['stNotes', reading.opinion.notes],
                            ['stWatch', reading.opinion.watch],
                            ['stUnclear', reading.opinion.unclear],
                          ] as const).map(([key, items]) =>
                            items && items.length ? (
                              <div key={key} className="mt-4 first:mt-3">
                                <p className="text-xs font-semibold text-gray-600">
                                  {t.admin.credit[key]}
                                </p>
                                <ul className="mt-2 space-y-2.5">
                                  {items.map((line: string, i: number) => (
                                    <li key={i} className="flex gap-2.5">
                                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gray-400" />
                                      <span className="text-sm leading-relaxed text-ink">
                                        {line}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null
                          )}
                        </>
                      ) : (
                        <p className="text-xs text-gray-500">
                          {reading.opinion.reason === 'not-configured'
                            ? t.admin.credit.stOpinionOff
                            : t.admin.credit.stOpinionFailed(
                                reading.opinion.detail || reading.opinion.reason || ''
                              )}
                        </p>
                      )}
                    </div>
                  )}

                  {(reading.unreadable || []).map((u: { name: string; reason: string }, i: number) => (
                    <p key={i} className="text-xs text-amber-700">
                      {t.admin.credit.stUnreadable(u.name, u.reason)}
                    </p>
                  ))}
                </div>
              )}
            </Panel>
          )}

          {/* --- the maths, once there is any --- */}
          {/* A panel whose only content was a complaint that the credit
              policy had not been filled in. The economist knows what they
              have not set; a heading over that sentence was noise. It
              appears when there is a chain to show or something to warn
              about, and otherwise not at all. */}
          {(!!app.review?.steps?.length || !!app.warnings?.length) && (
          <Panel title={t.admin.credit.reviewTitle}>
            {!!app.review?.steps?.length && <Chain review={app.review} />}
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
          )}

          {/* --- what the buyer actually said, when they used the chat --- */}
          {app.transcript && app.transcript.length > 0 && (
            <Panel title={t.admin.credit.transcriptTitle}>
              <p className="-mt-1 mb-3 text-xs text-gray-500">
                {t.admin.credit.transcriptHint}
              </p>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {app.transcript.map((turn, i) => (
                  <div
                    key={i}
                    className={turn.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                  >
                    <p
                      className={
                        turn.role === 'user'
                          ? 'max-w-[85%] whitespace-pre-wrap rounded-xl rounded-br-sm bg-brand-tint px-3 py-1.5 text-sm leading-relaxed text-ink'
                          : 'max-w-[85%] whitespace-pre-wrap rounded-xl rounded-bl-sm bg-gray-50 px-3 py-1.5 text-sm leading-relaxed text-gray-600'
                      }
                    >
                      {turn.content}
                    </p>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          {/* The assistant is hidden while the statement reading is being
              settled. Nothing is removed — put SHOW_ASSISTANT back to true
              to bring it back. */}
          {SHOW_ASSISTANT && (
          <>
          <Panel title={t.admin.credit.assistantTitle}>
            <p className="-mt-1 mb-3 text-xs leading-relaxed text-gray-500">
              {t.admin.credit.assistantHint}
            </p>

            {thread.length > 0 && (
              <div className="mb-3 space-y-3">
                {thread.map((turn, i) => (
                  <div key={i}>
                    <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-gray-400">
                      {turn.role === 'assistant'
                        ? t.admin.credit.assistantWho
                        : t.admin.credit.economistWho}
                    </p>
                    <p
                      className={
                        turn.role === 'assistant'
                          ? 'whitespace-pre-wrap rounded-xl bg-brand-tint px-3.5 py-2.5 text-sm leading-relaxed text-ink'
                          : 'whitespace-pre-wrap rounded-xl bg-gray-50 px-3.5 py-2.5 text-sm leading-relaxed text-gray-700'
                      }
                    >
                      {turn.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {askError && (
              <p className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {askError}
              </p>
            )}

            <textarea
              className="input min-h-[72px] resize-y"
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              placeholder={t.admin.credit.assistantPlaceholder}
              disabled={asking}
            />

            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary text-sm"
                disabled={asking}
                onClick={() => void runAssistant(ask)}
              >
                {asking
                  ? t.admin.credit.assistantWorking
                  : thread.length
                    ? t.admin.credit.assistantAsk
                    : t.admin.credit.assistantStart}
              </button>
              {thread.length > 0 && (
                <button
                  type="button"
                  className="btn-ghost text-sm"
                  disabled={asking}
                  onClick={async () => {
                    await adminApi.clearCreditAssistant(id);
                    setThread([]);
                  }}
                >
                  {t.admin.credit.assistantClear}
                </button>
              )}
            </div>

          </Panel>
          </>
          )}
        </div>

        {/* --- the only part a person changes --- */}
        <div className="space-y-5">
          <Panel title={t.admin.credit.colStatus}>
            <select
              className="input"
              value={status}
              onChange={(e) => setStatus(e.target.value as CreditStatus)}
            >
              {/* The three the economist chooses between, plus whatever
                  this file is actually on if that is not one of them — a
                  request waiting for a second borrower, or one filed
                  years ago under a stage nobody runs any more. Without
                  it the box renders blank and the economist cannot see
                  what the file is waiting on. */}
              {(CREDIT_STATUSES.includes(status)
                ? CREDIT_STATUSES
                : [status, ...CREDIT_STATUSES]
              ).map((s) => (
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

/**
 * One gate's answer, in the colour the answer deserves.
 *
 * `detail` is shown under the message because it is where the reason for a
 * review lives — "уншигдсангүй (no-text, загвар JSON буцаасангүй)" tells
 * the economist whether to re-ask the customer or to call somebody.
 */
function ScreenVerdict({
  label,
  state,
  message,
  detail,
  figure,
  note,
  flag,
}: {
  label: string;
  state: string;
  message: string;
  detail?: string;
  figure?: string;
  note?: string;
  flag?: string;
}) {
  const tone =
    state === 'pass'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
      : state === 'fail'
        ? 'border-red-200 bg-red-50 text-red-900'
        : 'border-amber-200 bg-amber-50 text-amber-900';
  return (
    <div className={`rounded-xl border px-3.5 py-2.5 ${tone}`}>
      <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{label}</p>
      {figure && (
        <p className="mt-1 flex flex-wrap items-baseline gap-2">
          <span className="text-4xl font-bold leading-none tabular-nums">{figure}</span>
          {note && <span className="text-sm opacity-80">{note}</span>}
          {flag && (
            <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-semibold">
              {flag}
            </span>
          )}
        </p>
      )}
      <p className="mt-1 text-sm leading-relaxed">{message}</p>
      {detail && <p className="mt-1 text-xs opacity-75">{detail}</p>}
    </div>
  );
}

/** The reference's lines, as the reader found them. */
/**
 * Opens one document, asking for its link at the moment of the click.
 *
 * The window is opened first and pointed afterwards: a browser only trusts
 * window.open while it can still see the click that caused it, and the
 * link has to be fetched before there is anywhere to point.
 */
function OpenDoc({ appId, docId }: { appId: string; docId?: string }) {
  const [busy, setBusy] = useState(false);
  if (!docId) return null;
  return (
    <button
      type="button"
      disabled={busy}
      className="btn-outline shrink-0 px-4 py-1.5 text-xs"
      onClick={async () => {
        // Opened on the click itself, before the await: a window opened
        // after one is a popup as far as the browser is concerned, and
        // gets blocked.
        //
        // Without a feature string, deliberately. Passing 'noopener' makes
        // window.open return null — the browser cannot hand back a handle
        // to a window it has disowned — so the handle was always null, the
        // blank tab was left sitting there, and the document loaded over
        // the page the economist was reading. The link is severed below
        // instead, which has the same effect and still gives us the tab.
        const tab = window.open('about:blank', '_blank');
        if (tab) tab.opener = null;
        setBusy(true);
        try {
          const { ticket } = await adminApi.documentLink(appId, docId);
          const url = `${API_URL}/credit/applications/${appId}/documents/${docId}/view?t=${encodeURIComponent(ticket)}`;
          if (tab) tab.location.replace(url);
          else window.open(url, '_blank', 'noopener,noreferrer');
        } catch {
          tab?.close();
        } finally {
          setBusy(false);
        }
      }}
    >
      {t.admin.credit.open}
    </button>
  );
}

function LoanTable({ rows }: { rows: CreditScreeningLoan[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
            <th className="pb-1.5 pr-3 font-medium">{t.admin.credit.autoCreditor}</th>
            <th className="pb-1.5 pr-3 font-medium">{t.admin.credit.autoClass}</th>
            <th className="pb-1.5 pr-3 text-right font-medium">{t.admin.credit.autoAmount}</th>
            <th className="pb-1.5 text-right font-medium">{t.admin.credit.autoState}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((l, i) => (
            <tr key={i} className={l.bad && !l.closed ? 'bg-red-50/60' : undefined}>
              <td className="py-1.5 pr-3 font-medium text-ink">{l.creditor}</td>
              <td className="py-1.5 pr-3 text-gray-600">{l.classification || '—'}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums text-gray-600">
                {l.amount == null ? '—' : `${l.amount.toLocaleString('en-US')}₮`}
              </td>
              <td className="py-1.5 text-right">
                {l.closed ? (
                  <span className="text-xs text-gray-400">{t.admin.credit.autoClosed}</span>
                ) : l.bad ? (
                  <span className="text-xs font-semibold text-red-600">
                    {l.overdueDays
                      ? t.admin.credit.autoOverdueDays(l.overdueDays)
                      : t.admin.credit.autoOverdue}
                  </span>
                ) : (
                  <span className="text-xs text-emerald-600">{t.admin.credit.autoOpen}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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


/** An application nobody has looked into yet. */
const BLANK_UNDERWRITING: CreditUnderwriting = {
  cib: {
    pulled: false,
    hasBadLoans: false,
    badLoansTelecomOnly: false,
    badLoans: [],
    note: '',
    at: null,
  },
  score: null,
  business: { sector: '', note: '' },
  vehicleValuation: null,
};

const GATE_TITLES: Record<string, string> = {
  cib: t.admin.credit.gateCib,
  score: t.admin.credit.gateScore,
  income: t.admin.credit.gateIncome,
  vehicle: t.admin.credit.gateVehicle,
};

const GATE_STATE: Record<string, { label: string; dot: string; text: string }> = {
  pending: { label: t.admin.credit.gatePending, dot: 'bg-gray-300', text: 'text-gray-500' },
  pass: { label: t.admin.credit.gatePass, dot: 'bg-emerald-500', text: 'text-emerald-700' },
  fail: { label: t.admin.credit.gateFail, dot: 'bg-red-500', text: 'text-red-700' },
  review: { label: t.admin.credit.gateReview, dot: 'bg-amber-500', text: 'text-amber-700' },
};

const GATE_ORDER = ['cib', 'score', 'income', 'vehicle'] as const;

/**
 * The four gates in order, with the ones that never ran left visible and
 * greyed. Seeing that the statement was never read because the bureau file
 * stopped it is the whole point of showing the chain rather than a verdict.
 */
function Chain({ review }: { review: CreditReview }) {
  const ran = new Map(review.steps.map((s) => [s.key, s]));
  return (
    <div>
      <ol className="space-y-3">
        {GATE_ORDER.map((key, i) => {
          const gate = ran.get(key);
          const state = GATE_STATE[gate?.state ?? 'pending'];
          return (
            <li key={key} className="flex gap-3">
              <span className="mt-1.5 flex flex-col items-center">
                <span className={`h-2.5 w-2.5 rounded-full ${gate ? state.dot : 'bg-gray-200'}`} />
                {i < GATE_ORDER.length - 1 && (
                  <span className="mt-1 h-full w-px flex-1 bg-line" />
                )}
              </span>
              <div className={`flex-1 pb-1 ${gate ? '' : 'opacity-50'}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-sm font-semibold text-ink">{GATE_TITLES[key]}</span>
                  <span className={`text-xs font-medium ${gate ? state.text : 'text-gray-400'}`}>
                    {gate ? state.label : t.admin.credit.gateSkipped}
                  </span>
                </div>
                {gate && (
                  <p
                    className={`mt-0.5 text-sm ${
                      gate.state === 'review' ? 'text-amber-700' : 'text-gray-600'
                    }`}
                  >
                    {gate.note}
                  </p>
                )}
                {gate?.key === 'vehicle' && gate.result?.ok && <Figures gate={gate} />}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-4 border-t border-line pt-3 text-xs text-gray-500">
        {t.admin.credit.reviewHidden}
      </p>
    </div>
  );
}

/** The numbers the last gate produced. Figures, never a verdict. */
function Figures({ gate }: { gate: Gate }) {
  const r = gate.result;
  if (!r?.ok) return null;
  return (
    <div className="mt-2 rounded-xl bg-gray-50 p-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-2xl font-extrabold text-ink">
          {gate.zeroDown ? t.admin.credit.previewZeroDown : `${r.downPercent}%`}
        </span>
        {!gate.zeroDown && (
          <span className="text-base font-semibold text-gray-700">{money(r.downAmount ?? 0)}</span>
        )}
        <span className="text-xs text-gray-500">{t.admin.credit.previewDown}</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        <Cell label={t.admin.credit.previewLoan} value={money(r.loanAmount ?? 0)} />
        <Cell label={t.admin.credit.previewMonthly} value={money(r.monthlyPayment ?? 0)} />
        <Cell label={t.admin.credit.previewCeiling} value={money(r.maxPayment ?? 0)} />
        <Cell
          label={t.admin.credit.previewTier}
          value={r.tier ? `${r.tier.label} (${r.tier.minScore}+)` : '—'}
        />
      </dl>
      <p className="mt-2 text-xs leading-relaxed text-gray-400">
        {t.admin.credit.previewFromRatio(r.ratioPercent ?? 0)}
        {' · '}
        {t.admin.credit.previewFromTier(r.tierPercent ?? 0)}
        <br />
        {t.admin.credit.previewTerms(r.termMonths ?? 0, r.monthlyRatePercent ?? 0)}
        {' · '}
        {t.admin.credit.previewAgainst(money(gate.against ?? 0))}
      </p>
      {r.overCap && (
        <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
          {t.admin.credit.previewOverCap(r.capPercent ?? 0, money(r.affordablePrice ?? 0))}
        </p>
      )}
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Check({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer gap-2.5">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="text-sm leading-snug text-ink">{label}</span>
        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </span>
    </label>
  );
}


/** A headline figure. */
function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="figure-box">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums text-ink">{money(Math.round(value))}</p>
    </div>
  );
}

/** One line of the breakdown: what it is, how much, and why it matters. */
function Line({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-sm text-gray-600">
        {label}
        {note ? <span className="ml-2 text-xs text-gray-400">{note}</span> : null}
      </span>
      <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
        {money(Math.round(value || 0))}
      </span>
    </div>
  );
}

/**
 * The invitation, for the economist to send on again.
 *
 * It does get lost — a link passed between two people over Messenger
 * usually does — and the economist is the one who takes the call asking
 * for it, so they should not have to ask the buyer to start again.
 */
function CoLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  const url =
    typeof window === 'undefined' ? '' : `${window.location.origin}/credit/coborrower/${token}`;

  return (
    <div className="mt-3">
      <p className="label">{t.admin.credit.coLink}</p>
      <p className="mt-1 break-all rounded-lg border border-line bg-gray-50 px-3 py-2 text-xs text-gray-700">
        {url}
      </p>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2500);
          } catch {
            // The address is on screen either way.
          }
        }}
        className="btn-outline mt-2 text-xs"
      >
        {copied ? t.credit.gate.coCopied : t.credit.gate.coCopy}
      </button>
      <p className="mt-1.5 text-xs text-gray-500">{t.admin.credit.coLinkHint}</p>
    </div>
  );
}
