const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const slotsPath = path.join(
  __dirname, '..', '..', 'frontend', 'src', 'lib', 'server', 'creditSlots.ts'
);
const load = () => import(pathToFileURL(slotsPath).href);

const FULL = {
  consent: true,
  name: 'Батбаяр',
  phone: '9911 2233',
  sector: 'trade',
  activity: 'Барилгын материал жижиглэн зардаг, дэлгүүртэй, 3 хүн ажилладаг.',
  monthlyIncome: 1800000,
  monthlyDebt: 450000,
  termMonths: 48,
  downAmount: 0,
  declaredScore: 612,
  documents: [{ kind: 'cib' }, { kind: 'score' }, { kind: 'statement' }],
};

test('consent is asked first and nothing is asked before it', async () => {
  const { nextSlot } = await load();
  assert.equal(nextSlot({}), 'consent');
  // Even with everything else in hand, consent still comes first.
  assert.equal(nextSlot({ ...FULL, consent: false }), 'consent');
});

test('a complete file asks nothing', async () => {
  const { nextSlot, isComplete } = await load();
  assert.equal(nextSlot(FULL), null);
  assert.equal(isComplete(FULL), true);
});

test('the questions come in the showroom order', async () => {
  const { missingSlots } = await load();
  assert.deepEqual(missingSlots({ consent: true }), [
    'name', 'phone', 'sector', 'activity', 'income', 'debt', 'term', 'down', 'score',
    'documents',
  ]);
});

test('owing nothing is an answer; not having asked is not', async () => {
  const { nextSlot } = await load();
  const upto = { ...FULL, monthlyDebt: undefined };
  assert.equal(nextSlot(upto), 'debt');
  assert.equal(nextSlot({ ...upto, monthlyDebt: 0 }), null);
});

test('no down payment is an answer too', async () => {
  const { nextSlot } = await load();
  assert.equal(nextSlot({ ...FULL, downAmount: undefined }), 'down');
  assert.equal(nextSlot({ ...FULL, downAmount: 0 }), null);
});

test('a zero income is not an income', async () => {
  const { nextSlot } = await load();
  assert.equal(nextSlot({ ...FULL, monthlyIncome: 0 }), 'income');
  assert.equal(nextSlot({ ...FULL, monthlyIncome: null }), 'income');
});

test('a phone number needs eight digits, however it is written', async () => {
  const { nextSlot } = await load();
  assert.equal(nextSlot({ ...FULL, phone: '9911' }), 'phone');
  assert.equal(nextSlot({ ...FULL, phone: '+976 9911-2233' }), null);
});

test('a one-word answer about what they do is not an answer', async () => {
  const { nextSlot } = await load();
  assert.equal(nextSlot({ ...FULL, activity: 'худалдаа' }), 'activity');
});

test('all three documents are needed, not just one', async () => {
  const { nextSlot } = await load();
  assert.equal(nextSlot({ ...FULL, documents: [{ kind: 'statement' }] }), 'documents');
  assert.equal(nextSlot({ ...FULL, documents: [] }), 'documents');
});

test('"I do not know my score" is an answer; never having asked is not', async () => {
  const { nextSlot } = await load();
  const { declaredScore, ...withoutScore } = FULL;
  void declaredScore;
  assert.equal(nextSlot(withoutScore), 'score');
  // Asked, and they did not know. That moves on.
  assert.equal(nextSlot({ ...FULL, declaredScore: null }), null);
});

test('every slot has a brief for the model, and the down one holds the line', async () => {
  const { SLOT_ORDER, SLOT_BRIEF } = await load();
  for (const slot of SLOT_ORDER) {
    assert.ok(SLOT_BRIEF[slot] && SLOT_BRIEF[slot].length > 10, slot);
  }
  // The thing they were explicit about keeping back.
  assert.match(SLOT_BRIEF.down, /битгий хэл/);
  // And the score question decides nothing on its own.
  assert.match(SLOT_BRIEF.score, /бүү шийд/);
});
