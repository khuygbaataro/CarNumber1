const test = require('node:test');
const assert = require('node:assert/strict');

const {
  calculateDownPayment,
  coBorrowerRequired,
  isPolicyComplete,
} = require('../src/utils/downPayment');

/**
 * The showroom's own limits, as given on 2026-12-24: 45% of income may go to
 * the instalment, 2.9% a month, over 48 months, and never more than 60% down.
 *
 * The score bands below are TEST FIXTURES, not the showroom's policy. They
 * live here so the band rules can be checked; the real ones are typed into
 * Тохиргоо → Зээлийн бодлого and read from the database.
 */
const POLICY = {
  dtiLimit: 0.45,
  monthlyRatePercent: 2.9,
  termMonths: 48,
  maxDownPercent: 60,
  scoreTiers: [
    { minScore: 700, label: 'Маш сайн', minDownPercent: 0 },
    { minScore: 600, label: 'Сайн', minDownPercent: 20 },
    { minScore: 500, label: 'Дунд', minDownPercent: 35 },
  ],
};

const PRICE = 25_800_000;

const run = (over = {}) =>
  calculateDownPayment({ price: PRICE, creditScore: 720, policy: POLICY, ...over });

test('a strong earner with a clean score puts nothing down', () => {
  const r = run({ income: 3_200_000 });
  assert.equal(r.ok, true);
  assert.equal(r.ratioPercent, 0);
  assert.equal(r.downPercent, 0);
  assert.equal(r.downAmount, 0);
  assert.equal(r.loanAmount, PRICE);
  assert.equal(r.overCap, false);
});

test('a middling income lands around a fifth down', () => {
  const r = run({ income: 1_800_000 });
  assert.equal(r.ok, true);
  assert.equal(r.downPercent, 20);
  assert.equal(r.downAmount, 5_160_000);
  assert.equal(r.loanAmount, 20_640_000);
});

test('the instalment on the quoted loan never exceeds what the buyer can pay', () => {
  for (const income of [1_200_000, 1_800_000, 2_400_000, 3_200_000, 5_000_000]) {
    const r = run({ income });
    assert.equal(r.ok, true);
    assert.ok(
      r.monthlyPayment <= r.maxPayment,
      `income ${income}: payment ${r.monthlyPayment} > ceiling ${r.maxPayment}`
    );
  }
});

test('existing debts eat the whole allowance and nothing can be lent', () => {
  // 45% of 1,500,000 is 675,000, and 900,000 already goes out each month.
  const r = run({ income: 1_500_000, declaredDebt: 900_000 });
  assert.equal(r.ok, true);
  assert.equal(r.maxPayment, -225_000);
  assert.equal(r.maxLoan, 0);
  assert.equal(r.downPercent, 100);
  assert.equal(r.downAmount, PRICE);
  assert.equal(r.loanAmount, 0);
  assert.equal(r.monthlyPayment, 0);
  assert.equal(r.overCap, true);
});

test('the debt is the larger of what was declared and what the statement shows', () => {
  const declaredOnly = run({ income: 2_000_000, declaredDebt: 400_000, statementDebt: 0 });
  const bothKnown = run({ income: 2_000_000, declaredDebt: 400_000, statementDebt: 650_000 });
  assert.equal(declaredOnly.debt, 400_000);
  assert.equal(bothKnown.debt, 650_000);
  assert.ok(bothKnown.downPercent > declaredOnly.downPercent);
});

test('a weak score carries its own floor even when the income would allow zero', () => {
  const strong = run({ income: 3_200_000, creditScore: 720 });
  const weak = run({ income: 3_200_000, creditScore: 540 });
  assert.equal(strong.downPercent, 0);
  assert.equal(weak.ratioPercent, 0, 'the arithmetic alone still asks for nothing');
  assert.equal(weak.tierPercent, 35);
  assert.equal(weak.downPercent, 35, 'but the band is the greater of the two');
  assert.equal(weak.tier.label, 'Дунд');
});

test('the arithmetic wins when it asks for more than the band', () => {
  const r = run({ income: 1_400_000, creditScore: 650 });
  assert.equal(r.tierPercent, 20);
  assert.ok(r.ratioPercent > 20);
  assert.equal(r.downPercent, r.ratioPercent);
});

test('an interest-free policy divides by nothing', () => {
  const free = { ...POLICY, monthlyRatePercent: 0 };
  const r = calculateDownPayment({
    price: PRICE,
    income: 1_800_000,
    creditScore: 720,
    policy: free,
  });
  assert.equal(r.ok, true);
  // 45% of 1,800,000 over 48 months, with nothing added on top.
  assert.equal(r.maxPayment, 810_000);
  assert.equal(r.maxLoan, 38_880_000);
  assert.equal(r.downPercent, 0);
  assert.equal(r.monthlyPayment, Math.round(PRICE / 48), 'at zero per cent it is just a division');
});

test('the percentage is rounded up to a whole five, never down', () => {
  // A sweep across incomes: every answer is a step of five, and every one
  // covers the shortfall rather than falling just short of it.
  for (let income = 800_000; income <= 4_000_000; income += 50_000) {
    const r = run({ income });
    assert.equal(r.ok, true);
    assert.equal(r.downPercent % 5, 0, `income ${income} gave ${r.downPercent}%`);
    assert.ok(r.downAmount >= PRICE - r.maxLoan - 1, `income ${income} left a shortfall uncovered`);
  }
});

test('past the cap it is flagged, with the price of a car that would fit', () => {
  const r = run({ income: 800_000 });
  assert.equal(r.ok, true);
  assert.ok(r.downPercent > 60);
  assert.equal(r.overCap, true);
  assert.equal(r.capPercent, 60);
  // 60% down on affordablePrice leaves exactly the loan this buyer supports.
  assert.ok(Math.abs(r.affordablePrice * 0.4 - r.maxLoan) < 2);
  assert.ok(r.affordablePrice < PRICE);
});

test('no score means no answer, not a guessed one', () => {
  const r = run({ income: 3_200_000, creditScore: null });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'score_missing');
  assert.ok(r.note.length > 0);
});

test('a score below every band goes to a person', () => {
  const r = run({ income: 3_200_000, creditScore: 420 });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'score_below_tiers');
});

test('an unfilled policy quotes nobody', () => {
  for (const missing of ['dtiLimit', 'monthlyRatePercent', 'termMonths', 'maxDownPercent']) {
    const broken = { ...POLICY, [missing]: null };
    const r = calculateDownPayment({ price: PRICE, income: 3_200_000, creditScore: 720, policy: broken });
    assert.equal(r.ok, false, `${missing} missing should stop the calculation`);
    assert.equal(r.reason, 'policy_incomplete');
  }
  const noTiers = { ...POLICY, scoreTiers: [] };
  assert.equal(
    calculateDownPayment({ price: PRICE, income: 3_200_000, creditScore: 720, policy: noTiers }).reason,
    'policy_incomplete'
  );
  assert.equal(calculateDownPayment({ price: PRICE, income: 1, creditScore: 720 }).reason, 'policy_incomplete');
});

test('a missing price or income stops the calculation', () => {
  assert.equal(run({ income: 3_200_000, price: 0 }).reason, 'bad_input');
  assert.equal(run({ income: 0 }).reason, 'bad_input');
  assert.equal(run({ income: 'гурван сая' }).reason, 'bad_input');
});

test('a dti limit at or above one is not a policy', () => {
  assert.equal(isPolicyComplete({ ...POLICY, dtiLimit: 1 }), false);
  assert.equal(isPolicyComplete({ ...POLICY, dtiLimit: 1.2 }), false);
  assert.equal(isPolicyComplete({ ...POLICY, dtiLimit: 0 }), false);
  assert.equal(isPolicyComplete(POLICY), true);
});

test('the same inputs always give the same answer', () => {
  const a = run({ income: 1_750_000, declaredDebt: 120_000, creditScore: 655 });
  const b = run({ income: 1_750_000, declaredDebt: 120_000, creditScore: 655 });
  assert.deepEqual(a, b);
});

/* ---------------- the house rule on a thin down payment ---------------- */

test('a down payment under the floor calls for a second borrower', () => {
  // 10% of 30,000,000 against a floor of 20%.
  assert.equal(
    coBorrowerRequired({ price: 30_000_000, downPayment: 3_000_000, floorPercent: 20 }),
    true
  );
});

test('a down payment on the floor does not', () => {
  // Exactly 20% is not "under 20%". A rule written as "20-оос доош" has
  // to let the person who put down exactly a fifth through.
  assert.equal(
    coBorrowerRequired({ price: 30_000_000, downPayment: 6_000_000, floorPercent: 20 }),
    false
  );
});

test('nothing down always calls for one', () => {
  assert.equal(coBorrowerRequired({ price: 30_000_000, downPayment: 0, floorPercent: 20 }), true);
});

test('a floor of zero means the house is not asking', () => {
  assert.equal(coBorrowerRequired({ price: 30_000_000, downPayment: 0, floorPercent: 0 }), false);
  assert.equal(
    coBorrowerRequired({ price: 30_000_000, downPayment: 0, floorPercent: null }),
    false
  );
});

test('a down payment larger than the car counts as the whole car', () => {
  // A hand-edited address cannot buy its way past the rule, and it
  // cannot trip it either.
  assert.equal(
    coBorrowerRequired({ price: 30_000_000, downPayment: 99_000_000, floorPercent: 20 }),
    false
  );
});

test('no price, no rule', () => {
  // A car priced at zero is a data problem, not a lending decision.
  assert.equal(coBorrowerRequired({ price: 0, downPayment: 0, floorPercent: 20 }), false);
});
