'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  createCreditApplication,
  getUploadSignature,
  uploadCreditFile,
  CreditDocumentRef,
} from '@/lib/api';
import { telHref, primaryPhone } from '@/lib/contact';
import { t } from '@/lib/labels';
import { Employment } from '@/types';

/**
 * The credit pre-qualification form: four steps, one screen each.
 *
 * Four steps rather than one long page because this is filled in on a phone,
 * standing in the showroom or sitting at home, and because the questions
 * fall into four honest groups — who you are, what you earn, what you can
 * show for it, and a last look before it goes. A buyer who abandons at step
 * three has still answered one and two, and the step they stopped on tells
 * the showroom something.
 *
 * What this component does not do: work anything out. It collects, it
 * uploads, it posts. No down payment is calculated here and none is shown.
 * Every figure a customer is eventually told comes from the economist.
 */

const STEPS = 4;

/** Digits with spaces between thousands, which is how tugrik is read here. */
const groupDigits = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

const toNumber = (formatted: string) => Number(formatted.replace(/\D/g, '')) || 0;

/** Banks with a statement parser, plus a way out for everyone else. */
const BANKS = ['Хаан банк', 'Голомт банк', 'Хас банк', 'ТДБ', 'Төрийн банк'];

const EMPLOYMENTS: { value: Employment; label: string }[] = [
  { value: 'salaried', label: t.credit.employmentSalaried },
  { value: 'public', label: t.credit.employmentPublic },
  { value: 'business', label: t.credit.employmentBusiness },
  { value: 'freelance', label: t.credit.employmentFreelance },
  { value: 'pension', label: t.credit.employmentPension },
  { value: 'other', label: t.credit.employmentOther },
];

const MAX_MB = 15;
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'];

type FileSlot = {
  file: File | null;
  publicId: string;
  progress: number;
  state: 'idle' | 'uploading' | 'done' | 'error';
  error: string;
};

const emptySlot = (): FileSlot => ({
  file: null,
  publicId: '',
  progress: 0,
  state: 'idle',
  error: '',
});

export default function CreditForm({
  vehicleId,
  vehicleName,
  termOptions,
  zeroDown,
  phone,
}: {
  vehicleId: string;
  vehicleName: string;
  termOptions: number[];
  zeroDown: boolean;
  phone: string;
}) {
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState('');

  // step 1
  const [name, setName] = useState('');
  const [tel, setTel] = useState('');
  const [consent, setConsent] = useState(false);

  // step 2
  const [employment, setEmployment] = useState<Employment>('salaried');
  const [tenure, setTenure] = useState('');
  const [income, setIncome] = useState('');
  const [debt, setDebt] = useState('');
  const [term, setTerm] = useState(String(termOptions[termOptions.length - 1] ?? 36));

  // step 3
  const [statement, setStatement] = useState<FileSlot>(emptySlot);
  const [bank, setBank] = useState(BANKS[0]);
  const [score, setScore] = useState<FileSlot>(emptySlot);
  const [scoreValue, setScoreValue] = useState('');

  /**
   * Picks a file and sends it to Cloudinary on the spot.
   *
   * Uploading as soon as it is chosen, rather than all at once at the end,
   * is deliberate: a statement takes a while on a phone connection, and
   * doing it during step three means step four is instant. It also means a
   * file that will be rejected is rejected while the buyer is still looking
   * at the field it came from.
   */
  const pickFile = async (
    kind: 'statement' | 'score',
    file: File | null,
    set: (slot: FileSlot) => void
  ) => {
    if (!file) return;
    if (!ALLOWED.includes(file.type)) {
      set({ ...emptySlot(), error: t.credit.fileWrongType, state: 'error' });
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      set({ ...emptySlot(), error: t.credit.fileTooBig(MAX_MB), state: 'error' });
      return;
    }

    set({ file, publicId: '', progress: 0, state: 'uploading', error: '' });
    try {
      const sig = await getUploadSignature(kind, file.name);
      await uploadCreditFile(sig, file, (p) =>
        set({ file, publicId: '', progress: p, state: 'uploading', error: '' })
      );
      set({ file, publicId: sig.publicId, progress: 100, state: 'done', error: '' });
    } catch (err) {
      set({
        ...emptySlot(),
        state: 'error',
        error: err instanceof Error ? err.message : t.credit.error,
      });
    }
  };

  const validate = (target: number): string => {
    if (target > 1) {
      if (name.trim().length < 2) return t.credit.required;
      if (tel.replace(/\D/g, '').length < 6) return t.credit.required;
      if (!consent) return t.credit.consentRequired;
    }
    if (target > 2) {
      if (toNumber(income) <= 0) return t.credit.required;
      if (!tenure.trim()) return t.credit.required;
    }
    if (target > 3) {
      if (statement.state !== 'done') return t.credit.statementRequired;
    }
    return '';
  };

  const goTo = (target: number) => {
    if (target > step) {
      const problem = validate(target);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setError('');
    setStep(target);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async () => {
    const problem = validate(4);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setSending(true);
    try {
      const documents: CreditDocumentRef[] = [];
      if (statement.publicId) {
        documents.push({
          kind: 'statement',
          publicId: statement.publicId,
          bank,
          originalName: statement.file?.name,
        });
      }
      if (score.publicId) {
        documents.push({
          kind: 'score',
          publicId: score.publicId,
          originalName: score.file?.name,
        });
      }

      const result = await createCreditApplication({
        vehicleId,
        name: name.trim(),
        phone: tel.trim(),
        // The wording they actually agreed to travels with the answer, so
        // the record says what was on screen rather than what the current
        // build happens to say.
        consent: { given: true, text: t.credit.consentText },
        wantsZeroDown: zeroDown,
        employment,
        tenureMonths: toNumber(tenure),
        monthlyIncome: toNumber(income),
        monthlyDebt: toNumber(debt),
        termMonths: Number(term) || 0,
        creditScore: scoreValue.trim() ? toNumber(scoreValue) : null,
        documents,
      });
      setReference(result.reference);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.credit.error);
    } finally {
      setSending(false);
    }
  };

  // --- done ---
  if (reference) {
    return (
      <div className="card mt-6 p-6 text-center sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-tint text-2xl text-brand-text">
          ✓
        </span>
        <h2 className="mt-4 text-xl font-bold text-ink">{t.credit.doneTitle}</h2>
        <p className="mt-2 inline-block rounded-xl bg-brand-tint px-4 py-2 font-bold tracking-wide text-brand-ink">
          {t.credit.doneRef(reference)}
        </p>
        <p className="mt-4 text-sm leading-relaxed text-gray-600">{t.credit.doneBody}</p>
        <p className="mt-3 text-xs leading-relaxed text-gray-500">{t.credit.disclaimer}</p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {phone && (
            <a href={telHref(phone) ?? undefined} className="btn-primary">
              {t.cta.call} — {primaryPhone(phone)}
            </a>
          )}
          <Link href="/vehicles" className="btn-outline">
            {t.cta.browse}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6">
      {/* Where they are, in a bar and in words. The bar alone reads as
          decoration; the words alone give no sense of how much is left. */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
          <span>{t.credit.stepOf(step, STEPS)}</span>
          <span className="text-brand-text">
            {[t.credit.step1, t.credit.step2, t.credit.step3, t.credit.step4][step - 1]}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full bg-brand transition-all duration-300"
            style={{ width: `${(step / STEPS) * 100}%` }}
          />
        </div>
      </div>

      <div className="card p-5 sm:p-7">
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="label">{t.credit.name}</label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
            <div>
              <label className="label">{t.credit.phone}</label>
              <input
                className="input"
                value={tel}
                onChange={(e) => setTel(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
              />
            </div>

            <p className="text-xs text-gray-500">{t.credit.noRegistryNote}</p>

            {/* The consent text is on screen in full, not behind a link.
                It is four lines; hiding it would only be to make the form
                look shorter than the thing it is asking for. */}
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-brand-soft bg-brand-tint p-4">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line text-brand focus:ring-2 focus:ring-brand/30"
              />
              <span>
                <span className="block text-sm font-bold text-ink">
                  {t.credit.consentLabel}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-gray-600">
                  {t.credit.consentText}
                </span>
              </span>
            </label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="label">{t.credit.employment}</label>
              <select
                className="input"
                value={employment}
                onChange={(e) => setEmployment(e.target.value as Employment)}
              >
                {EMPLOYMENTS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">{t.credit.tenure}</label>
              <div className="flex items-center gap-2">
                <input
                  className="input"
                  value={tenure}
                  onChange={(e) => setTenure(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  inputMode="numeric"
                />
                <span className="shrink-0 text-sm text-gray-500">{t.credit.tenureUnit}</span>
              </div>
            </div>

            <MoneyField
              label={t.credit.income}
              hint={t.credit.incomeHint}
              value={income}
              onChange={setIncome}
            />
            <MoneyField
              label={t.credit.debt}
              hint={t.credit.debtHint}
              value={debt}
              onChange={setDebt}
            />

            <div>
              <label className="label">{t.credit.term}</label>
              <div className="flex flex-wrap gap-2">
                {termOptions.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTerm(String(n))}
                    className={`chip ${String(n) === term ? 'chip-active' : ''}`}
                  >
                    {n} {t.credit.monthsSuffix}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <FileField
              label={t.credit.statement}
              hint={t.credit.statementHint}
              slot={statement}
              onPick={(f) => pickFile('statement', f, setStatement)}
              accept="application/pdf"
            />
            <div>
              <label className="label">{t.credit.bank}</label>
              <select className="input" value={bank} onChange={(e) => setBank(e.target.value)}>
                {BANKS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
                <option value="other">{t.credit.bankOther}</option>
              </select>
            </div>

            <hr className="border-line" />

            <FileField
              label={t.credit.score}
              hint={t.credit.scoreHint}
              slot={score}
              onPick={(f) => pickFile('score', f, setScore)}
              accept="application/pdf,image/*"
            />
            <div>
              <label className="label">{t.credit.scoreValue}</label>
              <input
                className="input"
                value={scoreValue}
                onChange={(e) => setScoreValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                inputMode="numeric"
              />
              <p className="mt-1 text-xs text-gray-500">{t.credit.scoreValueHint}</p>
            </div>

            <p className="rounded-xl bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
              {t.credit.privacyNote}
            </p>
          </div>
        )}

        {step === 4 && (
          <div>
            <p className="text-sm text-gray-600">{t.credit.reviewNote}</p>
            <dl className="mt-4 divide-y divide-line rounded-xl border border-line">
              <Row label={t.admin.credit.vehicle} value={vehicleName} />
              <Row label={t.credit.name} value={name} />
              <Row label={t.credit.phone} value={tel} />
              <Row
                label={t.credit.employment}
                value={EMPLOYMENTS.find((o) => o.value === employment)?.label ?? ''}
              />
              <Row label={t.credit.tenure} value={`${tenure} ${t.credit.tenureUnit}`} />
              <Row label={t.credit.income} value={`${income}₮`} />
              <Row label={t.credit.debt} value={`${debt || '0'}₮`} />
              <Row label={t.credit.term} value={`${term} ${t.credit.monthsSuffix}`} />
              <Row
                label={t.credit.statement}
                value={statement.file?.name ?? '—'}
              />
              <Row label={t.credit.score} value={score.file?.name ?? '—'} />
              {scoreValue && <Row label={t.credit.scoreValue} value={scoreValue} />}
              {zeroDown && (
                <Row label={t.credit.zeroDown} value={t.admin.credit.yes} />
              )}
            </dl>
            <p className="mt-4 text-xs leading-relaxed text-gray-500">
              {t.credit.disclaimer}
            </p>
          </div>
        )}

        {error && <p className="mt-4 text-sm font-medium text-accent">{error}</p>}

        <div className="mt-6 flex items-center gap-3">
          {step > 1 && (
            <button type="button" onClick={() => goTo(step - 1)} className="btn-ghost">
              {t.credit.back}
            </button>
          )}
          <div className="flex-1" />
          {step < STEPS ? (
            <button type="button" onClick={() => goTo(step + 1)} className="btn-primary px-8">
              {t.credit.next}
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={sending}
              className="btn-primary px-8"
            >
              {sending ? t.credit.submitting : t.credit.submit}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** A tugrik amount, grouped as it is typed. */
function MoneyField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="relative">
        <input
          className="input pr-8"
          value={value}
          onChange={(e) => onChange(groupDigits(e.target.value))}
          inputMode="numeric"
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">
          ₮
        </span>
      </div>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

/** One upload, with its own progress and its own failure. */
function FileField({
  label,
  hint,
  slot,
  onPick,
  accept,
}: {
  label: string;
  hint?: string;
  slot: FileSlot;
  onPick: (file: File | null) => void;
  accept: string;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-line bg-gray-50 px-4 py-3.5 transition hover:border-brand">
        <span className="min-w-0 flex-1">
          {slot.file ? (
            <span className="block truncate text-sm font-medium text-ink">
              {slot.file.name}
            </span>
          ) : (
            <span className="block text-sm text-gray-500">{t.credit.pickFile}</span>
          )}
          {slot.state === 'uploading' && (
            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-gray-200">
              <span
                className="block h-full rounded-full bg-brand transition-all"
                style={{ width: `${slot.progress}%` }}
              />
            </span>
          )}
          {slot.state === 'done' && (
            <span className="mt-0.5 block text-xs font-semibold text-emerald-600">
              ✓ {t.credit.uploaded}
            </span>
          )}
          {slot.state === 'uploading' && (
            <span className="mt-0.5 block text-xs text-gray-500">{t.credit.uploading}</span>
          )}
        </span>
        <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-brand-text">
          {slot.file ? t.credit.changeFile : t.credit.pickFile}
        </span>
        <input
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => onPick(e.target.files?.[0] ?? null)}
        />
      </label>
      {slot.error && <p className="mt-1 text-xs font-medium text-accent">{slot.error}</p>}
      {hint && !slot.error && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    // The value never truncates and the label does. On a 375px screen the
    // Mongolian labels are long enough to squeeze "450 000₮" down to
    // "450 …", and a review step that hides the figure being reviewed is
    // worse than one with a label on two lines.
    <div className="flex items-start justify-between gap-3 px-4 py-2.5">
      <dt className="min-w-0 flex-1 text-sm leading-snug text-gray-500">{label}</dt>
      <dd className="shrink-0 text-right text-sm font-semibold text-ink">{value}</dd>
    </div>
  );
}
