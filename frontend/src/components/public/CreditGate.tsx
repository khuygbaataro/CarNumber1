'use client';

import { useState } from 'react';
import {
  startScreening,
  screenCib,
  screenScore,
  getUploadSignature,
  uploadCreditFile,
  createCreditApplication,
  submitCoBorrower,
  type CoBorrowerInvite,
  type ScreeningView,
  type CreditDocumentRef,
} from '@/lib/api';
import { SECTORS } from '@/lib/sectors';
import { telHref, primaryPhone } from '@/lib/contact';
import VoiceInterview from './VoiceInterview';
import { t } from '@/lib/labels';

/**
 * The credit walk, one gate at a time.
 *
 * The showroom studies a loan in a fixed order and each step is a door
 * rather than a question: the bureau reference first, because a bank arrear
 * ends it there and nothing after would matter; then the rating score
 * against a floor; and only once both are behind somebody does the window
 * asking what they do for a living and for six months of statements open at
 * all. Somebody with an unpaid bank loan never reaches that window, which
 * is the point — it saves them the upload and saves the economist the read.
 *
 * Every verdict here comes from the server. This file decides nothing: it
 * posts a file, reads back `pass`, `fail` or `review`, and renders the
 * sentence the server wrote. A gate that lived in the browser would be a
 * gate anybody could walk around with a developer console, and the finished
 * application is refused by the API unless the screening record agrees that
 * the gates were passed.
 *
 * `review` is deliberately not a refusal. A photographed reference or a
 * layout nobody anticipated lands there, and it opens the next step exactly
 * as a pass does — a real customer must never be turned away because a PDF
 * would not give up its text.
 */

const MAX_GATE_MB = 4;
const MAX_STATEMENT_MB = 15;
/**
 * How many statement files one request may carry.
 *
 * Banks here hand out statements three months at a time, so the six months
 * the showroom asks for is two downloads, sometimes three when a quarter
 * falls awkwardly. A single-file box quietly asked people for something
 * their bank does not give them.
 */
const MAX_STATEMENTS = 3;

/**
 * A money box that reads like money.
 *
 * Four million nine hundred ninety-nine thousand nine hundred ninety-eight
 * is unreadable as 4999998, and a buyer checking their own figure on a
 * phone has no way to count the digits. The spaces are shown and the plain
 * number is kept, so nothing downstream ever sees a separator.
 */
const groupDigits = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

function MoneyInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      id={id}
      className="input"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={groupDigits(value)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      placeholder={placeholder}
    />
  );
}

const STATEMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'];

interface Props {
  vehicleId: string;
  vehicleName: string;
  zeroDown: boolean;
  phone: string;
  /** What they wrote under the price. Zero is a real answer. */
  down?: number;
  price?: number;
  /**
   * Set when this is the second borrower's own walk, opened from the link
   * the first one passed on. The same four gates, attached at the end to
   * the request that invited them instead of starting one of their own.
   */
  coBorrowerToken?: string;
  invitedBy?: string;
}

/** The file row, the same in three places. */
function FilePick({
  id,
  file,
  onPick,
  accept,
  hint,
  disabled,
}: {
  id: string;
  file: File | null;
  onPick: (f: File | null) => void;
  accept: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-sm font-medium transition ${
          file
            ? 'border-brand bg-brand-tint text-brand-ink'
            : 'border-line bg-surface text-gray-600 hover:border-brand hover:text-brand-ink'
        } ${disabled ? 'pointer-events-none opacity-50' : ''}`}
      >
        {file ? t.credit.gate.chosen(file.name) : t.credit.gate.choose}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => onPick(e.target.files?.[0] ?? null)}
      />
      {hint && <p className="mt-1.5 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

/** The statement box: several files, each removable. */
function MultiFilePick({
  id,
  files,
  onChange,
  accept,
  hint,
  disabled,
}: {
  id: string;
  files: File[];
  onChange: (f: File[]) => void;
  accept: string;
  hint?: string;
  disabled?: boolean;
}) {
  const full = files.length >= MAX_STATEMENTS;
  return (
    <div>
      {files.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-brand bg-brand-tint px-3 py-2"
            >
              <span className="min-w-0 truncate text-sm font-medium text-brand-ink">{f.name}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((_, j) => j !== i))}
                className="shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold text-gray-500 hover:bg-white hover:text-ink disabled:opacity-50"
              >
                {t.credit.gate.removeFile}
              </button>
            </li>
          ))}
        </ul>
      )}
      <label
        htmlFor={id}
        className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-sm font-medium transition ${
          'border-line bg-surface text-gray-600 hover:border-brand hover:text-brand-ink'
        } ${disabled || full ? 'pointer-events-none opacity-50' : ''}`}
      >
        {files.length ? t.credit.gate.addFile : t.credit.gate.choose}
      </label>
      <input
        id={id}
        type="file"
        multiple
        accept={accept}
        disabled={disabled || full}
        className="sr-only"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          onChange([...files, ...picked].slice(0, MAX_STATEMENTS));
          // Let the same file be chosen again after a removal.
          e.target.value = '';
        }}
      />
      {hint && <p className="mt-1.5 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

/** A gate's answer, in the server's own words. */
function Verdict({ state, message }: { state: string; message: string }) {
  if (!message) return null;
  const fail = state === 'fail';
  const review = state === 'review';
  return (
    <div
      className={`mt-4 rounded-xl border p-4 ${
        fail
          ? 'border-red-200 bg-red-50'
          : review
            ? 'border-amber-200 bg-amber-50'
            : 'border-emerald-200 bg-emerald-50'
      }`}
    >
      <p
        className={`text-sm font-bold ${
          fail ? 'text-red-800' : review ? 'text-amber-800' : 'text-emerald-800'
        }`}
      >
        {fail
          ? t.credit.gate.failedTitle
          : review
            ? t.credit.gate.reviewTitle
            : t.credit.gate.passed}
      </p>
      <p
        className={`mt-1 text-sm leading-relaxed ${
          fail ? 'text-red-700' : review ? 'text-amber-800' : 'text-emerald-700'
        }`}
      >
        {message}
      </p>
    </div>
  );
}

export default function CreditGate({
  vehicleId,
  vehicleName,
  zeroDown,
  phone,
  down = 0,
  price = 0,
  coBorrowerToken = '',
  invitedBy = '',
}: Props) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [screening, setScreening] = useState<ScreeningView | null>(null);
  const [reference, setReference] = useState('');
  /**
   * The invitation, when the down payment turned out to be too thin to
   * stand alone. Said once, on the screen that follows the form — it is
   * not stored anywhere the buyer can come back and look it up.
   */
  const [invite, setInvite] = useState<CoBorrowerInvite | null>(null);

  // step 1
  const [name, setName] = useState('');
  const [tel, setTel] = useState('');
  const [consent, setConsent] = useState(false);

  // steps 2 and 3
  const [cibFile, setCibFile] = useState<File | null>(null);
  const [scoreFile, setScoreFile] = useState<File | null>(null);
  const [typedScore, setTypedScore] = useState('');

  // step 4
  const [sector, setSector] = useState('');
  const [activity, setActivity] = useState('');
  const [voice, setVoice] = useState(false);
  const [income, setIncome] = useState('');
  const [tenure, setTenure] = useState('');
  const [debt, setDebt] = useState('');
  const [term, setTerm] = useState('');
  const [statementFiles, setStatementFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState(0);

  const callPhone = primaryPhone(phone);
  const blocked = Boolean(screening?.blocked);

  /** Shared guard: a gate file must be a PDF and must be small. */
  const badGateFile = (f: File | null) => {
    if (!f) return t.credit.gate.needFile;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      return t.credit.gate.pdfOnly;
    }
    if (f.size > MAX_GATE_MB * 1024 * 1024) return t.credit.gate.tooBig(MAX_GATE_MB);
    return '';
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  };

  const submitStep1 = () =>
    run(async () => {
      if (name.trim().length < 2) throw new Error('Нэрээ бүрэн бичнэ үү.');
      if ((tel.match(/\d/g) || []).length < 8) throw new Error('Утасны дугаараа бүрэн бичнэ үү.');
      if (!consent) throw new Error(t.credit.gate.consentRequired);
      const view = await startScreening({
        vehicleId,
        name: name.trim(),
        phone: tel.trim(),
        consent: true,
        wantsZeroDown: zeroDown,
      });
      setScreening(view);
      setStep(2);
    });

  const submitCib = () =>
    run(async () => {
      const bad = badGateFile(cibFile);
      if (bad) throw new Error(bad);
      const view = await screenCib(screening!.sessionId, cibFile!);
      setScreening(view);
      // A pass and a review both open the next window. Only `fail` stops.
      if (view.cib.state !== 'fail') setStep(3);
    });

  const submitScore = () =>
    run(async () => {
      const bad = badGateFile(scoreFile);
      if (bad) throw new Error(bad);
      const typed = typedScore.trim() ? Number(typedScore) : null;
      const view = await screenScore(screening!.sessionId, scoreFile!, typed);
      setScreening(view);
      if (view.score.state !== 'fail') setStep(4);
    });

  const submitFinal = () =>
    run(async () => {
      if (!sector) throw new Error('Үйл ажиллагааны чиглэлээ сонгоно уу.');
      if (activity.trim().length < 15) throw new Error('Үйл ажиллагаагаа дэлгэрэнгүй бичнэ үү.');
      if (!(Number(income) > 0)) throw new Error('Сарын ойролцоо орлогоо бичнэ үү.');
      /**
       * Answered, not merely non-zero.
       *
       * The monthly repayment is the one field where zero is a real answer
       * — plenty of people owe nothing — so an empty box and a typed 0 have
       * to be told apart. The others are checked for a sensible number.
       */
      if (!(Number(tenure) > 0)) throw new Error('Хэдэн сар ажиллаж байгаагаа бичнэ үү.');
      if (debt.trim() === '' || !(Number(debt) >= 0)) {
        throw new Error('Одоо төлж буй зээлийн төлбөрөө бичнэ үү. Байхгүй бол 0 гэж бичнэ үү.');
      }
      if (!(Number(term) > 0)) throw new Error('Зээлээ хэдэн сараар авахаа сонгоно уу.');
      if (!statementFiles.length) throw new Error(t.credit.gate.needFile);
      for (const f of statementFiles) {
        if (!STATEMENT_TYPES.includes(f.type)) {
          throw new Error('PDF эсвэл зураг хавсаргана уу.');
        }
        if (f.size > MAX_STATEMENT_MB * 1024 * 1024) {
          throw new Error(t.credit.gate.tooBig(MAX_STATEMENT_MB));
        }
      }

      // Six months of statements does not fit through the API, so these go
      // straight to Cloudinary on signatures the server minted. One at a
      // time: a phone on a Mongolian mobile connection does not thank you
      // for three concurrent uploads, and the bar should mean something.
      const documents: CreditDocumentRef[] = [];
      for (let i = 0; i < statementFiles.length; i += 1) {
        const f = statementFiles[i];
        const sig = await getUploadSignature('statement', f.name);
        await uploadCreditFile(sig, f, (p) =>
          setProgress(Math.round((i * 100 + p) / statementFiles.length))
        );
        documents.push({ kind: 'statement', publicId: sig.publicId, originalName: f.name });
      }

      const common = {
        screeningId: screening!.sessionId,
        name: name.trim(),
        phone: tel.trim(),
        consent: { given: true, text: t.credit.gate.consent },
        tenureMonths: Number(tenure),
        // What they say, kept so the economist can hold it against what the
        // statement actually shows. The arithmetic waits for the statement.
        monthlyIncome: Number(income),
        monthlyDebt: Number(debt),
        termMonths: Number(term),
        creditScore: screening?.score.value ?? null,
        sector,
        activity: activity.trim(),
        source: 'form' as const,
        documents,
      };

      // The second borrower's walk ends on somebody else's request rather
      // than starting one of their own.
      if (coBorrowerToken) {
        await submitCoBorrower(coBorrowerToken, common);
        setStep(5);
        return;
      }

      const res = await createCreditApplication({
        ...common,
        vehicleId,
        wantsZeroDown: zeroDown,
        employment: 'business',
        downPayment: down,
      });
      setReference(res.reference);
      if (res.coBorrower?.required) setInvite(res.coBorrower);
      setStep(5);
    });

  /* ------------------------------ done ------------------------------ */
  if (step === 5) {
    /**
     * The second borrower has nothing to be given a reference for — they
     * joined somebody else's request. What they need is the one fact
     * about what happens next, which is the same fact the first borrower
     * is waiting on.
     */
    if (coBorrowerToken) {
      return (
        <div className="card mt-6 p-6 text-center sm:p-8">
          <p className="text-lg font-bold text-ink">{t.credit.gate.coDoneTitle}</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-600">
            {t.credit.gate.coDoneBody}
          </p>
        </div>
      );
    }

    return (
      <div className="card mt-6 p-6 text-center sm:p-8">
        <p className="text-lg font-bold text-ink">{t.credit.gate.doneTitle}</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-600">
          {invite ? t.credit.gate.doneBodyCo : t.credit.gate.doneBody}
        </p>
        {reference && (
          <p className="mt-4 inline-block rounded-lg bg-brand-tint px-4 py-2 text-sm font-semibold text-brand-ink">
            {t.credit.gate.reference(reference)}
          </p>
        )}

        {/* The house rule, said with the buyer's own figure in it. The
            link is the whole of what is being asked of them: one person
            to open it and walk the same three checks. */}
        {invite?.token && <CoBorrowerLink invite={invite} />}
      </div>
    );
  }

  /* ------------------------- turned away ---------------------------- */
  if (blocked) {
    const gate = screening!.cib.state === 'fail' ? screening!.cib : screening!.score;
    return (
      <div className="card mt-6 p-6 sm:p-8">
        <Verdict state="fail" message={gate.message} />
        <p className="mt-4 text-sm leading-relaxed text-gray-600">{t.credit.gate.failHelp}</p>
        {callPhone && (
          <a href={telHref(phone) ?? undefined} className="btn-primary mt-4 w-full sm:w-auto">
            {t.credit.gate.callUs} — {callPhone}
          </a>
        )}
      </div>
    );
  }

  /* --------------------------- the walk ----------------------------- */
  return (
    <div className="mt-6">
      {/* Four doors, and which one you are at. */}
      <div className="mb-5">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-1.5 flex-1 rounded-full transition ${
                n < step ? 'bg-brand' : n === step ? 'bg-brand/50' : 'bg-line'
              }`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs font-medium text-gray-500">
          {step} / 4 ·{' '}
          {
            [
              t.credit.gate.s1Title,
              t.credit.gate.s2Title,
              t.credit.gate.s3Title,
              t.credit.gate.s4Title,
            ][step - 1]
          }
        </p>
      </div>

      {/*
        What the gate just behind you said, carried forward.
        It matters most in the one case it was written for: somebody whose
        reference does show an arrear, but a phone one. Without this they
        reach the next window knowing a bad line was found and not knowing
        why they are still here.
      */}
      {step > 2 && screening?.cib.state === 'pass' && (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-800">
          ✓ {screening.cib.message}
        </p>
      )}
      {step > 3 && screening?.score.state === 'pass' && (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-800">
          ✓ {screening.score.message}
        </p>
      )}
      {step > 2 && screening?.cib.state === 'review' && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-800">
          {screening.cib.message}
        </p>
      )}

      <div className="card p-5 sm:p-6">
        {step === 1 && (
          <>
            <h2 className="text-lg font-bold text-ink">{t.credit.gate.s1Title}</h2>
            <p className="mt-1 text-sm text-gray-600">{t.credit.gate.s1Hint}</p>
            <div className="mt-5 space-y-4">
              <div>
                <label className="label" htmlFor="cg-name">
                  {t.credit.gate.name}
                </label>
                <input
                  id="cg-name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t.credit.gate.namePlaceholder}
                  autoComplete="name"
                />
              </div>
              <div>
                <label className="label" htmlFor="cg-phone">
                  {t.credit.gate.phone}
                </label>
                <input
                  id="cg-phone"
                  className="input"
                  type="tel"
                  inputMode="tel"
                  value={tel}
                  onChange={(e) => setTel(e.target.value)}
                  placeholder={t.credit.gate.phonePlaceholder}
                  autoComplete="tel"
                />
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-brand-tint p-3.5">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line text-brand focus:ring-2 focus:ring-brand/30"
                />
                <span className="text-xs leading-relaxed text-brand-ink">
                  {t.credit.gate.consent}
                </span>
              </label>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-lg font-bold text-ink">{t.credit.gate.s2Title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-600">{t.credit.gate.s2Hint}</p>
            <div className="mt-5">
              <FilePick
                id="cg-cib"
                file={cibFile}
                onPick={setCibFile}
                accept="application/pdf"
                disabled={busy}
              />
            </div>
            <Verdict state={screening?.cib.state ?? ''} message={screening?.cib.message ?? ''} />
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-lg font-bold text-ink">{t.credit.gate.s3Title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-600">{t.credit.gate.s3Hint}</p>
            <div className="mt-5 space-y-4">
              <FilePick
                id="cg-score"
                file={scoreFile}
                onPick={setScoreFile}
                accept="application/pdf"
                disabled={busy}
              />
              <div>
                <label className="label" htmlFor="cg-score-n">
                  {t.credit.gate.scoreTyped}
                </label>
                <input
                  id="cg-score-n"
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1000}
                  value={typedScore}
                  onChange={(e) => setTypedScore(e.target.value)}
                  placeholder="450"
                />
                <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
                  {t.credit.gate.scoreTypedHint}
                </p>
              </div>
            </div>
            <Verdict
              state={screening?.score.state ?? ''}
              message={screening?.score.message ?? ''}
            />
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-lg font-bold text-ink">{t.credit.gate.s4Title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-600">{t.credit.gate.s4Hint}</p>
            <div className="mt-5 space-y-4">
              <div>
                <label className="label" htmlFor="cg-sector">
                  {t.credit.gate.sector}
                </label>
                <select
                  id="cg-sector"
                  className="input"
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                >
                  <option value="">{t.credit.gate.sectorNone}</option>
                  {SECTORS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="cg-activity">
                  {t.credit.gate.activity}
                </label>
                <textarea
                  id="cg-activity"
                  className="input min-h-[110px] resize-y"
                  value={activity}
                  onChange={(e) => setActivity(e.target.value)}
                  placeholder={t.credit.gate.activityPlaceholder}
                />
                <p className="mt-1.5 text-xs leading-relaxed text-gray-500">
                  {t.credit.gate.activityHint}
                </p>
                {/* The same answer, spoken — this is the one box nobody
                    wants to type on a phone. */}
                {voice ? (
                  <div className="mt-3">
                    <VoiceInterview
                      onAccept={(text) => {
                        setActivity(text);
                        setVoice(false);
                      }}
                      onClose={() => setVoice(false)}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn-outline mt-3 w-full sm:w-auto"
                    onClick={() => setVoice(true)}
                  >
                    {t.credit.gate.voiceOpen}
                  </button>
                )}
              </div>
              <div>
                <label className="label" htmlFor="cg-income">
                  Сарын ойролцоо орлого (₮)
                </label>
                <MoneyInput
                  id="cg-income"
                  value={income}
                  onChange={setIncome}
                  placeholder="2 500 000"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="cg-tenure">
                    {t.credit.gate.tenure}
                  </label>
                  <input
                    id="cg-tenure"
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={tenure}
                    onChange={(e) => setTenure(e.target.value)}
                    placeholder="24"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="cg-term">
                    {t.credit.gate.term}
                  </label>
                  <select
                    id="cg-term"
                    className="input"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                  >
                    <option value="">{t.credit.gate.termNone}</option>
                    {[12, 18, 24, 36, 48, 60].map((n) => (
                      <option key={n} value={n}>
                        {t.credit.gate.months(n)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="cg-debt">
                  {t.credit.gate.debt}
                </label>
                <MoneyInput id="cg-debt" value={debt} onChange={setDebt} placeholder="0" />
                <p className="mt-1.5 text-xs text-gray-500">{t.credit.gate.debtHint}</p>
              </div>
              <div>
                <p className="label">{t.credit.gate.statement}</p>
                <MultiFilePick
                  id="cg-statement"
                  files={statementFiles}
                  onChange={setStatementFiles}
                  accept=".pdf,image/*"
                  hint={t.credit.gate.statementHint}
                  disabled={busy}
                />
                {busy && progress > 0 && progress < 100 && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    <div
                      className="h-full bg-brand transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        {busy && (step === 2 || step === 3) && (
          <p className="mt-4 text-sm text-gray-500">{t.credit.gate.checking}</p>
        )}

        <div className="mt-6 flex items-center gap-3">
          {step === 1 && (
            <button type="button" onClick={submitStep1} disabled={busy} className="btn-primary flex-1">
              {busy ? '…' : t.credit.gate.next}
            </button>
          )}
          {step === 2 && (
            <button type="button" onClick={submitCib} disabled={busy} className="btn-primary flex-1">
              {busy ? '…' : t.credit.gate.check}
            </button>
          )}
          {step === 3 && (
            <button type="button" onClick={submitScore} disabled={busy} className="btn-primary flex-1">
              {busy ? '…' : t.credit.gate.check}
            </button>
          )}
          {step === 4 && (
            <button type="button" onClick={submitFinal} disabled={busy} className="btn-primary flex-1">
              {busy ? t.credit.gate.sending : t.credit.gate.submit}
            </button>
          )}
        </div>
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed text-gray-500">
        {t.credit.gate.privacy}
      </p>
      <p className="sr-only">{vehicleName}</p>
    </div>
  );
}

/**
 * The invitation to pass on.
 *
 * Shown rather than sent: the showroom has no way to text a stranger, and
 * the person being asked to co-sign should hear it from the buyer, not
 * from us. Built from the address bar so it is right on every environment
 * this runs in — localhost, a preview, the live site — without a setting
 * anybody has to remember to change.
 */
function CoBorrowerLink({ invite }: { invite: CoBorrowerInvite }) {
  const [copied, setCopied] = useState(false);
  const url =
    typeof window === 'undefined'
      ? ''
      : `${window.location.origin}/credit/coborrower/${invite.token}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // A browser that refuses the clipboard still shows the address
      // below, which is the part that matters.
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-brand-soft bg-brand-tint p-4 text-left sm:p-5">
      <p className="text-sm font-bold text-brand-ink">{t.credit.gate.coNeedTitle}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-gray-700">
        {t.credit.gate.coNeedBody(invite.downPercent ?? 0, invite.floor ?? 0)}
      </p>

      <p className="mt-4 break-all rounded-lg border border-line bg-white px-3 py-2.5 text-xs text-gray-700">
        {url}
      </p>

      <button type="button" onClick={copy} className="btn-primary mt-3 w-full">
        {copied ? t.credit.gate.coCopied : t.credit.gate.coCopy}
      </button>

      <p className="mt-2.5 text-xs leading-relaxed text-gray-600">{t.credit.gate.coNeedHint}</p>
    </div>
  );
}
