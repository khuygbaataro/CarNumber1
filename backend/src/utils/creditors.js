/**
 * Хэн зээл өгсөн бэ — the one question the bureau gate turns on.
 *
 * The showroom's rule, in their words: an overdue or unpaid loan at a real
 * bank stops the file. An overdue phone or cable bill does not, because the
 * line simply gets cut off, so it says nothing about whether the person
 * pays real debts.
 *
 * The rule has a third case the rule-giver did not name, and it matters
 * more than either of the two that were: a creditor nobody recognises. A
 * name we cannot place is NOT quietly filed as a phone bill, and it is not
 * quietly treated as a bank either. It comes back `unknown`, which sends
 * the file to a person. Guessing in either direction decides somebody's
 * loan on a string match.
 */

/** Phone, internet and cable. Cut off when unpaid, so they do not block. */
const TELECOM = [
  // The four the showroom named.
  'юнител', 'unitel',
  'мобиком', 'mobicom',
  'юнивишн', 'univision', 'юнивижн',
  'скаймедиа', 'skymedia', 'скай медиа',
  // Same business, same reasoning — a cut-off line, not a debt.
  'скайтел', 'skytel',
  'жи мобайл', 'g-mobile', 'gmobile', 'жи-мобайл',
  'дид', 'ddish', 'ди диш',
  'мцх', 'мэдээлэл холбооны сүлжээ',
  'супервижн', 'supervision',
];

/** Banks and lenders. Overdue here stops the file. */
const BANKS = [
  'хаан', 'khan', 'khaan',
  'голомт', 'golomt',
  'худалдаа хөгжил', 'худалдаа хөгжлийн', 'ххб', 'tdb', 'trade and development',
  'төрийн банк', 'state bank', 'turiin', 'toriin',
  'хас', 'xacbank', 'xac', 'khas',
  'капитрон', 'capitron',
  'ариг', 'arig',
  'богд', 'bogd',
  'тээвэр хөгжлийн', 'transbank', 'транс банк',
  'үндэсний хөрөнгө оруулалт', 'nibank',
  'м банк', 'mbank',
  'чингис хаан', 'chinggis khaan',
  // Non-bank lenders. Not a phone bill, so by the showroom's own rule they
  // sit on the blocking side rather than the free one.
  'ббсб', 'нэткапитал', 'netcapital',
  'инвескор', 'invescore',
  'лендмн', 'lendmn',
  'стор пэй', 'storepay', 'сторпэй',
  'покет', 'pocket',
  'симпл', 'simple',
  'ард санхүүгийн', 'ard credit',
];

/** Lower-case, strip punctuation, collapse spaces, drop the legal suffix. */
const normalise = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/[«»"'`.,()\-–—]/g, ' ')
    .replace(/\b(ххк|хк|group|групп|банк|bank|ббсб)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * 'telecom' | 'bank' | 'unknown' for one creditor name.
 *
 * Telecom is tried first on purpose: "Мобиком банк" does not exist, but a
 * bureau line can read "Юнител ХХК" with wording that trips a bank word.
 */
const classifyCreditor = (name) => {
  const n = normalise(name);
  if (!n) return 'unknown';
  if (TELECOM.some((t) => n.includes(normalise(t)))) return 'telecom';
  if (BANKS.some((b) => n.includes(normalise(b)))) return 'bank';
  return 'unknown';
};

/**
 * Summarise the bad-classification lines of a bureau reference.
 *
 * Returns what the gate needs and nothing it should not have: whether any
 * blocking creditor appeared, whether every bad line was telecom, and the
 * names that could not be placed.
 */
const summariseBadLoans = (badLoans) => {
  const rows = (Array.isArray(badLoans) ? badLoans : [])
    .map((row) => (typeof row === 'string' ? { creditor: row } : row || {}))
    .filter((row) => String(row.creditor || '').trim());

  const classified = rows.map((row) => ({
    creditor: String(row.creditor).trim(),
    amount: Number.isFinite(Number(row.amount)) ? Number(row.amount) : null,
    kind: classifyCreditor(row.creditor),
  }));

  return {
    rows: classified,
    any: classified.length > 0,
    banks: classified.filter((r) => r.kind === 'bank'),
    telecom: classified.filter((r) => r.kind === 'telecom'),
    unknown: classified.filter((r) => r.kind === 'unknown'),
    /** Every bad line is a phone bill, so nothing here blocks. */
    telecomOnly:
      classified.length > 0 && classified.every((r) => r.kind === 'telecom'),
  };
};

module.exports = { classifyCreditor, summariseBadLoans, TELECOM, BANKS };
