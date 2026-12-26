const { summariseBadLoans } = require('./creditors');

/**
 * The two gates, as pure functions.
 *
 * They live apart from the controller for one reason: these are the lines
 * on which a real person is turned away, and a decision that can only be
 * exercised by posting a PDF at a running server with a model behind it is
 * a decision nobody can check. Here they take plain arguments, return a
 * plain object, and a test can walk every branch in a millisecond.
 *
 * Nothing in this file asks a model anything. A model's only job upstream
 * is to turn a printed page into rows; which creditor is a bank and whether
 * a number clears a floor are decided here, against the showroom's own
 * values, in ordinary JavaScript.
 */

/** What the buyer is told. Written here, by hand, never by a model. */
const SAY = {
  /**
   * Named, then advised.
   *
   * A record that says "overdue" is often a payment that was made and
   * never written back, so the useful thing to tell somebody is not only
   * that the door is shut but which door to knock on. They can ask the
   * lender, have the entry corrected, and come back — which is a real
   * road out, unlike "come back when you have paid".
   */
  cibFail: (names) =>
    `Зээлийн мэдээллийн сангийн лавлагаанаас ${names} дээр хугацаа хэтэрсэн буюу ` +
    `муу ангилалтай зээл харагдаж байна. Ийм зээлтэй бол одоогоор зээл гарах ` +
    `боломжгүй. Төлсөн хэрнээ мэдээлэл нь шинэчлэгдээгүй байх тохиолдол гардаг тул ` +
    `${names} дээр холбогдож лавлаарай. Мэдээллээ засуулсны дараа дахин илгээгээрэй.`,
  cibPassTelecom:
    'Лавлагаанд хугацаа хэтэрсэн төлбөр байгаа ч гар утас, холбооны төлбөр тул ' +
    'судалгаа үргэлжилнэ.',
  cibPassClean: 'Лавлагаа цэвэр байна. Дараагийн алхам руу орлоо.',
  cibReview:
    'Лавлагааг автоматаар бүрэн уншиж чадсангүй. Зээлийн эдийн засагч өөрөө шалгана — ' +
    'та үргэлжлүүлээд мэдээллээ үлдээнэ үү.',
  scoreFail: (value, floor) =>
    `Зээлжих зэрэглэлийн оноо тань ${value} байна. Манай шаардлага ${floor}-аас дээш ` +
    `тул одоогоор зээл гарах боломжгүй байна. Оноогоо сайжруулаад дахин хандаарай.`,
  scorePass: (value) => `Оноо ${value}. Дараагийн алхам руу орлоо.`,
  scoreReview:
    'Оноог баримтаас автоматаар уншиж чадсангүй. Зээлийн эдийн засагч шалгана — ' +
    'та үргэлжлүүлээрэй.',
};

/**
 * Gate one: the credit information bureau reference.
 *
 * `rows` is what was read off the page — only the badly classified lines.
 * `readable` is false when the document gave up no text at all.
 *
 * A bank among the bad creditors is the one hard stop the showroom stated.
 * A phone or internet arrear is not: the showroom said plainly that a
 * Unitel or Univision bill still leaves a loan possible, and the classifier
 * is what tells the two apart. A creditor nobody recognises is neither — it
 * goes to the economist rather than being guessed at in either direction.
 */
const decideCib = (rows, readable = true) => {
  if (!readable) {
    return { state: 'review', message: SAY.cibReview, detail: 'Баримт уншигдсангүй.' };
  }

  const summary = summariseBadLoans(Array.isArray(rows) ? rows : []);

  if (!summary.any) {
    return { state: 'pass', message: SAY.cibPassClean, detail: 'Муу ангилалтай зээл илрээгүй.' };
  }
  if (summary.banks.length) {
    // Rows, not names — the summary hands back whole rows.
    const names = summary.banks.map((r) => r.creditor).join(', ');
    return { state: 'fail', message: SAY.cibFail(names), detail: `Банкны муу зээл: ${names}.` };
  }
  if (summary.unknown.length) {
    return {
      state: 'review',
      message: SAY.cibReview,
      detail: `Танихгүй зээлдүүлэгч: ${summary.unknown.map((r) => r.creditor).join(', ')}.`,
    };
  }
  return {
    state: 'pass',
    message: SAY.cibPassTelecom,
    detail: `Зөвхөн холбооны төлбөр: ${summary.telecom.map((r) => r.creditor).join(', ')}.`,
  };
};

/**
 * Gate two: the rating score against the floor the showroom set.
 *
 * `declared` means the buyer typed the number because the document would
 * not give it up. A typed number never turns anybody away — somebody who
 * mistypes their own score must not lose a loan over it, and somebody who
 * inflates it meets the economist with the document attached either way.
 */
const decideScore = (value, floor, declared = false) => {
  if (!Number.isFinite(floor)) {
    return { state: 'review', message: SAY.scoreReview, detail: 'Бодлогод доод оноо алга.' };
  }
  if (!Number.isFinite(value)) {
    return { state: 'review', message: SAY.scoreReview, detail: 'Оноо уншигдсангүй.' };
  }
  if (declared) {
    return {
      state: 'review',
      message: SAY.scoreReview,
      detail: `Баримтаас уншигдсангүй. Мэдүүлсэн оноо ${value}.`,
    };
  }
  if (value >= floor) {
    return { state: 'pass', message: SAY.scorePass(value), detail: `Оноо ${value} ≥ ${floor}.` };
  }
  return {
    state: 'fail',
    message: SAY.scoreFail(value, floor),
    detail: `Оноо ${value} < ${floor}.`,
  };
};

module.exports = { decideCib, decideScore, SAY };
