/**
 * Reading the bank statements an applicant attached.
 *
 * Run when the economist asks for it, not at submission: an eighteen-page
 * statement takes a moment to fetch and parse, and nobody is waiting on it
 * at the moment somebody presses send.
 *
 * The division of labour is the showroom's own. The parser reads the rows
 * and the code adds them up — never a model, because a thousand rows summed
 * by something that paraphrases is not a figure to lend against. What comes
 * back is a period, what came in, what went out, what looks like wages, and
 * the list of credits nobody has explained. The last of those is the point:
 * it is what the economist rings up and asks about.
 */

const cloudinary = require('cloudinary').v2;
const CreditApplication = require('../models/CreditApplication');
const ApiError = require('../utils/ApiError');
const { extractPdfText } = require('../utils/pdfText');
const { parseKhanStatement } = require('../utils/khanStatement');
const { parseAnyStatement } = require('../utils/anyStatement');
const { ask, firstJson, configured, MODEL } = require('../utils/openai');
const { redact } = require('../utils/redact');
const { summarise, normalise, BINS } = require('../utils/statementAnalysis');
const { downloadUrl } = require('./creditDocument.controller');

/** Statements run long; this is well past the eighteen pages seen so far. */
const MAX_PAGES = 60;
const MAX_CHARS = 400000;
/** Six months of transactions, scanned at a generous resolution. */
const MAX_BYTES = 25 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20000;

const fetchDocument = async (doc) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(downloadUrl(doc), { signal: controller.signal });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * What the model is asked to do, and what it is not.
 *
 * Not the arithmetic. Every figure in the reading below was computed here
 * before this was written, and the model is told so plainly — a model
 * invited to "check the totals" will recompute them from a sample and
 * contradict a correct sum. What it is asked for is the reading of the
 * descriptions, which is the part no rule gets entirely right, and a
 * second look at the shape of the thing.
 */
const REVIEW = [
  'Чи бол зээлийн эдийн засагчийн туслах. Монгол хэлээр, товч бич.',
  '',
  'Доорх тоонуудыг програм хуулганаас бодсон. Та тоо дахин бодохгүй,',
  'нийлбэр засахгүй, шинэ тоо зохиохгүй. Зөвхөн дараахыг хий:',
  '1. Гүйлгээний утгуудыг уншиж, цалин/бизнесийн орлого/зээл/шилжүүлэг',
  '   аль нь болохыг хэл. Эргэлзвэл эргэлзэж байгаагаа хэл.',
  '2. Эдийн засагчийн анхаарах ёстой зүйлийг нэрлэ: тогтворгүй орлого,',
  '   хуулга авахын өмнөх том орлого, мэдүүлээгүй зээлийн төлбөр.',
  '3. Зээл олгох эсэх шийдвэр ГАРГАХГҮЙ. "Зөвшөөрөх", "татгалзах" гэж',
  '   бүү бич. Шийдвэрийг хүн гаргана.',
  '',
  'Хариуг зөвхөн JSON-оор өг:',
  '{"notes": ["..."], "watch": ["..."], "unclear": ["..."]}',
].join('\n');

/**
 * Asks the model to look over a finished reading.
 *
 * Never fails the request. A reading the economist can see is worth more
 * than no reading at all, and the model is the part that is allowed to be
 * missing.
 */
const review = async (summary) => {
  if (!configured()) return { ok: false, reason: 'not-configured' };

  // Masked, like everything that leaves this building. The descriptions
  // are where people write their own and their customers' names.
  const facts = {
    hugatsaa: `${summary.from} - ${summary.to} (${summary.months} сар)`,
    guilgee: summary.rowCount,
    niitOrlogo: summary.credit.total,
    niitZarlaga: summary.debit.total,
    tsalin: summary.credit.salary,
    tsalinSariin: summary.salaryMonthly,
    olsonSariin: summary.earnedMonthly,
    zeelAvsan: summary.credit.loan_out,
    zeelTolson: summary.debit.loan_pay,
    ooriinDans: summary.credit.own,
    busad: summary.credit.other,
    todorhoiBish: (summary.unexplained || [])
      .slice(0, 15)
      .map((u) => ({ dun: u.amount, utga: redact(u.note) })),
  };

  const out = await ask({
    system: REVIEW,
    user: `Хуулгын тооцоо:\n${JSON.stringify(facts, null, 1)}`,
  });
  if (!out.ok) return out;

  const json = firstJson(out.text);
  if (!json) return { ok: false, reason: 'empty' };
  const list = (v) =>
    Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, 10) : [];
  return {
    ok: true,
    model: MODEL,
    notes: list(json.notes),
    watch: list(json.watch),
    unclear: list(json.unclear),
  };
};

/**
 * Why a file could not be read, in words the economist can act on.
 *
 * These were all reported as "no text in the PDF" — which is only one of
 * them, and the least likely. A file that arrived as something other than
 * a PDF and a file that was photographed want completely different things
 * doing about them.
 */
const WHY = {
  empty: 'файл хоосон ирлээ',
  'too-big': 'файл хэт том',
  'not-pdf': 'татсан агуулга PDF биш — хадгалалтын алдаа бололтой',
  password: 'нууц үгтэй PDF — хамгаалалтгүйгээр дахин хавсаргана уу',
  'no-text': 'PDF-д текст алга — зураг эсвэл сканнердсан хуулга бололтой',
  unreadable: 'PDF эвдэрсэн эсвэл уншигдахгүй байна',
};

/**
 * POST /api/credit/applications/:id/statement   (admin)
 */
const analyseStatements = async (req, res, next) => {
  try {
    const application = await CreditApplication.findById(req.params.id)
      .select('documents fullName statementBins statementBinsBy statementBinsAt')
      .lean();
    if (!application) throw new ApiError(404, 'Хүсэлт олдсонгүй');

    const files = (application.documents || []).filter((d) => d.kind === 'statement');
    if (!files.length) throw new ApiError(400, 'Банкны хуулга хавсаргаагүй байна.');

    const parts = [];
    const unreadable = [];

    for (const doc of files) {
      const buf = await fetchDocument(doc);
      if (!buf) {
        unreadable.push({
          name: doc.originalName,
          reason: `татаж чадсангүй (${fetchDocument.lastReason || 'тодорхойгүй'})`,
        });
        continue;
      }
      const text = await extractPdfText(buf, {
        maxPages: MAX_PAGES,
        maxChars: MAX_CHARS,
        maxBytes: MAX_BYTES,
      });
      if (!text.readable) {
        unreadable.push({
          name: doc.originalName,
          reason: [WHY[text.reason] || text.reason, text.detail].filter(Boolean).join(' — '),
        });
        continue;
      }

      /**
       * Khan first, because that one is read exactly: its rows are known
       * and the sum is held against the total the bank itself printed.
       * Any other bank falls to the general reader, which knows no
       * layouts and works from the balances alone.
       */
      let parsed = parseKhanStatement(text.text);
      if (!parsed.ok) parsed = parseAnyStatement(text.text);
      if (!parsed.ok) {
        unreadable.push({
          name: doc.originalName,
          reason:
            parsed.reason === 'does-not-check-out'
              ? `багана тулгалтаар таарсангүй (${parsed.agreed}/${parsed.checked} мөр)`
              : 'гүйлгээний мөр олдсонгүй',
        });
        continue;
      }
      parts.push({ name: doc.originalName, parsed });
    }

    if (!parts.length) {
      return res.json({
        success: true,
        data: { ok: false, unreadable, message: 'Нэг ч хуулгыг уншиж чадсангүй.' },
      });
    }

    /**
     * Several files are one statement.
     *
     * Banks hand these out three months at a time, so a six-month history
     * arrives as two or three PDFs. They are summed as one period — the
     * earliest start to the latest end — because a per-file average of a
     * three-month slice is not what anybody asked for.
     */
    const merged = {
      rows: parts.flatMap((p) => p.parsed.rows),
      from: parts.map((p) => p.parsed.from).filter(Boolean).sort((a, b) => a - b)[0] || null,
      to: parts.map((p) => p.parsed.to).filter(Boolean).sort((a, b) => b - a)[0] || null,
      statedCredit: parts.reduce((s, p) => s + (p.parsed.statedCredit || 0), 0),
      statedDebit: parts.reduce((s, p) => s + (p.parsed.statedDebit || 0), 0),
    };

    // Whether the figures below were held against the bank's own total,
    // or only against each line's arithmetic. The economist should know
    // which of the two they are looking at.
    const generic = parts.some((p) => p.parsed.generic);

    // What the economist has already said about these descriptions.
    const bins = Object.fromEntries(Object.entries(application.statementBins || {}));
    const summary = summarise(merged, { holder: application.fullName || '', bins });
    const opinion = await review(summary);

    res.json({
      success: true,
      data: {
        ok: true,
        files: parts.map((p) => p.name),
        unreadable,
        generic,
        summary,
        opinion,
        bins,
        binsBy: application.statementBinsBy || '',
        binsAt: application.statementBinsAt || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/credit/applications/:id/statement/bins   (admin)
 *
 * The economist says what a description actually is, and the figures are
 * worked out again from the statements with that in hand.
 *
 * Nothing is stored but the ruling: no totals, no rows. The sums are
 * always recomputed from the PDFs, so a correction can never leave a
 * figure on screen that does not follow from the documents behind it —
 * and an old ruling that no longer matches anything in the statements
 * simply stops applying.
 */
const setStatementBins = async (req, res, next) => {
  try {
    const bin = String(req.body?.bin || '');
    const notes = Array.isArray(req.body?.notes) ? req.body.notes : [];
    if (!BINS.includes(bin)) throw new ApiError(400, 'Ангилал буруу байна.');
    if (!notes.length) throw new ApiError(400, 'Нэг ч гүйлгээ сонгоогүй байна.');

    const application = await CreditApplication.findById(req.params.id).select('statementBins');
    if (!application) throw new ApiError(404, 'Хүсэлт олдсонгүй');

    for (const note of notes.slice(0, 200)) {
      const key = normalise(String(note || ''));
      if (!key) continue;
      // "other" is the absence of a ruling, not a ruling of its own, so
      // choosing it takes the entry away and the rules speak again.
      if (bin === 'other') application.statementBins.delete(key);
      else application.statementBins.set(key, bin);
    }
    application.statementBinsBy = req.user?.name || req.user?.email || '';
    application.statementBinsAt = new Date();
    await application.save();

    // Read the statements again, so what comes back is the whole picture
    // as it now stands rather than a figure patched in place.
    return analyseStatements(req, res, next);
  } catch (error) {
    return next(error);
  }
};

module.exports = { analyseStatements, setStatementBins };
