const test = require('node:test');
const assert = require('node:assert');
const { parseAnyStatement } = require('../src/utils/anyStatement');

/**
 * Invented statements in invented layouts. The point of this reader is
 * that it has never seen the bank, so the fixtures must not be a real
 * bank's rows — and never a real customer's.
 */

/** Three figures to a row: opening, movement, closing. */
const threeColumn = (rows) =>
  rows
    .map((r, i) => `${i + 1} ${r.date} 09:00 7001 ${r.open} ${r.move} ${r.close} ${r.note}`)
    .join(' ');

test('a layout it has never seen is read from the balances alone', () => {
  const text = threeColumn([
    { date: '2026/01/05', open: '100,000.00', move: '250,000.00', close: '350,000.00', note: 'tsalin' },
    { date: '2026/01/06', open: '350,000.00', move: '-20,000.00', close: '330,000.00', note: 'delguur' },
    { date: '2026/01/07', open: '330,000.00', move: '-30,000.00', close: '300,000.00', note: 'shatahuun' },
    { date: '2026/01/08', open: '300,000.00', move: '70,000.00', close: '370,000.00', note: 'shiljuuleg' },
    { date: '2026/01/09', open: '370,000.00', move: '-5,000.00', close: '365,000.00', note: 'huraamj' },
    { date: '2026/01/10', open: '365,000.00', move: '15,000.00', close: '380,000.00', note: 'butsaalt' },
    { date: '2026/01/11', open: '380,000.00', move: '-80,000.00', close: '300,000.00', note: 'zeel tolt' },
    { date: '2026/01/12', open: '300,000.00', move: '40,000.00', close: '340,000.00', note: 'orlogo' },
  ]);
  const out = parseAnyStatement(text);
  assert.equal(out.ok, true);
  assert.equal(out.rows.length, 8);
  const credit = out.rows.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0);
  const debit = out.rows.filter((r) => r.amount < 0).reduce((s, r) => s - r.amount, 0);
  assert.equal(credit, 375000);
  assert.equal(debit, 135000);
  assert.equal(out.from.toISOString().slice(0, 10), '2026-01-05');
  assert.equal(out.to.toISOString().slice(0, 10), '2026-01-12');
});

test('the sign comes from the balances, not from a minus sign', () => {
  // The same movements, printed without signs, as many banks do.
  const text = threeColumn([
    { date: '2026/02/01', open: '10,000.00', move: '5,000.00', close: '15,000.00', note: 'a' },
    { date: '2026/02/02', open: '15,000.00', move: '5,000.00', close: '10,000.00', note: 'b' },
    { date: '2026/02/03', open: '10,000.00', move: '2,000.00', close: '12,000.00', note: 'c' },
    { date: '2026/02/04', open: '12,000.00', move: '2,000.00', close: '10,000.00', note: 'd' },
    { date: '2026/02/05', open: '10,000.00', move: '1,000.00', close: '11,000.00', note: 'e' },
    { date: '2026/02/06', open: '11,000.00', move: '1,000.00', close: '10,000.00', note: 'f' },
    { date: '2026/02/07', open: '10,000.00', move: '3,000.00', close: '13,000.00', note: 'g' },
    { date: '2026/02/08', open: '13,000.00', move: '3,000.00', close: '10,000.00', note: 'h' },
  ]);
  const out = parseAnyStatement(text);
  assert.equal(out.ok, true);
  assert.deepEqual(
    out.rows.map((r) => r.amount),
    [5000, -5000, 2000, -2000, 1000, -1000, 3000, -3000]
  );
});

test('two figures to a row: the balance above supplies the opening', () => {
  const rows = [
    ['2026/03/01', '50,000.00', '150,000.00'],
    ['2026/03/02', '20,000.00', '130,000.00'],
    ['2026/03/03', '10,000.00', '140,000.00'],
    ['2026/03/04', '40,000.00', '100,000.00'],
    ['2026/03/05', '25,000.00', '125,000.00'],
    ['2026/03/06', '5,000.00', '120,000.00'],
    ['2026/03/07', '60,000.00', '180,000.00'],
    ['2026/03/08', '30,000.00', '150,000.00'],
    ['2026/03/09', '15,000.00', '165,000.00'],
  ];
  const text = rows.map(([d, m, b]) => `${d} ${m} ${b} tailbar`).join(' ');
  const out = parseAnyStatement(text);
  assert.equal(out.ok, true);
  // The first row has no balance above it, so it is not claimed.
  assert.equal(out.rows.length, 8);
  assert.equal(out.rows[0].amount, -20000);
});

test('columns that do not check out are refused, not guessed at', () => {
  const text = Array.from({ length: 12 }, (_, i) =>
    `${i + 1} 2026/04/${String(i + 1).padStart(2, '0')} 1,000.00 2,000.00 9,999.00 tailbar`
  ).join(' ');
  const out = parseAnyStatement(text);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'does-not-check-out');
});

test('a page of prose is not a statement', () => {
  const out = parseAnyStatement('Энэ бол ямар ч гүйлгээгүй, зүгээр нэг бичиг баримт. 2026/05/05');
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'no-rows');
});

test('dates the other way round are read the other way round', () => {
  const text = Array.from({ length: 9 }, (_, i) => {
    const open = 100000 + i * 1000;
    return `${String(i + 1).padStart(2, '0')}/06/2026 ${open}.00 1,000.00 ${open + 1000}.00 orlogo`;
  }).join(' ');
  const out = parseAnyStatement(text);
  assert.equal(out.ok, true);
  assert.equal(out.from.toISOString().slice(0, 10), '2026-06-01');
  assert.equal(out.to.toISOString().slice(0, 10), '2026-06-09');
});

test('the description survives, and the next row number does not', () => {
  const text = threeColumn([
    { date: '2026/07/01', open: '1,000.00', move: '9,000.00', close: '10,000.00', note: 'TSALIN OLGOV' },
    { date: '2026/07/02', open: '10,000.00', move: '-1,000.00', close: '9,000.00', note: 'hураамж' },
    { date: '2026/07/03', open: '9,000.00', move: '1,000.00', close: '10,000.00', note: 'c' },
    { date: '2026/07/04', open: '10,000.00', move: '-1,000.00', close: '9,000.00', note: 'd' },
    { date: '2026/07/05', open: '9,000.00', move: '1,000.00', close: '10,000.00', note: 'e' },
    { date: '2026/07/06', open: '10,000.00', move: '-1,000.00', close: '9,000.00', note: 'f' },
    { date: '2026/07/07', open: '9,000.00', move: '1,000.00', close: '10,000.00', note: 'g' },
    { date: '2026/07/08', open: '10,000.00', move: '-1,000.00', close: '9,000.00', note: 'h' },
  ]);
  const out = parseAnyStatement(text);
  assert.equal(out.ok, true);
  assert.equal(out.rows[0].note, 'TSALIN OLGOV');
});
