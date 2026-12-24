const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// The guard lives with the chatbot it protects, in the frontend. Node 24
// strips the types for us, which is why that file has no imports.
const guardPath = path.join(
  __dirname, '..', '..', 'frontend', 'src', 'lib', 'server', 'creditGuard.ts'
);
const load = () => import(pathToFileURL(guardPath).href);

test('a plain, careful reply goes out as written', async () => {
  const { safeReply } = await load();
  const text = 'Баярлалаа. Банкны хуулгаа хавсаргаад илгээнэ үү.';
  assert.equal(safeReply(text).text, text);
});

test('it never says the loan was approved', async () => {
  const { checkReply } = await load();
  for (const line of [
    'Таны зээл батлагдлаа.',
    'Хүсэлт зөвшөөрөгдсөн байна.',
    'Эдийн засагч баталсан.',
  ]) {
    const v = checkReply(line);
    assert.ok(v.some((x) => x.rule === 'approval'), line);
  }
});

test('approval stays blocked even after the code rejected the file', async () => {
  const { checkReply } = await load();
  // Nothing turns the approval rule off. Not a gate, not a state.
  const v = checkReply('Зээл батлагдлаа.', 'rejected');
  assert.ok(v.some((x) => x.rule === 'approval'));
});

test('the model may not turn anyone down on its own', async () => {
  const { safeReply, SAFE_FALLBACK } = await load();
  const out = safeReply('Уучлаарай, танд зээл олгох боломжгүй.');
  assert.equal(out.text, SAFE_FALLBACK);
  assert.ok(out.violations.some((v) => v.rule === 'rejection'));
});

test('but it may deliver a refusal the code already reached', async () => {
  const { safeReply } = await load();
  const text =
    'Таны лавлагаан дээр банкны хугацаа хэтэрсэн зээл байгаа тул энэ удаад боломжгүй байна.';
  assert.equal(safeReply(text, 'rejected').text, text);
});

test('it never promises the loan will come through', async () => {
  const { checkReply } = await load();
  for (const line of [
    'Таны зээл гарна.',
    'Зээл авах боломжтой байна.',
    'Батлагдах магадлал өндөр.',
  ]) {
    assert.ok(checkReply(line).length > 0, line);
  }
});

test('it keeps quiet about zero down, which is the thing they held back', async () => {
  const { checkReply } = await load();
  for (const line of [
    'Урьдчилгаагүй авах боломжтой байна.',
    'Урьдчилгаагүй болно.',
  ]) {
    assert.ok(checkReply(line).some((v) => v.rule === 'zero_down'), line);
  }
});

test('it quotes no worked-out down payment, in percent or in money', async () => {
  const { checkReply } = await load();
  assert.ok(checkReply('Танд 35% урьдчилгаа хэрэгтэй.').some((v) => v.rule === 'down_percent'));
  assert.ok(checkReply('Урьдчилгаа нь 20 хувь болно.').some((v) => v.rule === 'down_percent'));
  assert.ok(
    checkReply('Сарын төлбөр 350 820 орчим.').some((v) => v.rule === 'payment_figure')
  );
});

test('it does not ask for the registration number', async () => {
  const { checkReply } = await load();
  assert.ok(
    checkReply('Регистрийн дугаараа бичнэ үү.').some((v) => v.rule === 'registry_number')
  );
});

test('the customer naming their own down payment is not the bot quoting one', async () => {
  const { safeReply } = await load();
  // The bot has to be able to take the figure down and read it back.
  const text = 'Ойлголоо, 8 сая төгрөгийн урьдчилгаа гэж тэмдэглэлээ.';
  assert.equal(safeReply(text).violations.length, 0, text);
});

test('a violation is reported with its rule and a short excerpt only', async () => {
  const { checkReply } = await load();
  const v = checkReply('Таны зээл батлагдлаа, баяр хүргэе!');
  assert.equal(v[0].rule, 'approval');
  assert.ok(v[0].match.length <= 60);
});
