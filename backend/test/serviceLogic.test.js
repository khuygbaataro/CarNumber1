const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// The billing rules live with the chatbot that uses them, in the frontend.
// Node strips the types for us, which is why that file has no imports.
const file = path.join(__dirname, '..', '..', 'frontend', 'src', 'lib', 'server', 'serviceLogic.ts');
const load = () => import(pathToFileURL(file).href);

const TODAY = '2026-12-24';
const raw = (over = {}) => ({
  day_no: 3, date: '2026-12-20', customer_type: 'victory', chassis: 'zvw41-0010938',
  plate: null, customer_name: null, customer_phone: null, car: 'Prius 41',
  lines: [{ name: 'Тос', qty: 1, amount: 85000 }, { name: 'Наклад', qty: 2, amount: 160000 }],
  written_total: 245000, ...over,
});
const ctx = (over = {}) => ({ today: TODAY, vehicleMatches: 1, dateWasRead: true, ...over });

test('a clean slip passes, and the total is ours', async () => {
  const { normalizeSlip, checkSlip } = await load();
  const f = normalizeSlip(raw(), TODAY);
  assert.equal(f.last4, '0938');
  assert.deepEqual(checkSlip(f, ctx()), { blocking: [], warnings: [], total: 245000 });
});

test('a price nobody could read stops the invoice', async () => {
  const { normalizeSlip, checkSlip } = await load();
  const f = normalizeSlip(raw({ lines: [{ name: 'Тос', qty: 1, amount: null }] }), TODAY);
  assert.equal(checkSlip(f, ctx()).blocking.length, 1);
});

test('a written total that disagrees is pointed out', async () => {
  const { normalizeSlip, checkSlip } = await load();
  const f = normalizeSlip(raw({ written_total: 254000 }), TODAY);
  assert.match(checkSlip(f, ctx()).warnings[0], /зөрж/);
});

test('the same number twice in one day is refused', async () => {
  const { normalizeSlip, checkSlip } = await load();
  const f = normalizeSlip(raw(), TODAY);
  assert.equal(checkSlip(f, ctx({ numberTaken: true })).blocking.length, 1);
  assert.equal(normalizeSlip(raw({ day_no: null }), TODAY).dayNo, null);
});

test('missing car, negative and absurd amounts do not get through', async () => {
  const { normalizeSlip, checkSlip } = await load();
  for (const over of [
    { chassis: null }, { customer_type: null }, { customer_type: 'other' }, { lines: [] },
    { lines: [{ name: 'x', qty: 1, amount: -5 }] }, { lines: [{ name: 'x', qty: 1, amount: 1e12 }] },
  ])
    assert.ok(checkSlip(normalizeSlip(raw(over), TODAY), ctx()).blocking.length, JSON.stringify(over));
});

test('the printed 2027 on a slip used in December 2026', async () => {
  const { pastYear } = await load();
  assert.equal(pastYear('2027-12-25', '2026-12-25'), '2026-12-25');
  assert.equal(pastYear('2027-12-20', '2026-12-25'), '2026-12-20');
  assert.equal(pastYear('2027-12-20', '2027-12-25'), '2027-12-20');
  assert.equal(pastYear('2027-01-03', '2026-12-31'), '2027-01-03'); // left for the warning
});

test('Ulaanbaatar days, not UTC days', async () => {
  const { ubDate, isDay } = await load();
  assert.equal(ubDate(new Date('2026-12-23T23:00:00Z')), '2026-12-24');
  assert.equal(ubDate(new Date('2026-12-23T15:59:00Z')), '2026-12-23');
  assert.equal(isDay('2026-02-30'), false);
});

test('the report: what is owed, and the last seven days by day', async () => {
  const { reportText } = await load();
  const inv = (slipNo, status, total, paidDate, customerType = 'victory') => ({
    slipNo, status, total, paidDate, customerType, last4: '0938', serviceDate: '2026-12-10', lines: [],
  });
  const out = reportText(
    [
      inv(1, 'unpaid', 100000), inv(2, 'unpaid', 50000), inv(3, 'paid', 70000, '2026-12-22'),
      inv(4, 'paid', 30000, '2026-12-23'), inv(5, 'paid', 999, '2026-12-17'), inv(6, 'unpaid', 777, null, 'other'),
    ],
    TODAY, { customerType: 'victory' }
  );
  assert.match(out, /Нийт төлөх: 150,000₮/);
  assert.match(out, /12\/23 — 30,000₮/);
  assert.match(out, /12\/22 — 70,000₮/);
  assert.match(out, /7 хоногт нийт: 100,000₮/);
  assert.doesNotMatch(out, /777|999/);
});

test('only a bare yes confirms', async () => {
  const { isYes } = await load();
  for (const s of ['зөв', 'Тийм.', 'zuv', 'OK']) assert.ok(isYes(s), s);
  for (const s of ['зөв биш', 'тийм ч 2-р мөр буруу', 'бүртгэхгүй']) assert.ok(!isYes(s), s);
});

test('long texts split between lines and lose nothing', async () => {
  const { splitText } = await load();
  const text = Array.from({ length: 300 }, (_, i) => `мөр ${i}`).join('\n');
  const parts = splitText(text, 500);
  assert.ok(parts.every((p) => p.length <= 500));
  assert.equal(parts.join('\n'), text);
});
