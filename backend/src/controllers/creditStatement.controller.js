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
const { summarise } = require('../utils/statementAnalysis');
const { downloadUrl } = require('./creditDocument.controller');

/** Statements run long; this is well past the eighteen pages seen so far. */
const MAX_PAGES = 60;
const MAX_CHARS = 400000;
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
 * POST /api/credit/applications/:id/statement   (admin)
 */
const analyseStatements = async (req, res, next) => {
  try {
    const application = await CreditApplication.findById(req.params.id)
      .select('documents fullName')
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
      const text = await extractPdfText(buf, { maxPages: MAX_PAGES, maxChars: MAX_CHARS });
      if (!text.readable) {
        unreadable.push({
          name: doc.originalName,
          reason: 'PDF-д текст алга — зураг эсвэл сканнердсан хуулга бололтой',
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

    const summary = summarise(merged, { holder: application.fullName || '' });

    res.json({
      success: true,
      data: {
        ok: true,
        files: parts.map((p) => p.name),
        unreadable,
        generic,
        summary,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { analyseStatements };
