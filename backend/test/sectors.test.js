const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { SECTORS, sectorLabel, isSector } = require('../src/utils/sectors');

test('every sector has a code and the words from the showroom screen', () => {
  assert.equal(SECTORS.length, 18);
  for (const s of SECTORS) {
    assert.match(s.code, /^[a-z_]+$/, s.code);
    assert.ok(s.label.length > 3, s.code);
  }
});

test('codes are unique', () => {
  const codes = SECTORS.map((s) => s.code);
  assert.equal(new Set(codes).size, codes.length);
});

test('an unknown code is not a sector and has no label', () => {
  assert.equal(isSector('nonesuch'), false);
  assert.equal(sectorLabel('nonesuch'), '');
});

test('the frontend copy has not drifted from this one', () => {
  // The customer picks from the frontend list; the economist's side reads
  // this one. A code in one and not the other is an answer that vanishes
  // between the two screens.
  const tsPath = path.join(__dirname, '..', '..', 'frontend', 'src', 'lib', 'sectors.ts');
  const ts = fs.readFileSync(tsPath, 'utf8');

  // Accept either quote style, so a formatter run cannot break this guard.
  const pairs = [
    ...ts.matchAll(/\{\s*code:\s*['"]([^'"]+)['"],\s*label:\s*['"]([^'"]+)['"]\s*\}/g),
  ].map((m) => ({ code: m[1], label: m[2] }));

  assert.equal(pairs.length, SECTORS.length, 'the two lists are different lengths');
  for (let i = 0; i < SECTORS.length; i += 1) {
    assert.equal(pairs[i].code, SECTORS[i].code, `position ${i}`);
    assert.equal(pairs[i].label, SECTORS[i].label, SECTORS[i].code);
  }
});
