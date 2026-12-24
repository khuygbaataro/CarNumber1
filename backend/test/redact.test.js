const test = require('node:test');
const assert = require('node:assert/strict');
const { redact } = require('../src/utils/redact');

test('the name is masked, whole and in parts, in either case', () => {
  const out = redact('БАТБАЯР хүлээн авав. Батбаяр Дорж шилжүүлэв.', ['Батбаяр Дорж']);
  assert.ok(!/атбаяр/i.test(out), out);
  assert.ok(!/Дорж/i.test(out), out);
});

test('a phone number is masked however it is written', () => {
  assert.match(redact('9911 2233'), /\[УТАС\]/);
  assert.match(redact('99112233'), /\[УТАС\]/);
  assert.match(redact('8800-1122'), /\[УТАС\]/);
});

test('account and card numbers are masked', () => {
  assert.match(redact('данс 501234567890'), /\[ДАНС\]/);
  assert.match(redact('5012 3456 7890 1234'), /\[КАРТ\]/);
});

test('money survives — this is the one that matters', () => {
  // A statement is read for its figures. Masking 25 800 000 as an account
  // number would corrupt the analysis the masking exists to protect.
  for (const amount of ['25 800 000', '1 800 000', '450 000', '350820', '25,800,000']) {
    const out = redact(`Дүн ${amount} төгрөг`);
    assert.ok(
      !/\[ДАНС\]|\[КАРТ\]|\[УТАС\]/.test(out),
      `${amount} was masked: ${out}`
    );
  }
});

test('a register number is masked even though nobody asks for one', () => {
  assert.match(redact('УБ12345678'), /\[РД\]/);
});

test('an email address goes too', () => {
  assert.match(redact('bat@example.com'), /\[И-МЭЙЛ\]/);
});

test('a name with regex punctuation in it does not throw', () => {
  assert.doesNotThrow(() => redact('text', ['Bat (Dorj)']));
});

test('empty and absent input come back empty, not "null"', () => {
  assert.equal(redact(null), '');
  assert.equal(redact(undefined), '');
  assert.equal(redact(''), '');
});
