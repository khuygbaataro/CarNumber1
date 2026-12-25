const test = require('node:test');
const assert = require('node:assert/strict');
const { screeningWarnings } = require('../src/utils/screeningWarnings');

const NOW = new Date('2026-12-25T00:00:00Z');
const day = (s) => new Date(`${s}T00:00:00Z`);

test('a fresh, agreeing pair of documents says nothing', () => {
  const w = screeningWarnings(
    {
      cib: { issuedAt: day('2026-12-01'), loans: [{ creditor: 'Юнител', bad: false, closed: true }] },
      score: { asOf: day('2026-12-02'), overdueLoans: 0, declared: false },
    },
    NOW
  );
  assert.deepEqual(w, []);
});

test('an old reference is called old, in months', () => {
  const w = screeningWarnings(
    { cib: { issuedAt: day('2025-02-06'), loans: [] }, score: {} },
    NOW
  );
  assert.equal(w.length, 1);
  assert.match(w[0], /23 сарын өмнөх/);
  assert.match(w[0], /2025-02-06/);
});

test('the two papers disagreeing about an arrear is the first thing said', () => {
  const w = screeningWarnings(
    {
      cib: { issuedAt: day('2025-02-06'), loans: [{ creditor: 'Юнител', bad: false, closed: true }] },
      score: { asOf: day('2026-06-28'), overdueLoans: 1 },
    },
    NOW
  );
  assert.match(w[0], /хугацаа хэтэрсэн зээл байна гэж бичсэн/);
  assert.equal(w.length, 3, 'stale and gap should also be reported');
});

test('no disagreement is raised when the reference already shows the arrear', () => {
  const w = screeningWarnings(
    {
      cib: { issuedAt: day('2026-12-01'), loans: [{ creditor: 'ХААН БАНК', bad: true, closed: false }] },
      score: { asOf: day('2026-12-02'), overdueLoans: 1 },
    },
    NOW
  );
  assert.deepEqual(w, []);
});

test('a closed bad loan does not count as the reference showing an arrear', () => {
  const w = screeningWarnings(
    {
      cib: { issuedAt: day('2026-12-01'), loans: [{ creditor: 'ХААН БАНК', bad: true, closed: true }] },
      score: { asOf: day('2026-12-02'), overdueLoans: 1 },
    },
    NOW
  );
  assert.equal(w.length, 1);
  assert.match(w[0], /хэвийн бус зээл харагдахгүй/);
});

test('a typed score is always flagged for verification', () => {
  const w = screeningWarnings({ cib: {}, score: { declared: true } }, NOW);
  assert.equal(w.length, 1);
  assert.match(w[0], /өөрөө бичсэн/);
});

test('documents with no dates on them produce no date warnings', () => {
  assert.deepEqual(screeningWarnings({ cib: { loans: [] }, score: {} }, NOW), []);
  assert.deepEqual(screeningWarnings(null, NOW), []);
});
