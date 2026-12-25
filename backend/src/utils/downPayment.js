/**
 * How much a buyer has to put down on a given car.
 *
 * Pure. It reads no database, no environment and no clock; every number it
 * uses arrives as an argument. That is what makes it checkable: the whole
 * file is a table of worked examples away from being proved, and the test
 * beside it is exactly that table.
 *
 * Nothing here has a default. The showroom's limits are the showroom's; an
 * unset one means the calculator does not run at all, which is the point.
 * A figure nobody chose is worse than no figure.
 *
 * It also never decides anything. It returns arithmetic. Approving a loan
 * is a person's job, and nothing in this file says a word about that.
 */

/** The percentage is rounded up to whole steps of this size. */
const STEP = 5;

/** Floating point slack, so 20.0000000001% does not become 25%. */
const EPSILON = 1e-9;

/**
 * A number that was actually given.
 *
 * Number(null), Number('') and Number(false) are all 0, which is the whole
 * trap this guards: an unset interest rate would read as interest-free, and
 * a buyer whose score we never learned would read as a score of zero. An
 * absent value has to stay absent all the way down.
 */
const isNumber = (value) =>
  value !== null &&
  value !== '' &&
  value !== undefined &&
  typeof value !== 'boolean' &&
  Number.isFinite(Number(value));

const toNumber = (value) => Number(value);

/**
 * Whether the showroom has filled in enough of the policy to quote anyone.
 *
 * One definition, used both here and by the controller that routes a new
 * application, so the two can never disagree about what "configured" means.
 */
const isPolicyComplete = (policy) =>
  Boolean(
    policy &&
      isNumber(policy.dtiLimit) &&
      toNumber(policy.dtiLimit) > 0 &&
      toNumber(policy.dtiLimit) < 1 &&
      isNumber(policy.monthlyRatePercent) &&
      toNumber(policy.monthlyRatePercent) >= 0 &&
      isNumber(policy.termMonths) &&
      toNumber(policy.termMonths) > 0 &&
      isNumber(policy.maxDownPercent) &&
      Array.isArray(policy.scoreTiers) &&
      policy.scoreTiers.length > 0
  );

/**
 * The monthly payment on a loan, annuity style.
 * At a rate of zero the formula divides by zero, so that case is its own.
 */
const payment = (loan, rate, months) =>
  rate === 0 ? loan / months : (loan * rate) / (1 - (1 + rate) ** -months);

/**
 * The loan a given monthly payment supports — the same formula, rearranged.
 */
const principal = (monthly, rate, months) =>
  rate === 0 ? monthly * months : (monthly * (1 - (1 + rate) ** -months)) / rate;

/**
 * Up to the next whole 5%, never past 100, and never negative zero.
 * Math.ceil of a hair below nothing is -0, which prints as 0 but is not it.
 */
const roundUpToStep = (percent) =>
  Math.min(100, Math.max(0, Math.ceil((percent - EPSILON) / STEP) * STEP));

/** The band this credit score falls in. Tiers are stored highest first. */
const findTier = (tiers, score) =>
  tiers.find((tier) => score >= toNumber(tier.minScore)) || null;

const fail = (reason, note) => ({ ok: false, reason, note });

/**
 * @param {object}  input
 * @param {number}  input.price          the car's price, in tugrik
 * @param {number}  input.income         monthly income. Once statements are
 *                                       parsed this is the verified average;
 *                                       until then the caller passes the
 *                                       declared figure and says so.
 * @param {number} [input.declaredDebt]  monthly loan payments the buyer told us about
 * @param {number} [input.statementDebt] monthly loan payments found in the statement
 * @param {number} [input.creditScore]   the buyer's score, if we have one
 * @param {object}  input.policy         the showroom's saved credit policy
 */
const calculateDownPayment = ({
  price,
  income,
  declaredDebt = 0,
  statementDebt = 0,
  creditScore = null,
  policy,
} = {}) => {
  if (!isPolicyComplete(policy)) {
    return fail(
      'policy_incomplete',
      'Урьдчилгааны тооцоог зээлийн эдийн засагч гаргана.'
    );
  }
  if (!isNumber(price) || toNumber(price) <= 0) {
    return fail('bad_input', 'Машины үнэ байхгүй тул тооцоо хийгдээгүй.');
  }
  if (!isNumber(income) || toNumber(income) <= 0) {
    return fail('bad_input', 'Орлого тодорхойгүй тул тооцоо хийгдээгүй.');
  }

  const carPrice = toNumber(price);
  const monthlyIncome = toNumber(income);

  // The bigger of the two is the honest one. A payment the buyer forgot to
  // mention still leaves their account every month.
  const debt = Math.max(
    isNumber(declaredDebt) ? toNumber(declaredDebt) : 0,
    isNumber(statementDebt) ? toNumber(statementDebt) : 0
  );

  const dtiLimit = toNumber(policy.dtiLimit);
  const rate = toNumber(policy.monthlyRatePercent) / 100;
  const months = Math.round(toNumber(policy.termMonths));
  const capPercent = toNumber(policy.maxDownPercent);

  // A score we have not got is not a score of zero. Without one there is no
  // band to apply, so the request belongs with a person who can read the
  // reference the buyer attached.
  if (!isNumber(creditScore)) {
    return fail('score_missing', 'Зээлийн оноо байхгүй тул шатлал тодорхойлох боломжгүй.');
  }
  const score = toNumber(creditScore);
  const tier = findTier(policy.scoreTiers, score);
  if (!tier) {
    return fail(
      'score_below_tiers',
      'Зээлийн оноо тогтоосон шатлалаас доогуур байна. Эдийн засагч шийдвэрлэнэ.'
    );
  }

  // What is left of the income once the limit and the existing debts are
  // taken off. Below zero there is nothing to lend against.
  const maxPayment = monthlyIncome * dtiLimit - debt;
  const maxLoan = maxPayment <= 0 ? 0 : principal(maxPayment, rate, months);

  const shortfall = Math.max(0, carPrice - maxLoan);
  const ratioPercent = roundUpToStep((shortfall / carPrice) * 100);
  const tierPercent = toNumber(tier.minDownPercent);

  // Whichever asks for more: the arithmetic, or the band the score sits in.
  const downPercent = Math.max(ratioPercent, tierPercent);
  const downAmount = Math.round((carPrice * downPercent) / 100);
  const loanAmount = carPrice - downAmount;
  const monthlyPayment = loanAmount <= 0 ? 0 : Math.round(payment(loanAmount, rate, months));

  // Past the cap the showroom does not quote a percentage at all — someone
  // rings the buyer instead. This is the price of a car they could take on
  // the same terms, so a cheaper one can be offered.
  const overCap = downPercent > capPercent;
  const affordablePrice =
    capPercent >= 100 ? 0 : Math.round(maxLoan / (1 - capPercent / 100));

  return {
    ok: true,
    income: monthlyIncome,
    debt,
    maxPayment: Math.round(maxPayment),
    maxLoan: Math.round(maxLoan),
    ratioPercent,
    tierPercent,
    tier: { minScore: toNumber(tier.minScore), label: tier.label, minDownPercent: tierPercent },
    downPercent,
    downAmount,
    loanAmount,
    monthlyPayment,
    termMonths: months,
    monthlyRatePercent: toNumber(policy.monthlyRatePercent),
    overCap,
    capPercent,
    affordablePrice,
  };
};

/**
 * The house rule on a thin down payment, on its own and testable.
 *
 * Not arithmetic about whether the loan works — the assessment does that
 * from income and the statement. This is a rule of the showroom's: under
 * a given share of the price, a second borrower signs, whatever the
 * figures say. It is kept apart from the assessment for exactly that
 * reason, so nobody later mistakes it for a calculation.
 *
 * A floor of zero, or none set, means the house is not asking.
 */
const coBorrowerRequired = ({ price, downPayment, floorPercent }) => {
  const p = Number(price);
  const d = Number(downPayment);
  const floor = Number(floorPercent);
  if (!Number.isFinite(p) || p <= 0) return false;
  if (!Number.isFinite(floor) || floor <= 0) return false;
  const paid = Number.isFinite(d) && d > 0 ? Math.min(d, p) : 0;
  return (paid / p) * 100 < floor;
};

module.exports = {
  coBorrowerRequired,
  calculateDownPayment,
  isPolicyComplete,
  STEP,
};
