const test = require('node:test');
const assert = require('node:assert/strict');
const { parseKhanStatement } = require('../src/utils/khanStatement');
const { summarise, classifyNote } = require('../src/utils/statementAnalysis');

/**
 * A page of a Khan statement, laid out exactly as a real one is.
 *
 * The figures and the name are invented. Nothing from a customer's own
 * statement belongs in a repository, and a fixture does not need it: what
 * is being pinned here is the layout, not anybody's money.
 */
const HEAD = [
  'Депозит дансны дэлгэрэнгүй хуулга',
  'Харилцагчийн нэр: БАТЫН ДОРЖ Интервал: 2026/04/01 - 2026/07/01',
  'IBAN no: MN000000000000000000',
  '№ Гүйлгээний огноо Цаг Салбар Эхний үлдэгдэл Кредит гүйлгээ Дебит гүйлгээ Эцсийн үлдэгдэл Гүйлгээний утга Харьцсан данс',
].join('\n');

const row = (n, date, amount, before, after, note) =>
  `${n}   ${date}   12:00   5916   ${before}   ${amount}   ${after}   ${note}`;

test('a statement that is not Khan is refused rather than half-read', () => {
  assert.equal(parseKhanStatement('Голомт банк, өөр хэлбэр').ok, false);
  assert.equal(parseKhanStatement('').ok, false);
});

test('every row is read, including the last one on a page', () => {
  const text = [
    HEAD,
    row(1, '2026/04/01', '100,000.00', '0.00', '100,000.00', 'ЦНД.Гарт олгох цалин'),
    // A page break: the footer follows the row instead of another row.
    'Банк энэхүү хуулгыг гаргаж өгснөөр хариуцлага хүлээхгүй болно   Хуудас 1 - 2',
    row(2, '2026/04/02', '-5,000.00', '100,000.00', '95,000.00', 'Мобайл банкны гүйлгээний хураамж'),
    'Нийт дүн:   100,000.00   -5,000.00',
  ].join('\n');

  const p = parseKhanStatement(text);
  assert.equal(p.ok, true);
  assert.equal(p.rows.length, 2, 'the row before the page footer must survive');
  assert.equal(p.from.toISOString().slice(0, 10), '2026-04-01');
  assert.equal(p.to.toISOString().slice(0, 10), '2026-07-01');
});

test('a sum that disagrees with the bank is reported, not published quietly', () => {
  const text = [
    HEAD,
    row(1, '2026/04/01', '100,000.00', '0.00', '100,000.00', 'ЦНД.Гарт олгох цалин'),
    'Нийт дүн:   999,999.00   0.00',
  ].join('\n');
  const s = summarise(parseKhanStatement(text));
  assert.equal(s.tallies.agrees, false);
});

test('borrowed money is never counted as money earned', () => {
  const text = [
    HEAD,
    row(1, '2026/04/01', '1,000,000.00', '0.00', '1,000,000.00', 'ЦНД.Гарт олгох цалин'),
    row(2, '2026/04/02', '5,000,000.00', '1,000,000.00', '6,000,000.00', 'РЛ77 соно зээл олгов'),
    'Нийт дүн:   6,000,000.00   0.00',
  ].join('\n');

  const s = summarise(parseKhanStatement(text));
  assert.equal(s.credit.total, 6000000);
  assert.equal(s.credit.salary, 1000000);
  assert.equal(s.credit.loan_out, 5000000, 'the disbursement is its own bin');
  assert.equal(s.credit.other, 0, 'and it is not left as unexplained income');
});

test('a credit nobody explained is listed for the economist, biggest first', () => {
  const text = [
    HEAD,
    row(1, '2026/04/01', '200,000.00', '0.00', '200,000.00', 'aagii'),
    row(2, '2026/04/02', '900,000.00', '200,000.00', '1,100,000.00', 't'),
    'Нийт дүн:   1,100,000.00   0.00',
  ].join('\n');

  const s = summarise(parseKhanStatement(text));
  assert.equal(s.unexplainedCount, 2);
  assert.equal(s.unexplained[0].amount, 900000);
  assert.equal(s.credit.other, 1100000);
});

test("the holder's own name marks a transfer as their own money", () => {
  assert.equal(classifyNote('Дорж-с 5890', 'БАТЫН ДОРЖ'), 'own');
  assert.equal(classifyNote('Дорж-с 5890', ''), null, 'without a name, nothing is guessed');
});

test('an unrecognised description is never binned on a hunch', () => {
  assert.equal(classifyNote('itgld 1234567890'), null);
  assert.equal(classifyNote(''), null);
});

test('a bank charge is not an expense worth reporting as debt', () => {
  assert.equal(classifyNote('Ухаалаг мэдээ үйлчилгээний хураамж'), 'fee');
  assert.equal(classifyNote('ЦНД.Гарт олгох цалин'), 'salary');
  assert.equal(classifyNote('Зээлийн төлбөр'), 'loan_pay');
});
