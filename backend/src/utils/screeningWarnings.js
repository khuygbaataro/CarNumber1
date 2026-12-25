/**
 * Things the economist should know before trusting the two documents.
 *
 * None of these refuse anybody. They are the showroom's own instruction —
 * "Анхааруулга: ... мэдүүлээгүй зээлийн төлбөр байгаа" — applied to the
 * pair of papers the gates read: notes beside the evidence, for a person
 * who is about to pick up the phone.
 *
 * The case that prompted this one was real. A buyer's reference was issued
 * in February 2025 and showed every line as хэвийн; their score report was
 * issued in June 2026 and said in its own summary that one loan was
 * overdue. Both documents were genuine and the gate was right to let them
 * through — but an economist reading only the reference would have called
 * that person believing their file was clean.
 */

const DAY = 86400000;

/** How old a reference may be before its silence stops meaning anything. */
const STALE_DAYS = 90;

/** How far the two papers may be apart before they are not one snapshot. */
const GAP_DAYS = 90;

const asDate = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const daysBetween = (a, b) => Math.round(Math.abs(a.getTime() - b.getTime()) / DAY);

const months = (days) => Math.max(1, Math.round(days / 30));

/**
 * Warnings for one screening, newest concern first.
 *
 * `now` is a parameter so the result is a function of its inputs and the
 * tests do not drift as the calendar does.
 */
const screeningWarnings = (screening, now = new Date()) => {
  const out = [];
  if (!screening) return out;

  const cib = screening.cib || {};
  const score = screening.score || {};
  const issued = asDate(cib.issuedAt);
  const asOf = asDate(score.asOf);

  /**
   * The reference says nothing bad, the score report says otherwise.
   *
   * Checked first because it is the one that changes what the economist
   * does, rather than merely how much they trust the paper.
   */
  const badOpen = (cib.loans || []).filter((l) => l && l.bad && !l.closed).length;
  if (Number.isFinite(Number(score.overdueLoans)) && Number(score.overdueLoans) > 0 && badOpen === 0) {
    out.push(
      `Онооны лавлагаа ${Number(score.overdueLoans)} хугацаа хэтэрсэн зээл байна гэж бичсэн ` +
        'атал зээлийн лавлагаан дээр хэвийн бус зээл харагдахгүй байна. Шинэ лавлагаа авахыг зөвлөж байна.'
    );
  }

  if (issued) {
    const age = daysBetween(issued, now);
    if (age > STALE_DAYS) {
      out.push(
        `Зээлийн лавлагаа ${months(age)} сарын өмнөх (${issued.toISOString().slice(0, 10)}). ` +
          'Үүнээс хойш гарсан зээл, хэтрэлт харагдахгүй.'
      );
    }
  }

  if (issued && asOf) {
    const gap = daysBetween(issued, asOf);
    if (gap > GAP_DAYS) {
      out.push(
        `Хоёр лавлагааны огноо ${months(gap)} сар зөрүүтэй ` +
          `(лавлагаа ${issued.toISOString().slice(0, 10)}, оноо ${asOf.toISOString().slice(0, 10)}). ` +
          'Нэг өдрийн байдлаар биш тул зөрүүтэй байж болно.'
      );
    }
  }

  /**
   * A score typed by the buyer is a claim about themselves.
   *
   * It never turns anybody away, and for the same reason it should never
   * quietly become the number an economist works from.
   */
  if (score.declared) {
    out.push('Оноог баримтаас уншиж чадаагүй, үйлчлүүлэгч өөрөө бичсэн. Баталгаажуулах шаардлагатай.');
  }

  return out;
};

module.exports = { screeningWarnings, STALE_DAYS, GAP_DAYS };
