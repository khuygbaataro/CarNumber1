const test = require('node:test');
const assert = require('node:assert/strict');
const { decideCib, decideScore } = require('../src/utils/gates');

/**
 * The gates, branch by branch.
 *
 * These are the only two places in the whole feature where software turns a
 * real person away, so every path through them is walked here — including
 * the ones that must NOT turn somebody away, which are the easier ones to
 * get wrong and the more expensive ones to get wrong.
 */

test('gate one: a clean reference passes', () => {
  const v = decideCib([]);
  assert.equal(v.state, 'pass');
});

test('gate one: a bank arrear is the hard stop', () => {
  const v = decideCib([{ creditor: 'Хаан банк', classification: 'хугацаа хэтэрсэн' }]);
  assert.equal(v.state, 'fail');
  assert.match(v.message, /боломжгүй/);
  // The buyer is told which bank, because they may well not know.
  assert.match(v.message, /Хаан банк/);
});

test('gate one: a phone bill is not a bank arrear', () => {
  const v = decideCib([{ creditor: 'Юнител ХХК', classification: 'хугацаа хэтэрсэн' }]);
  assert.equal(v.state, 'pass');
  assert.match(v.message, /үргэлжилнэ/);
});

test('gate one: Univision too — the showroom named it', () => {
  const v = decideCib([{ creditor: 'Юнивишн', classification: 'чанаргүй' }]);
  assert.equal(v.state, 'pass');
});

test('gate one: a bank among telecoms still stops it', () => {
  const v = decideCib([
    { creditor: 'Мобиком', classification: 'хугацаа хэтэрсэн' },
    { creditor: 'Голомт банк', classification: 'хугацаа хэтэрсэн' },
  ]);
  assert.equal(v.state, 'fail');
  assert.match(v.message, /Голомт/);
  assert.doesNotMatch(v.message, /Мобиком/);
});

test('gate one: an unrecognised creditor goes to the economist, not the door', () => {
  const v = decideCib([{ creditor: 'Зайсан финанс', classification: 'хугацаа хэтэрсэн' }]);
  assert.equal(v.state, 'review');
});

test('gate one: an unreadable reference is never a refusal', () => {
  const v = decideCib([], false);
  assert.equal(v.state, 'review');
  assert.doesNotMatch(v.message, /боломжгүй/);
});

test('gate one: rows are ignored entirely when nothing could be read', () => {
  // A model that answered with rows while reporting the page unreadable
  // must not be able to fail anybody.
  const v = decideCib([{ creditor: 'Хаан банк', classification: 'хугацаа хэтэрсэн' }], false);
  assert.equal(v.state, 'review');
});

test('gate two: on the floor passes', () => {
  assert.equal(decideScore(450, 450).state, 'pass');
});

test('gate two: one below the floor fails', () => {
  const v = decideScore(449, 450);
  assert.equal(v.state, 'fail');
  assert.match(v.message, /449/);
  assert.match(v.message, /450/);
});

test('gate two: comfortably above passes', () => {
  assert.equal(decideScore(620, 450).state, 'pass');
});

test('gate two: a typed score never turns anybody away', () => {
  // Even a typed 100 only reaches the economist. Somebody who mistypes
  // their own score must not lose a loan to a keystroke.
  const v = decideScore(100, 450, true);
  assert.equal(v.state, 'review');
  assert.doesNotMatch(v.message, /боломжгүй/);
});

test('gate two: a typed score above the floor is still only a review', () => {
  // The other direction matters as much: a number anybody can type must
  // not be able to open the gate either.
  assert.equal(decideScore(900, 450, true).state, 'review');
});

test('gate two: no score read is a review', () => {
  assert.equal(decideScore(null, 450).state, 'review');
  assert.equal(decideScore(NaN, 450).state, 'review');
});

test('gate two: an unset floor decides nothing', () => {
  // The showroom said not to invent policy values. With no floor set, the
  // gate must not fall back to a number of its own.
  const v = decideScore(300, null);
  assert.equal(v.state, 'review');
  assert.doesNotMatch(v.message, /боломжгүй/);
});

test('neither gate ever says a loan was approved', () => {
  const messages = [
    decideCib([]).message,
    decideCib([{ creditor: 'Юнител', classification: 'хугацаа хэтэрсэн' }]).message,
    decideCib([], false).message,
    decideScore(700, 450).message,
    decideScore(200, 450).message,
    decideScore(500, 450, true).message,
  ];
  for (const m of messages) {
    assert.doesNotMatch(m, /батлагд|зөвшөөрөгд|баталсан/, `promised approval: ${m}`);
  }
});

test('passing a gate is never described as a loan being possible', () => {
  // "Урьдчилгаагүй авах боломжтой" is the economist's sentence to say, and
  // a gate that clears must not reach for it.
  for (const m of [decideCib([]).message, decideScore(800, 450).message]) {
    assert.doesNotMatch(m, /урьдчилгаа/i, `talked about the down payment: ${m}`);
  }
});

/* ------------------------------------------------------------------ *
 * The rule the showroom asked to have checked carefully
 * ------------------------------------------------------------------ */

const overdue = (creditor) => ({ creditor, classification: 'Хугацаа хэтэрсэн' });

test('an overdue phone bill never stops the file, whichever operator', () => {
  const operators = [
    'Юнител ХХК', 'Мобиком корпораци ХХК', 'Юнивишн ХХК',
    'Скаймедиа ХХК', 'Скайтел ХХК', 'Жи-Мобайл ХХК',
  ];
  for (const name of operators) {
    const v = decideCib([overdue(name)], true);
    assert.equal(v.state, 'pass', `${name} wrongly blocked`);
  }
  // Several at once is still only phone bills.
  assert.equal(decideCib(operators.map(overdue), true).state, 'pass');
});

test('an overdue bank loan stops before the economist ever sees it', () => {
  for (const name of ['ХААН БАНК', 'Голомт банк', 'ХасБанк', 'Төрийн банк', 'TDB']) {
    const v = decideCib([overdue(name)], true);
    assert.equal(v.state, 'fail', `${name} did not stop the file`);
  }
});

test('one bank line among phone bills is still a bank line', () => {
  const v = decideCib([overdue('Юнител ХХК'), overdue('ХААН БАНК')], true);
  assert.equal(v.state, 'fail');
  assert.match(v.message, /ХААН БАНК/);
  assert.doesNotMatch(v.message, /Юнител/, 'named a phone bill as the reason');
});
