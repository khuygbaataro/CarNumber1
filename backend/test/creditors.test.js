const test = require('node:test');
const assert = require('node:assert/strict');

const { classifyCreditor, summariseBadLoans } = require('../src/utils/creditors');
const { cibGate } = require('../src/utils/underwriting');

test('the four the showroom named are read as telecom', () => {
  for (const name of ['Юнител ХХК', 'Мобиком корпораци', 'Юнивишн', 'Скаймедиа ХХК']) {
    assert.equal(classifyCreditor(name), 'telecom', name);
  }
});

test('the big banks are read as banks, by name or by initials', () => {
  for (const name of ['Хаан банк', 'Голомт банк', 'Худалдаа хөгжлийн банк', 'ХХБ', 'TDB']) {
    assert.equal(classifyCreditor(name), 'bank', name);
  }
});

test('a lender that is not a phone company sits on the blocking side', () => {
  // By the showroom's own reasoning: the exception is for lines that get
  // cut off, not for everything that is not a bank.
  assert.equal(classifyCreditor('Нэткапитал ББСБ'), 'bank');
  assert.equal(classifyCreditor('LendMN'), 'bank');
  assert.equal(classifyCreditor('Storepay'), 'bank');
});

test('a creditor nobody recognises is not guessed in either direction', () => {
  assert.equal(classifyCreditor('Зайсан финанс'), 'unknown');
  assert.equal(classifyCreditor(''), 'unknown');
  assert.equal(classifyCreditor(null), 'unknown');
});

test('a phone bill does not stop the file', () => {
  const gate = cibGate({
    pulled: true,
    badLoans: [{ creditor: 'Юнител', amount: 180000 }],
  });
  assert.equal(gate.state, 'pass');
  assert.match(gate.note, /холбооны/);
});

test('a bank arrear stops it, and says which bank', () => {
  const gate = cibGate({
    pulled: true,
    badLoans: [
      { creditor: 'Юнител', amount: 180000 },
      { creditor: 'Хаан банк', amount: 2400000 },
    ],
  });
  assert.equal(gate.state, 'fail');
  assert.match(gate.note, /Хаан банк/);
});

test('one unrecognised creditor sends the file to a person, not to a verdict', () => {
  const gate = cibGate({
    pulled: true,
    badLoans: [{ creditor: 'Зайсан финанс', amount: 900000 }],
  });
  assert.equal(gate.state, 'review');
  assert.notEqual(gate.state, 'fail');
  assert.notEqual(gate.state, 'pass');
});

test("an economist's own reading overrules the name list", () => {
  // They read the reference and said it is all telecom. A name the list
  // cannot place does not get to overturn that.
  const gate = cibGate({
    pulled: true,
    badLoansTelecomOnly: true,
    badLoans: [{ creditor: 'Ийм нэртэй компани байхгүй', amount: 50000 }],
  });
  assert.equal(gate.state, 'pass');
});

test('the two checkboxes on their own still decide, as they did before', () => {
  assert.equal(cibGate({ pulled: true, hasBadLoans: true }).state, 'fail');
  assert.equal(cibGate({ pulled: true, hasBadLoans: false }).state, 'pass');
  assert.equal(cibGate({ pulled: false }).state, 'pending');
});

test('the creditor rows travel with the gate so the economist sees them', () => {
  const gate = cibGate({
    pulled: true,
    badLoans: [{ creditor: 'Мобиком', amount: 62000 }],
  });
  assert.equal(gate.creditors.length, 1);
  assert.equal(gate.creditors[0].kind, 'telecom');
  assert.equal(gate.creditors[0].amount, 62000);
});

test('a plain list of names works as well as rows', () => {
  const summary = summariseBadLoans(['Юнител', 'Скайтел']);
  assert.equal(summary.telecomOnly, true);
  assert.equal(summary.rows.length, 2);
});

test('a bank written in Latin is still a bank', () => {
  // A reference, or a model transliterating one, may spell these either
  // way. The gate rests entirely on this call being right, and a bank that
  // reads as `unknown` quietly becomes a review instead of a stop.
  for (const name of ['Khaan Bank', 'Khan bank', 'Golomt Bank', 'XacBank', 'TDB']) {
    assert.equal(classifyCreditor(name), 'bank', `missed a bank: ${name}`);
  }
});

/**
 * The showroom's telecom rule, spelled out.
 *
 * "Мобиком, Юнител, Юнивишн, Скаймедиа, Скайтел, Жи-Мобайл гэх мэт байвал
 * энэ асуудалгүй гэж үзэж болно." A bureau reference writes these names a
 * dozen ways, and getting one wrong turns a real customer away for a phone
 * bill — the exact outcome the rule exists to prevent. So every spelling
 * anybody has been seen to use is pinned here.
 */
test('every mobile operator the showroom named is read as telecom', () => {
  const spellings = [
    'Юнител ХХК', 'Unitel LLC', 'ЮНИТЕЛ',
    'Мобиком корпораци ХХК', 'Mobicom Corporation', 'МОБИКОМ КОРПОРАЦИ',
    'Юнивишн ХХК', 'Юнивижн', 'Univision LLC',
    'Скаймедиа ХХК', 'Скай Медиа', 'SkyMedia',
    'Скайтел ХХК', 'Skytel', 'СКАЙТЕЛ',
    'Жи-Мобайл ХХК', 'G-Mobile', 'Жи мобайл ХХК', 'ЖИ МОБАЙЛ',
  ];
  for (const name of spellings) {
    assert.equal(classifyCreditor(name), 'telecom', `not telecom: ${name}`);
  }
});

test('a lender nobody recognises is never guessed either way', () => {
  for (const name of ['Хурдан Зээл ХХК', 'Шинэ Санхүү', 'Acme Finance']) {
    assert.equal(classifyCreditor(name), 'unknown', `guessed at: ${name}`);
  }
});
