/**
 * The order the showroom actually checks things in.
 *
 * Four gates, run in sequence, stopping at the first one that fails:
 *
 *   1. the credit bureau reference — unpaid or overdue loans in a bad
 *      class stop it here, unless every one of them is phone or telecom
 *      credit, which the office does not count against a car buyer;
 *   2. the rating score — below the showroom's floor it stops;
 *   3. the income — what is left after existing debts has to be
 *      something, or there is nothing to lend against;
 *   4. the car — what it would take with no down payment, and with one.
 *
 * The order matters, and not only for tidiness: steps 3 and 4 are the
 * expensive ones, and a file that fails at step 1 should never have a
 * statement read against sector figures in the first place.
 *
 * Pure, like the arithmetic it calls. It also never reaches a verdict —
 * the last gate ends in figures and a note saying the economist rings the
 * buyer, because that is what happens.
 */

const { calculateDownPayment, isPolicyComplete } = require('./downPayment');
const { summariseBadLoans } = require('./creditors');

/**
 * pending — nobody has supplied what this gate needs yet
 * pass    — it cleared
 * fail    — it did not, and nothing after it was run
 * review  — it got an answer, but one that belongs with a person
 */
const STATES = ['pending', 'pass', 'fail', 'review'];

const step = (key, state, note, extra = {}) => ({ key, state, note, ...extra });

const isNumber = (value) =>
  value !== null &&
  value !== '' &&
  value !== undefined &&
  typeof value !== 'boolean' &&
  Number.isFinite(Number(value));

/**
 * Gate 1 — the credit information bureau.
 *
 * `cib.badLoans` is a list of { creditor, amount } taken off the
 * reference. Who lent the money is the whole question: a bank decides it,
 * a phone company does not. A creditor the list cannot place sends the
 * file to a person rather than guessing it either way.
 *
 * `badLoansTelecomOnly` stays honoured as an override, because an
 * economist who has read the reference themselves outranks a string match.
 */
const cibGate = (cib = {}) => {
  if (!cib.pulled) {
    return step('cib', 'pending', 'Зээлийн мэдээллийн сангийн лавлагаа аваагүй байна.');
  }

  const summary = summariseBadLoans(cib.badLoans);
  const hasBad = cib.hasBadLoans || summary.any;

  if (!hasBad) {
    return step('cib', 'pass', 'Муу ангилалтай зээл байхгүй.');
  }

  // Somebody read the reference and said so. That beats the name list.
  if (cib.badLoansTelecomOnly) {
    return step(
      'cib',
      'pass',
      'Муу ангилалтай зээл байгаа ч зөвхөн гар утас, холбооны зээл тул үргэлжилнэ.',
      { creditors: summary.rows }
    );
  }

  if (summary.banks.length) {
    const names = summary.banks.map((r) => r.creditor).join(', ');
    return step(
      'cib',
      'fail',
      `Төлөгдөөгүй, хугацаа хэтэрсэн муу ангилалтай зээлтэй: ${names}.`,
      { creditors: summary.rows }
    );
  }

  if (summary.unknown.length) {
    const names = summary.unknown.map((r) => r.creditor).join(', ');
    return step(
      'cib',
      'review',
      `Танихгүй зээлдүүлэгч байна: ${names}. Банк мөн эсэхийг эдийн засагч шалгана.`,
      { creditors: summary.rows }
    );
  }

  if (summary.telecomOnly) {
    return step(
      'cib',
      'pass',
      'Муу ангилалтай зээл байгаа ч зөвхөн гар утас, холбооны зээл тул үргэлжилнэ.',
      { creditors: summary.rows }
    );
  }

  // No list to go on, and the two boxes say bad-but-not-telecom. That is
  // an economist's own reading of the reference, not a missing answer, so
  // it stops the file the way they said it should.
  return step(
    'cib',
    'fail',
    'Төлөгдөөгүй, хугацаа хэтэрсэн муу ангилалтай зээлтэй.',
    { creditors: summary.rows }
  );
};

/**
 * Gate 2 — зээлжих зэрэглэлийн оноо.
 *
 * The pulled score, never the buyer's own guess at it. A request where
 * nobody has pulled one waits; it does not pass on the declared figure.
 */
const scoreGate = (score, minScore) => {
  if (!isNumber(score)) {
    return step('score', 'pending', 'Зээлжих зэрэглэлийн оноо аваагүй байна.');
  }
  const value = Number(score);
  if (value < Number(minScore)) {
    return step('score', 'fail', `Оноо ${value} нь шаардлагатай ${minScore}-аас доогуур байна.`, {
      score: value,
    });
  }
  return step('score', 'pass', `Оноо ${value}.`, { score: value });
};

/**
 * Gate 3 — what is left of the income.
 *
 * `verifiedIncome` is the figure read out of the statement and checked
 * against the sector. Until that exists the declared figure is used and
 * said to be declared, so nothing downstream can mistake one for the other.
 */
const incomeGate = ({ verifiedIncome, declaredIncome, declaredDebt, statementDebt, dtiLimit }) => {
  const verified = isNumber(verifiedIncome);
  const income = verified ? Number(verifiedIncome) : Number(declaredIncome);
  if (!isNumber(income) || income <= 0) {
    return step('income', 'pending', 'Орлого тодорхойгүй байна.');
  }
  const debt = Math.max(
    isNumber(declaredDebt) ? Number(declaredDebt) : 0,
    isNumber(statementDebt) ? Number(statementDebt) : 0
  );
  const allowance = income * Number(dtiLimit) - debt;
  const ratioPercent = Math.round((debt / income) * 1000) / 10;

  const detail = { income, debt, allowance: Math.round(allowance), ratioPercent, verified };

  if (allowance <= 0) {
    return step(
      'income',
      'fail',
      `Одоогийн зээлийн төлбөр орлогын ${ratioPercent}%-ийг эзэлж байгаа тул нэмэлт төлбөр гарахгүй.`,
      detail
    );
  }
  return step(
    'income',
    verified ? 'pass' : 'review',
    verified
      ? `Сард ${Math.round(allowance).toLocaleString('en-US')}₮ хүртэл төлөх боломжтой.`
      : 'Мэдүүлсэн орлогоор бодсон. Банкны хуулгаар баталгаажаагүй.',
    detail
  );
};

/**
 * Gate 4 — the car itself, both ways round.
 *
 * Lending is against the valuation where the office has set one; the
 * asking price only stands in for it when they have not.
 */
const vehicleGate = ({ price, valuation, income, declaredDebt, statementDebt, score, policy }) => {
  const against = isNumber(valuation) && Number(valuation) > 0 ? Number(valuation) : Number(price);
  if (!isNumber(against) || against <= 0) {
    return step('vehicle', 'pending', 'Машины үнэлгээ, үнэ аль нь ч байхгүй байна.');
  }

  const result = calculateDownPayment({
    price: against,
    income,
    declaredDebt,
    statementDebt,
    creditScore: score,
    policy,
  });

  if (!result.ok) {
    return step('vehicle', 'pending', result.note, { against });
  }

  const zeroDown = result.downPercent === 0;

  if (result.overCap) {
    // Over the cap the showroom quotes nothing. Somebody rings instead,
    // and takes a cheaper car along to the conversation.
    return step(
      'vehicle',
      'review',
      `Шаардагдах урьдчилгаа ${result.downPercent}% нь дээд хязгаар ${result.capPercent}%-аас давж байна.`,
      { against, zeroDown: false, result }
    );
  }

  return step(
    'vehicle',
    'pass',
    zeroDown
      ? 'Урьдчилгаагүй авах боломжтой байж магадгүй.'
      : `Ойролцоогоор ${result.downPercent}% урьдчилгаатай авах боломжтой байж магадгүй.`,
    { against, zeroDown, result }
  );
};

/**
 * Runs the four gates in order and stops at the first failure.
 *
 * @param {object} application a credit application, as stored
 * @param {object} policy      the showroom's saved credit policy
 */
const assess = (application = {}, policy = {}) => {
  if (!isPolicyComplete(policy) || !isNumber(policy.minScore)) {
    return {
      state: 'pending',
      stoppedAt: null,
      steps: [],
      note: 'Зээлийн бодлого бүрэн тохируулаагүй тул шалгалт хийгдээгүй.',
    };
  }

  const u = application.underwriting || {};
  const declared = application.declared || {};
  const analysis = application.analysis || {};

  const steps = [];
  const stop = (reason) => ({
    state: steps[steps.length - 1].state,
    stoppedAt: steps[steps.length - 1].key,
    steps,
    note: reason,
  });

  steps.push(cibGate(u.cib));
  if (steps[0].state !== 'pass') return stop(steps[0].note);

  steps.push(scoreGate(u.score, policy.minScore));
  if (steps[1].state !== 'pass') return stop(steps[1].note);

  steps.push(
    incomeGate({
      verifiedIncome: analysis.verifiedMonthlyIncome,
      declaredIncome: declared.monthlyIncome,
      declaredDebt: declared.monthlyDebt,
      statementDebt: analysis.monthlyDebt,
      dtiLimit: policy.dtiLimit,
    })
  );
  // 'review' here means the figures are the buyer's own word rather than a
  // read statement. That is worth saying, but it is not a reason to stop:
  // the economist still wants to see what the car would take.
  if (steps[2].state === 'fail' || steps[2].state === 'pending') return stop(steps[2].note);

  steps.push(
    vehicleGate({
      price: application.vehicle?.price,
      valuation: u.vehicleValuation,
      income: steps[2].income,
      declaredDebt: declared.monthlyDebt,
      statementDebt: analysis.monthlyDebt,
      score: u.score,
      policy,
    })
  );

  const last = steps[steps.length - 1];
  const anyReview = steps.some((s) => s.state === 'review');
  return {
    state: last.state === 'pass' && anyReview ? 'review' : last.state,
    stoppedAt: last.state === 'pass' ? null : last.key,
    steps,
    note: last.note,
  };
};

module.exports = { assess, cibGate, scoreGate, incomeGate, vehicleGate, STATES };
