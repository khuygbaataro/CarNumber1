const test = require('node:test');
const assert = require('node:assert/strict');

const { assess } = require('../src/utils/underwriting');

/**
 * The showroom's limits as given: 45% of income, 2.9% a month, 48 months,
 * never more than 60% down, and a rating score of 450 or better.
 *
 * The score bands are test fixtures; the real ones are typed into
 * Тохиргоо → Зээлийн бодлого.
 */
const POLICY = {
  dtiLimit: 0.45,
  monthlyRatePercent: 2.9,
  termMonths: 48,
  maxDownPercent: 60,
  minScore: 450,
  scoreTiers: [{ minScore: 450, label: 'Боломжтой', minDownPercent: 0 }],
};

const PRICE = 25_800_000;

/** A file that clears every gate, which each test then spoils one way. */
const clean = (over = {}) => ({
  vehicle: { price: PRICE },
  declared: { monthlyIncome: 3_200_000, monthlyDebt: 0 },
  underwriting: {
    cib: { pulled: true, hasBadLoans: false, badLoansTelecomOnly: false },
    score: 620,
  },
  ...over,
});

const keys = (r) => r.steps.map((s) => `${s.key}:${s.state}`);

test('nothing runs until the bureau reference has been pulled', () => {
  const r = assess(clean({ underwriting: { cib: { pulled: false }, score: 620 } }), POLICY);
  assert.equal(r.stoppedAt, 'cib');
  assert.equal(r.state, 'pending');
  assert.deepEqual(keys(r), ['cib:pending'], 'and nothing after it is attempted');
});

test('a bad classification stops it before the score is even looked at', () => {
  const r = assess(
    clean({
      underwriting: {
        cib: { pulled: true, hasBadLoans: true, badLoansTelecomOnly: false },
        score: 800,
      },
    }),
    POLICY
  );
  assert.equal(r.state, 'fail');
  assert.equal(r.stoppedAt, 'cib');
  assert.deepEqual(keys(r), ['cib:fail']);
  assert.match(r.note, /хугацаа хэтэрсэн/);
});

test('a phone loan in arrears is not a car loan in arrears', () => {
  const r = assess(
    clean({
      underwriting: {
        cib: { pulled: true, hasBadLoans: true, badLoansTelecomOnly: true },
        score: 620,
      },
    }),
    POLICY
  );
  assert.equal(r.steps[0].state, 'pass');
  assert.match(r.steps[0].note, /гар утас/);
  assert.notEqual(r.stoppedAt, 'cib');
});

test('the score is the pulled one, and a missing one waits', () => {
  const r = assess(
    clean({
      declared: { monthlyIncome: 3_200_000, monthlyDebt: 0, creditScore: 780 },
      underwriting: { cib: { pulled: true, hasBadLoans: false }, score: null },
    }),
    POLICY
  );
  assert.equal(r.stoppedAt, 'score');
  assert.equal(r.state, 'pending');
  assert.deepEqual(keys(r), ['cib:pass', 'score:pending'], 'the buyer\u2019s own 780 is not used');
});

test('449 stops and 450 goes through', () => {
  const below = assess(clean({ underwriting: { cib: { pulled: true }, score: 449 } }), POLICY);
  assert.equal(below.state, 'fail');
  assert.equal(below.stoppedAt, 'score');

  const at = assess(clean({ underwriting: { cib: { pulled: true }, score: 450 } }), POLICY);
  assert.notEqual(at.stoppedAt, 'score');
  assert.equal(at.steps[1].state, 'pass');
});

test('debts that swallow the income stop it before the car', () => {
  const r = assess(
    clean({ declared: { monthlyIncome: 1_500_000, monthlyDebt: 900_000 } }),
    POLICY
  );
  assert.equal(r.state, 'fail');
  assert.equal(r.stoppedAt, 'income');
  assert.deepEqual(keys(r), ['cib:pass', 'score:pass', 'income:fail']);
  assert.equal(r.steps[2].ratioPercent, 60);
});

test('a clean file reaches the car and can be bought with nothing down', () => {
  const r = assess(clean(), POLICY);
  assert.deepEqual(keys(r), ['cib:pass', 'score:pass', 'income:review', 'vehicle:pass']);
  assert.equal(r.steps[3].zeroDown, true);
  assert.equal(r.steps[3].result.downPercent, 0);
});

test('declared income is flagged as declared, verified income is not', () => {
  const declaredOnly = assess(clean(), POLICY);
  assert.equal(declaredOnly.steps[2].state, 'review');
  assert.equal(declaredOnly.steps[2].verified, false);
  assert.equal(declaredOnly.state, 'review', 'the whole file inherits the caveat');

  const verified = assess(clean({ analysis: { verifiedMonthlyIncome: 3_200_000 } }), POLICY);
  assert.equal(verified.steps[2].state, 'pass');
  assert.equal(verified.steps[2].verified, true);
  assert.equal(verified.state, 'pass');
});

test('the statement overrules a smaller declared income', () => {
  const r = assess(
    clean({
      declared: { monthlyIncome: 3_200_000, monthlyDebt: 0 },
      analysis: { verifiedMonthlyIncome: 1_400_000 },
    }),
    POLICY
  );
  assert.equal(r.steps[2].income, 1_400_000);
  assert.ok(r.steps[3].result.downPercent > 0, 'and the car now needs a down payment');
});

test('lending is against the valuation when the office has set one', () => {
  const onPrice = assess(clean({ declared: { monthlyIncome: 1_800_000, monthlyDebt: 0 } }), POLICY);
  const onValuation = assess(
    clean({
      declared: { monthlyIncome: 1_800_000, monthlyDebt: 0 },
      underwriting: { cib: { pulled: true }, score: 620, vehicleValuation: 20_000_000 },
    }),
    POLICY
  );
  assert.equal(onPrice.steps[3].against, PRICE);
  assert.equal(onValuation.steps[3].against, 20_000_000);
  assert.ok(onValuation.steps[3].result.downPercent < onPrice.steps[3].result.downPercent);
});

test('past the cap nobody is quoted a percentage', () => {
  const r = assess(clean({ declared: { monthlyIncome: 800_000, monthlyDebt: 0 } }), POLICY);
  assert.equal(r.steps[3].state, 'review');
  assert.equal(r.state, 'review');
  assert.equal(r.steps[3].zeroDown, false, 'and zero down is off the table, not merely unstated');
  assert.match(r.note, /дээд хязгаар/);
});

test('an unfilled policy checks nothing at all', () => {
  assert.equal(assess(clean(), { ...POLICY, minScore: null }).state, 'pending');
  assert.equal(assess(clean(), { ...POLICY, dtiLimit: null }).state, 'pending');
  assert.deepEqual(assess(clean(), {}).steps, []);
});

test('no gate ever reaches a verdict', () => {
  // Every note the chain can produce, across a sweep of files. None of them
  // is allowed to tell anybody their loan is approved or refused.
  const files = [
    clean(),
    clean({ declared: { monthlyIncome: 800_000, monthlyDebt: 0 } }),
    clean({ declared: { monthlyIncome: 1_500_000, monthlyDebt: 900_000 } }),
    clean({ underwriting: { cib: { pulled: true, hasBadLoans: true }, score: 620 } }),
    clean({ underwriting: { cib: { pulled: true }, score: 300 } }),
  ];
  for (const file of files) {
    const r = assess(file, POLICY);
    for (const s of [...r.steps.map((x) => x.note), r.note]) {
      assert.doesNotMatch(s, /батлагд|зөвшөөр|татгалзс/i, `a gate said too much: "${s}"`);
    }
  }
});
