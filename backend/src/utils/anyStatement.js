/**
 * Reading a bank statement without knowing the bank.
 *
 * The showroom is given statements from whichever bank the buyer uses,
 * and we have a sample of one. Guessing at the others' layouts was ruled
 * out — a column read in the wrong place is worse than no reading at all.
 *
 * So this reads only what every statement agrees on: a date, some money
 * with two decimal places, and a description. It never decides which
 * column is a debit and which a credit. Instead it takes the running
 * balance — the last figure on the line, on every statement that carries
 * one — and lets the movement follow from the arithmetic:
 *
 *     amount = closing balance - opening balance
 *
 * That is also the check. Each line prints its own movement, and if our
 * subtraction does not match what the bank printed there, the columns are
 * not where we think and the whole reading is refused. Nothing is
 * reported unless the statement has confirmed it against itself.
 */

/** Dates, in the orders Mongolian banks print them. */
const DATES = [
  /\b(20\d\d)[./-](\d{1,2})[./-](\d{1,2})\b/,
  /\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/,
];

/**
 * Money. The two decimal places are the whole point: they are what tells
 * a sum from an account number, a branch code or a row number.
 */
const MONEY = /-?\d{1,3}(?:,\d{3})*\.\d{2}|-?\d+\.\d{2}/g;

const toNumber = (s) => Number(String(s).replace(/,/g, ''));

/** Every date in the text, in the order they appear. */
const findDates = (text) => {
  const out = [];
  for (const re of DATES) {
    const g = new RegExp(re.source, 'g');
    let m;
    while ((m = g.exec(text))) {
      const [y, mo, d] = re === DATES[0] ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
      const dt = new Date(Date.UTC(+y, +mo - 1, +d));
      if (!Number.isNaN(dt.getTime()) && +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) {
        out.push({ at: m.index, end: m.index + m[0].length, date: dt });
      }
    }
    if (out.length) break;
  }
  return out.sort((a, b) => a.at - b.at);
};

/**
 * One transaction, read from the text between its date and the next.
 *
 * The statement does not arrive as lines. A PDF of eighteen pages comes
 * out of extraction as eighteen very long strings, so there is no line to
 * split on — a row runs from its own date to the next one.
 */
const readChunk = (chunk, date) => {
  const nums = [];
  const g = new RegExp(MONEY.source, 'g');
  let m;
  while ((m = g.exec(chunk))) nums.push({ value: toNumber(m[0]), end: m.index + m[0].length });
  if (nums.length < 2) return null;

  const closing = nums[nums.length - 1].value;
  const stated = Math.abs(nums[nums.length - 2].value);
  const opening = nums.length >= 3 ? nums[0].value : null;

  // Everything past the closing balance is the description, less the row
  // number of the line that follows, which the run has swept up with it.
  const note = chunk
    .slice(nums[nums.length - 1].end)
    .replace(/\s+\d{1,6}\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { date, closing, stated, opening, note };
};

/**
 * @param {string} text  The statement, as text.
 * @param {object} [opts]
 * @param {number} [opts.minRows=8]   Fewer rows than this is not a statement.
 * @param {number} [opts.agreement=0.9]  How much of it must check out.
 */
const parseAnyStatement = (text, opts = {}) => {
  const minRows = opts.minRows ?? 8;
  const needed = opts.agreement ?? 0.9;

  const body = String(text || '');
  const marks = findDates(body);
  const seen = [];
  for (let i = 0; i < marks.length; i += 1) {
    const to = i + 1 < marks.length ? marks[i + 1].at : body.length;
    const row = readChunk(body.slice(marks[i].end, to), marks[i].date);
    if (row) seen.push(row);
  }
  if (seen.length < minRows) return { ok: false, reason: 'no-rows' };

  const rows = [];
  let checked = 0;
  let agreed = 0;
  let previous = null;

  for (const row of seen) {
    const opening = row.opening !== null ? row.opening : previous;
    previous = row.closing;
    if (opening === null) continue;

    const amount = Number((row.closing - opening).toFixed(2));

    /**
     * The line's own figure, against our subtraction. A page break or a
     * carried-forward line can put a gap between two rows, so a
     * disagreement is counted, not fatal — but enough of them and the
     * reading is refused below.
     */
    checked += 1;
    if (Math.abs(Math.abs(amount) - row.stated) < 0.02) {
      agreed += 1;
      rows.push({ date: row.date, amount, balance: row.closing, note: row.note });
    }
  }

  if (!checked || agreed / checked < needed) {
    return { ok: false, reason: 'does-not-check-out', agreed, checked };
  }
  if (rows.length < minRows) return { ok: false, reason: 'no-rows' };

  const dates = rows.map((r) => r.date).sort((a, b) => a - b);
  return {
    ok: true,
    generic: true,
    from: dates[0],
    to: dates[dates.length - 1],
    iban: '',
    rows: rows.map((r, i) => ({ n: i + 1, date: r.date, amount: r.amount, balance: r.balance, note: r.note })),
    /**
     * No totals are claimed. The bank prints its own at the foot of the
     * page in a layout we are not reading, and a total we invented would
     * agree with our own sum by construction and prove nothing.
     */
    statedCredit: 0,
    statedDebit: 0,
    agreement: agreed / checked,
  };
};

module.exports = { parseAnyStatement, readChunk, findDates };
