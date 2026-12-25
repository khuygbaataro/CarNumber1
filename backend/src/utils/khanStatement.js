/**
 * Reading a Khan Bank deposit statement.
 *
 * This is deliberately a parser and not a model. The showroom's own rule
 * is "Дүн, харьцаа, урьдчилгааг AI биш, код бодно", and a statement is the
 * place that matters most: a thousand rows summed by something that might
 * paraphrase is not a figure anybody should lend against. The layout is
 * fixed, so the arithmetic is exact, free and repeatable.
 *
 * The format, taken from a real statement rather than guessed:
 *
 *   №  огноо       цаг    салбар  эхний үлдэгдэл  гүйлгээ      эцсийн
 *   5  2026/04/01  17:45  5916    1,000.00        50,000.00    51,000.00  itgld  1234567890
 *
 * One signed amount column, not two: a debit is written negative. The
 * description and the other party's account follow, either or both of
 * which may be absent.
 */

/** Columns are separated by runs of whitespace that pdf extraction keeps. */
const ROW = new RegExp(
  [
    '(\\d{1,6})\\s+', // №
    '(20\\d\\d/\\d\\d/\\d\\d)\\s+', // date
    '(\\d\\d:\\d\\d)\\s+', // time
    '(\\d{3,6})\\s+', // branch
    '(-?[\\d,]+\\.\\d\\d)\\s+', // opening balance
    '(-?[\\d,]+\\.\\d\\d)\\s+', // the movement, signed
    '(-?[\\d,]+\\.\\d\\d)', // closing balance
    '([^\\n]*?)', // description, lazily
    // The row ends at the next row, at the end, at the bank's total — or
    // at a line break, because the last row on every page is followed by
    // the footer rather than by another row. Missing those cost one
    // transaction a page, and seventeen pages of them cost 140,000₮ of
    // income that the buyer actually had.
    '(?=\\s+\\d{1,6}\\s+20\\d\\d/\\d\\d/\\d\\d\\s|\\n|\\s*$|\\s+Нийт дүн)',
  ].join(''),
  'g'
);

const PERIOD = /Интервал:\s*(20\d\d\/\d\d\/\d\d)\s*-\s*(20\d\d\/\d\d\/\d\d)/;
const IBAN = /IBAN\s*no:\s*([A-Z]{2}[\dA-Z]{10,30})/i;
const TOTALS = /Нийт дүн:\s*(-?[\d,]+\.\d\d)\s+(-?[\d,]+\.\d\d)/;

const num = (s) => Number(String(s).replace(/,/g, ''));

const ymd = (s) => {
  const [y, m, d] = s.split('/').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/**
 * Whether this text is a Khan statement at all.
 *
 * Checked before parsing so another bank's layout is reported as
 * unrecognised rather than silently producing a total of zero.
 */
const looksLikeKhan = (text) =>
  /Депозит дансны/.test(text) && PERIOD.test(text) && /Гүйлгээний\s+утга/.test(text);

/**
 * Pull the rows out. Never throws; an unreadable statement comes back as
 * `{ ok: false }` and the economist reads the PDF themselves.
 */
const parseKhanStatement = (text) => {
  const src = String(text || '');
  if (!looksLikeKhan(src)) return { ok: false, reason: 'not-khan' };

  const period = PERIOD.exec(src);
  const rows = [];
  let m;
  ROW.lastIndex = 0;
  while ((m = ROW.exec(src)) !== null) {
    const amount = num(m[6]);
    if (!Number.isFinite(amount)) continue;
    rows.push({
      n: Number(m[1]),
      date: ymd(m[2]),
      amount,
      balance: num(m[7]),
      note: m[8].replace(/\s+/g, ' ').trim(),
    });
  }
  if (!rows.length) return { ok: false, reason: 'no-rows' };

  const stated = TOTALS.exec(src);

  return {
    ok: true,
    from: period ? ymd(period[1]) : null,
    to: period ? ymd(period[2]) : null,
    iban: (IBAN.exec(src) || [])[1] || '',
    rows,
    /**
     * The bank's own totals, kept so the parse can be checked against the
     * document rather than trusted. A statement whose rows do not add up
     * to what the bank printed has been parsed wrong, and saying so is
     * better than quietly reporting a smaller income.
     */
    statedCredit: stated ? num(stated[1]) : null,
    statedDebit: stated ? Math.abs(num(stated[2])) : null,
  };
};

module.exports = { parseKhanStatement, looksLikeKhan };
