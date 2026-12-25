import { AnalysisState, CreditStatus, Employment } from '@/types';
import { t } from '@/lib/labels';

/**
 * Shared vocabulary for the credit screens.
 *
 * Both admin pages render the same seven statuses, and having them resolve
 * the labels and colours from one place is what stops the list and the
 * detail page quietly disagreeing about what "хуралд орсон" looks like.
 */

/**
 * What the economist can set a file to, and nothing more.
 *
 * Seven stages were a workflow nobody runs. The showroom's actual question
 * has two answers — this person can take a loan, or they cannot — and the
 * economist reaches one of them on the phone, not by moving a file through
 * committee. Fewer steps is the point ("хэтэрхий олон дамжлага байна").
 *
 * The older stages stay valid in the database, so files already filed
 * under them still open; they are simply no longer offered.
 */
export const CREDIT_STATUSES: CreditStatus[] = ['new', 'approved', 'declined'];

export const creditStatusLabel = (status: CreditStatus): string =>
  ({
    coborrower_waiting: t.admin.credit.statusCoWaiting,
    new: t.admin.credit.statusNew,
    reviewing: t.admin.credit.statusReviewing,
    needs_documents: t.admin.credit.statusNeedsDocuments,
    in_committee: t.admin.credit.statusInCommittee,
    approved: t.admin.credit.statusApproved,
    declined: t.admin.credit.statusDeclined,
    contracted: t.admin.credit.statusContracted,
  })[status] ?? status;

/**
 * Tailwind classes per status. Approved and contracted are the only green
 * ones, declined the only red: an economist scanning the list should be
 * able to find a decision without reading.
 */
export const creditStatusClass = (status: CreditStatus): string =>
  ({
    // Waiting on somebody outside the building. Amber, like the other
    // state where the file cannot move until a person sends something.
    coborrower_waiting: 'bg-amber-100 text-amber-800',
    new: 'bg-brand-soft text-brand-ink',
    reviewing: 'bg-blue-100 text-blue-800',
    needs_documents: 'bg-amber-100 text-amber-800',
    in_committee: 'bg-violet-100 text-violet-800',
    approved: 'bg-emerald-100 text-emerald-800',
    declined: 'bg-red-100 text-red-800',
    contracted: 'bg-emerald-600 text-white',
  })[status] ?? 'bg-gray-100 text-gray-700';

export const analysisLabel = (state: AnalysisState): string =>
  ({
    pending: t.admin.credit.analysisPending,
    running: t.admin.credit.analysisRunning,
    done: t.admin.credit.analysisDone,
    failed: t.admin.credit.analysisFailed,
    manual: t.admin.credit.analysisManual,
  })[state] ?? state;

export const employmentLabel = (employment: Employment): string =>
  ({
    salaried: t.credit.employmentSalaried,
    public: t.credit.employmentPublic,
    business: t.credit.employmentBusiness,
    freelance: t.credit.employmentFreelance,
    pension: t.credit.employmentPension,
    other: t.credit.employmentOther,
  })[employment] ?? employment;

/** Tugrik, grouped, no decimals. Amounts here are always whole. */
export const money = (n: number): string =>
  `${Math.round(n || 0)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}₮`;

export const shortDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}`;
};

export const fileSize = (bytes: number): string => {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
};
