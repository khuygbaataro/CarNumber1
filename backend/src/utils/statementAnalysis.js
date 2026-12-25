/**
 * What a statement actually says about somebody's income.
 *
 * The showroom's rule is that the code does the arithmetic and the model
 * only ever sorts rows into bins. That split is kept strictly here: every
 * figure below is a sum of parsed rows, and the only thing a model is
 * allowed to influence is which bin a row fell into.
 *
 * The bins that matter, and why:
 *
 *   salary     — a wage, the steadiest thing an economist can lend against
 *   loan_out   — money the person BORROWED. It arrives as a credit and is
 *                not income; counting it would turn a borrower into an
 *                earner. On the statement this was read against, this was
 *                24 million across 49 rows — a third of all credits.
 *   loan_pay   — repayments going out, which are debt the form may not
 *                have declared
 *   fee        — the bank's own charges, noise at this scale
 *   own        — the person moving their own money between accounts
 *   other      — a real credit nobody has explained yet
 *
 * "other" is not a failure. It is the list the economist is meant to look
 * at, and it is reported as its own figure rather than folded into income,
 * because the difference between earning three million and being unable to
 * say where three million came from is the whole question.
 */

const RULES = [
  [/цалин|tsalin|tsalind/i, 'salary'],
  [/зээл\s*олг|зээлийн\s*олголт|зээл\s*авав/i, 'loan_out'],
  [/зээл(ийн)?\s*төлб|зээл\s*төлө|хүү\s*төлө/i, 'loan_pay'],
  [/хураамж|шимтгэл|үйлчилгээний\s*хөлс/i, 'fee'],
  [/буцаалт|буцаав/i, 'refund'],
];

/**
 * The bin a row falls into on the strength of its own description.
 *
 * Returns null when nothing matches, which is the signal to ask a model —
 * never a guess. `holder` lets a person's own name be recognised as their
 * own transfer, which is the single most common unexplained credit.
 */
const classifyNote = (note, holder = '') => {
  const s = String(note || '');
  if (!s.trim()) return null;
  for (const [re, bin] of RULES) if (re.test(s)) return bin;

  const names = String(holder)
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4);
  for (const n of names) {
    if (new RegExp(n, 'i').test(s)) return 'own';
  }
  return null;
};

const BINS = ['salary', 'loan_out', 'loan_pay', 'fee', 'refund', 'own', 'other'];

const months = (from, to) => {
  if (!from || !to) return 0;
  const days = (to.getTime() - from.getTime()) / 86400000;
  return days > 0 ? days / 30.44 : 0;
};

/**
 * Sum one parsed statement.
 *
 * `bins` optionally maps a normalised description to a bin, which is where
 * a model's answer enters. Anything it does not cover stays "other".
 */
const summarise = (parsed, { holder = '', bins = {} } = {}) => {
  const rows = parsed?.rows || [];
  const credit = { total: 0 };
  const debit = { total: 0 };
  for (const b of BINS) {
    credit[b] = 0;
    debit[b] = 0;
  }

  /** The biggest credits nobody has explained — what to ask about first. */
  const unexplained = [];

  for (const r of rows) {
    /**
     * The economist first. A rule that reads a description well enough
     * most of the time is still only a rule, and when somebody who knows
     * the file says a transfer is wages, that is the answer — otherwise
     * the correction would be silently overruled by the thing it was
     * correcting.
     */
    const bin = bins[normalise(r.note)] || classifyNote(r.note, holder) || 'other';
    const side = r.amount >= 0 ? credit : debit;
    const value = Math.abs(r.amount);
    side.total += value;
    side[bin] += value;
    if (r.amount > 0 && bin === 'other') {
      unexplained.push({ date: r.date, amount: r.amount, note: r.note });
    }
  }

  unexplained.sort((a, b) => b.amount - a.amount);

  const span = months(parsed?.from, parsed?.to);

  /**
   * Income, as the showroom defined it: what came in, less what was
   * borrowed, moved from the person's own pocket, or handed back.
   */
  const earned = credit.salary + credit.other;

  return {
    from: parsed?.from || null,
    to: parsed?.to || null,
    months: span ? Number(span.toFixed(1)) : 0,
    rowCount: rows.length,
    credit,
    debit,
    salaryMonthly: span ? Math.round(credit.salary / span) : 0,
    earnedMonthly: span ? Math.round(earned / span) : 0,
    loanPaymentMonthly: span ? Math.round(debit.loan_pay / span) : 0,
    unexplained: unexplained.slice(0, 15),
    unexplainedCount: unexplained.length,
    /** The bank's own totals, so a bad parse shows up instead of hiding. */
    tallies:
      parsed?.statedCredit == null
        ? null
        : {
            credit: parsed.statedCredit,
            debit: parsed.statedDebit,
            agrees:
              Math.abs(credit.total - parsed.statedCredit) < 1 &&
              Math.abs(debit.total - parsed.statedDebit) < 1,
          },
  };
};

/** Descriptions differ only by reference numbers; those are not meaning. */
const normalise = (note) =>
  String(note || '')
    .replace(/\d{6,}/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

module.exports = { summarise, classifyNote, normalise, BINS };
