const crypto = require('crypto');
const CreditApplication = require('../models/CreditApplication');
const { EMPLOYMENT, STATUS } = require('../models/CreditApplication');
const Vehicle = require('../models/Vehicle');
const Settings = require('../models/Settings');
const CreditScreening = require('../models/CreditScreening');
const ApiError = require('../utils/ApiError');
const { coBorrowerRequired, isPolicyComplete } = require('../utils/downPayment');
const { isSector } = require('../utils/sectors');
const { screeningWarnings } = require('../utils/screeningWarnings');
const { assess } = require('../utils/underwriting');
const {
  confirmDocument,
  downloadUrl,
  fetchDocument,
  destroyDocument,
  CONTENT_TYPES,
  DOWNLOAD_TTL_SECONDS,
} = require('./creditDocument.controller');
const { signToken, verifyToken } = require('../utils/token');

/**
 * Taking in a credit pre-qualification request, and showing it to the one
 * person in the office who is allowed to read it.
 *
 * The rule this file is built around: nothing here tells a customer
 * anything about their application. The reply to a submission is a
 * reference number and a sentence saying somebody will ring. Whatever the
 * assessment later works out is for the economist, who decides what to say
 * and says it on the phone. A website that tells people it has declined
 * them is a website that has got it wrong in public.
 */

/** A number the customer can read down the phone. Not a secret, not an id. */
const mintReference = () => {
  // Digits only, and short: this gets said aloud and written on paper.
  const n = crypto.randomInt(0, 1000000);
  return `VC-${String(n).padStart(6, '0')}`;
};

/** Tugrik, as a whole number, or 0. Strips the spaces people type in. */
const toAmount = (value) => {
  const n = Number(String(value ?? '').replace(/[\s,]/g, ''));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
};

/**
 * POST /api/credit/applications   (public, rate-limited)
 *
 * Everything that matters is re-established here rather than trusted: the
 * car and its price come out of the database by id, the documents are
 * checked against Cloudinary, and whether an assessment can run at all is
 * decided from the saved policy. The body supplies what only the applicant
 * knows — their name, their income, their debts — and nothing else.
 */
const createApplication = async (req, res, next) => {
  try {
    const body = req.body || {};

    // --- consent, first and hard ---
    // The spec is plain about this: without it the request does not exist.
    // Checked before anything is read, so a refusal never results in income
    // figures sitting in a log line on the way to a 400.
    if (!body.consent || body.consent.given !== true) {
      throw new ApiError(400, 'Мэдээлэл ашиглах зөвшөөрөл өгөөгүй байна');
    }

    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    if (name.length < 2) throw new ApiError(400, 'Нэрээ бүрэн бичнэ үү');
    if (!/^[\d\s+()-]{6,20}$/.test(phone)) throw new ApiError(400, 'Утасны дугаар буруу байна');

    // --- the car, from the database, not from the browser ---
    const vehicle = await Vehicle.findById(String(body.vehicleId || '')).catch(() => null);
    if (!vehicle) throw new ApiError(404, 'Машин олдсонгүй');
    if (vehicle.status === 'sold') throw new ApiError(409, 'Энэ машин зарагдсан байна');

    const settings = await Settings.getSingleton();
    const policy = settings.creditPolicy || {};
    if (!policy.enabled) throw new ApiError(503, 'Онлайн зээлийн судалгаа одоогоор хаалттай байна');

    /**
     * The gates, enforced here rather than trusted from the browser.
     *
     * A screening that the code turned down cannot become an application by
     * posting the form directly, which is the only thing that makes the
     * earlier steps a gate rather than a suggestion. A request with no
     * screening at all is still allowed through — the economist's own desk
     * is a valid way in, and so is a buyer the showroom walked through by
     * hand — but it arrives with nothing filled in by the checks.
     */
    let screening = null;
    let declaredUnderwriting;
    const screeningId = String(body.screeningId || '');
    /**
     * A request with no screening is not a request.
     *
     * This endpoint is public and rate-limited, nothing more. While the
     * screening was optional, a direct POST with the field left out walked
     * straight past both gates and landed on the economist's list — which
     * is the one outcome the showroom asked to be impossible: "хэвийн бус
     * ангилалтай зээл байсан бол шууд наана нь зогсоож, эдийн засагч руу
     * ирэхгүй". The gates are only a rule if they cannot be skipped.
     *
     * The older form and chat components in the repository do not send
     * this. Neither is reachable from the site; if either is put back, it
     * has to walk the gates first, like everyone else.
     */
    if (!screeningId) {
      throw new ApiError(400, 'Шалгалт хийгдээгүй байна. Эхнээс нь дахин эхлүүлнэ үү.');
    }
    {
      screening = await CreditScreening.findOne({ sessionId: screeningId }).catch(() => null);
      if (!screening) throw new ApiError(404, 'Шалгалтын сесс олдсонгүй.');
      if (screening.submittedReference) {
        throw new ApiError(409, 'Энэ хүсэлт аль хэдийн илгээгдсэн байна.');
      }
      if (screening.cib.state === 'fail' || screening.score.state === 'fail') {
        throw new ApiError(403, 'Шалгалтыг давж чадаагүй тул хүсэлт илгээх боломжгүй.');
      }
      if (screening.cib.state === 'none' || screening.score.state === 'none') {
        throw new ApiError(409, 'Шалгалтын алхмуудыг дуусгана уу.');
      }
      if (String(screening.vehicleId) !== String(vehicle._id)) {
        throw new ApiError(409, 'Шалгалт өөр машин дээр хийгдсэн байна.');
      }
    }

    // --- what they told us ---
    const employment = EMPLOYMENT.includes(body.employment) ? body.employment : 'other';
    const declared = {
      employment,
      tenureMonths: Math.min(toAmount(body.tenureMonths), 1200),
      monthlyIncome: toAmount(body.monthlyIncome),
      monthlyDebt: toAmount(body.monthlyDebt),
      termMonths: Math.min(toAmount(body.termMonths), 120),
      creditScore:
        body.creditScore === '' || body.creditScore == null
          ? null
          : Math.min(toAmount(body.creditScore), 1000),
      downAmount: toAmount(body.downAmount),
      // A code off the showroom's own list or nothing. Free text here
      // would leave the economist reading eighteen spellings of "худалдаа".
      sector: isSector(String(body.sector || '')) ? String(body.sector) : '',
      activity: String(body.activity || '').trim().slice(0, 600),
      arrears: String(body.declaredArrears || '').trim().slice(0, 400),
    };
    if (declared.monthlyIncome <= 0) throw new ApiError(400, 'Сарын орлогоо бичнэ үү');

    // --- the files, as Cloudinary has them rather than as claimed ---
    const retentionDays = Number(policy.documentRetentionDays);
    const purgeAfter = Number.isFinite(retentionDays)
      ? new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000)
      : null;

    const submitted = Array.isArray(body.documents) ? body.documents.slice(0, 8) : [];
    const documents = [];
    for (const item of submitted) {
      const doc = await confirmDocument({
        publicId: item?.publicId,
        kind: item?.kind,
        bank: item?.bank,
        originalName: item?.originalName,
      });
      if (doc) documents.push({ ...doc, purgeAfter });
    }

    // --- where this goes next ---
    // An assessment needs every one of these. Missing any, the application
    // is still accepted and still reaches the economist — it just arrives
    // without a figure attached, which is how it arrived before any of this
    // was built. Refusing the customer because the showroom has not filled
    // in a settings page would be the wrong end of the stick entirely.
    // Which road it came in by, and the conversation if there was one.
    // Capped: a transcript is context for a person, not an archive, and
    // the browser is the one sending it.
    const source = body.source === 'chat' ? 'chat' : 'form';
    const transcript =
      source === 'chat' && Array.isArray(body.transcript)
        ? body.transcript.slice(-80).map((m) => ({
            role: m?.role === 'assistant' ? 'assistant' : 'user',
            content: String(m?.content || '').slice(0, 2000),
          }))
        : [];

    /**
     * Carry the gates' reading onto the application.
     *
     * Without this the economist opens a blank form and a note saying no
     * check was run, while the two documents the buyer uploaded sit on a
     * screening record nobody will ever open. Three things move across:
     * the verdicts verbatim, the two files, and a first draft of the
     * economist's own record that they are free to correct.
     */
    let screeningRecord = undefined;
    if (screening) {
      screeningRecord = {
        at: screening.cib.at || screening.createdAt || new Date(),
        cib: {
          state: screening.cib.state,
          message: screening.cib.message,
          detail: screening.cib.detail,
          badLoans: (screening.cib.badLoans || []).map((r) => ({
            creditor: r.creditor,
            classification: r.classification,
          })),
          loans: (screening.cib.loans || []).map((r) => ({
            creditor: r.creditor,
            classification: r.classification,
            amount: r.amount ?? null,
            overdueDays: r.overdueDays ?? null,
            closed: Boolean(r.closed),
            bad: Boolean(r.bad),
          })),
          issuedAt: screening.cib.issuedAt || null,
          readMode: screening.cib.readMode || '',
        },
        score: {
          state: screening.score.state,
          message: screening.score.message,
          detail: screening.score.detail,
          value: screening.score.value,
          declared: Boolean(screening.score.declared),
          band: screening.score.band || '',
          asOf: screening.score.asOf || null,
          totalLoans: screening.score.totalLoans ?? null,
          overdueLoans: screening.score.overdueLoans ?? null,
          readMode: screening.score.readMode || '',
        },
      };

      // The reference and the score report, which the gates stored and the
      // application otherwise never hears about.
      for (const kind of ['cib', 'score']) {
        const g = screening[kind];
        if (g.publicId) {
          /**
           * The format comes from the stored id, which ends in the real
           * extension. It used to be written down as 'pdf' whatever had
           * been uploaded, so a reference photographed on a phone was
           * served to the economist as a PDF and opened as nothing.
           */
          const ext = (String(g.publicId).match(/\.([a-z0-9]+)$/i) || [])[1];
          documents.push({
            kind,
            publicId: g.publicId,
            originalName: g.originalName || '',
            bytes: g.bytes || 0,
            format: (ext || 'pdf').toLowerCase(),
          });
        }
      }

      /**
       * A first draft of the economist's record, from what was read.
       *
       * `pulled` is true because a reference really was supplied. The two
       * flags below are the machine's reading of it and the economist may
       * disagree — that is why this is a draft in their fields rather than
       * a verdict in a field of its own.
       */
      const rows = screeningRecord.cib.badLoans;
      declaredUnderwriting = {
        cib: {
          pulled: true,
          hasBadLoans: rows.length > 0,
          badLoansTelecomOnly: screening.cib.state === 'pass' && rows.length > 0,
          badLoans: rows.map((r) => ({ creditor: r.creditor, amount: null })),
          note: screening.cib.detail || '',
          at: screeningRecord.at,
        },
        // Only a score the document itself gave up. A typed one is a claim,
        // and the economist's field is for what was verified.
        score: screening.score.declared ? null : screening.score.value,
        business: { sector: declared.sector || '', note: declared.activity || '' },
        vehicleValuation: null,
      };
    }

    const configured = isPolicyComplete(policy);

    const docsRejected = Math.max(0, submitted.length - documents.length);

    const hasStatement = documents.some((d) => d.kind === 'statement');
    const reference = mintReference();

    /**
     * A thin down payment is worth a word about a second borrower.
     *
     * The price is the showroom's, not the browser's — the buyer may edit
     * the amount they intend to put down, never what the car costs. Below
     * the share the house has set, the buyer is offered a link to pass on
     * and told it improves their chances. The request does not wait for
     * it: it reaches the economist now, as a complete request.
     */
    const price = Number(vehicle.price) || 0;
    // The written form calls it downPayment; the chat, which is not on the
    // site at present, called it downAmount. Both mean the same thing and
    // both are the buyer's intention, so both are read.
    const stated = body.downPayment ?? body.downAmount;
    const downPayment = Math.max(0, Math.min(Number(stated) || 0, price));
    const downPercent = price > 0 ? (downPayment / price) * 100 : 0;
    const floor = Number(policy.coBorrowerBelowPercent);
    const needsCoBorrower = coBorrowerRequired({ price, downPayment, floorPercent: floor });

    let analysisState = 'pending';
    let analysisNote = '';
    if (!configured) {
      analysisState = 'manual';
      analysisNote = 'Урьдчилгааны тооцоог зээлийн эдийн засагч гаргана.';
    } else if (!hasStatement) {
      analysisState = 'manual';
      analysisNote = 'Банкны хуулга хавсаргаагүй тул гараар шалгах шаардлагатай.';
    }

    const application = await CreditApplication.create({
      applicant: { name, phone },
      consent: {
        given: true,
        at: new Date(),
        // The wording that was on screen, kept verbatim. Trimmed only for
        // length, never rewritten.
        text: String(body.consent.text || '').slice(0, 1000),
      },
      vehicle: {
        id: String(vehicle._id),
        name: `${vehicle.brand} ${vehicle.model} ${vehicle.year}`.trim(),
        price: vehicle.price,
      },
      wantsZeroDown: Boolean(body.wantsZeroDown),
      downPayment,
      ...(needsCoBorrower
        ? {
            coBorrower: {
              suggested: true,
              token: crypto.randomUUID().replace(/-/g, ''),
              invitedAt: new Date(),
            },
          }
        : {}),
      source,
      transcript,
      declared,
      documents,
      docsRejected,
      ...(screeningRecord ? { screening: screeningRecord } : {}),
      ...(declaredUnderwriting ? { underwriting: declaredUnderwriting } : {}),
      analysisState,
      analysisNote,
      status: 'new',
      history: [
        {
          by: 'system',
          action: 'created',
          detail:
            `${reference} · ${documents.length} баримт · ` +
            `${source === 'chat' ? 'чатаар' : 'маягтаар'}`,
        },
      ],
      internalNote: reference,
    });

    /**
     * Spend the screening.
     *
     * The guard above refuses a session that already carries a reference,
     * but nothing was ever writing one — so one cleared walk could be
     * submitted again and again, each time arriving as a fresh request on
     * the economist's list. Written after the application exists, so a
     * failure here costs a duplicate rather than a lost request.
     */
    if (screening) {
      await CreditScreening.updateOne(
        { _id: screening._id },
        { $set: { submittedReference: reference } }
      ).catch(() => {});
    }

    // The whole of the reply. No figures, no assessment, no echo of what
    // was sent — a browser that shows the applicant their own income back
    // is a browser extension away from showing it to somebody else.
    res.status(201).json({
      success: true,
      data: {
        reference,
        id: String(application._id),
        // The invitation, so the buyer can pass it on while they are still
        // sitting here. Said once; it is not stored anywhere they can go
        // back and find it.
        coBorrower: needsCoBorrower
          ? {
              suggested: true,
              token: application.coBorrower.token,
              downPercent: Math.round(downPercent * 10) / 10,
              floor,
            }
          : { suggested: false },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/credit/applications   (admin)
 *
 * The list, without the documents. Nobody browsing a table needs file ids
 * in the payload, so they are not in it.
 */
const listApplications = async (req, res, next) => {
  try {
    const filter = {};
    if (STATUS.includes(req.query.status)) filter.status = req.query.status;

    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const [items, total, counts] = await Promise.all([
      CreditApplication.find(filter)
        .select('-documents -analysis')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      CreditApplication.countDocuments(filter),
      CreditApplication.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);

    res.json({
      success: true,
      data: items,
      meta: {
        total,
        page,
        limit,
        counts: counts.reduce((acc, row) => ({ ...acc, [row._id]: row.n }), {}),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/credit/applications/:id   (admin)
 *
 * One application with everything on it, and a fresh link per document.
 * The links are minted on this request and die with it, so reloading the
 * page is how you get working links — there is nothing to bookmark and
 * nothing in the database to leak.
 */
const getApplication = async (req, res, next) => {
  try {
    const application = await CreditApplication.findById(req.params.id).lean();
    if (!application) throw new ApiError(404, 'Хүсэлт олдсонгүй');

    /**
     * The id, not a link.
     *
     * A download link signed when the page loads is dead ten minutes
     * later, and an economist reading a file does not click within ten
     * minutes of opening it — they read the figures first, then go for the
     * document, and were met with "Stale request". The link is now minted
     * when the button is pressed, which is the only moment it is needed.
     */
    /**
     * Documents are addressed by position, not by id, because the schema
     * stores them with `_id: false` and they have none. Reading one off
     * anyway gave every row the string "undefined", so every button asked
     * for the same document and the server answered with the first one —
     * the bank statement, whichever file the economist had clicked.
     */
    const documents = (application.documents || []).map((doc, i) => ({
      id: String(i),
      kind: doc.kind,
      bank: doc.bank,
      format: doc.format,
      bytes: doc.bytes,
      originalName: doc.originalName,
      uploadedAt: doc.uploadedAt,
      purgeAfter: doc.purgeAfter,
    }));

    // The four gates, run live against today's policy rather than stored.
    // Nothing is written back, so changing a limit changes this page and
    // no record with it — and the customer never sees any of it.
    const settings = await Settings.findOne().lean();
    const review = assess(application, settings?.creditPolicy);

    /**
     * Notes beside the evidence, computed fresh for the same reason.
     *
     * These never refuse anybody and are never stored: they are what a
     * careful reader would say out loud about the pair of documents.
     */
    const documentWarnings = screeningWarnings(application.screening);
    if (application.docsRejected > 0) {
      documentWarnings.unshift(
        `Үйлчлүүлэгч ${application.docsRejected} файл хавсаргасан боловч хадгалагдаагүй байна. ` +
          'Дахин илгээхийг хүснэ үү.'
      );
    }

    res.json({
      success: true,
      data: {
        ...application,
        documents,
        review,
        documentWarnings,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * One document of an application, by its position in the list.
 *
 * Anything that is not a whole number inside the list is nobody's
 * document, and is refused rather than quietly rounded to one.
 */
const documentAt = (application, raw) => {
  /**
   * The second borrower's files live in their own array, so their
   * positions collide with the first borrower's. A 'co-' prefix says
   * which list the number counts in, and it survives the trip through
   * the ticket, which carries the whole string.
   */
  const key = String(raw);
  const co = key.startsWith('co-');
  const list = co ? application?.coBorrower?.documents || [] : application?.documents || [];
  const i = Number(co ? key.slice(3) : key);
  if (!Number.isInteger(i) || i < 0 || i >= list.length) return null;
  return list[i];
};

/**
 * GET /api/credit/applications/:id/documents/:docId/link   (admin)
 *
 * One fresh, short-lived link for one document, handed over at the moment
 * somebody asks for it. Short-lived is the point: the link carries its own
 * authority, so it should outlive the click and nothing more.
 */
const getDocumentLink = async (req, res, next) => {
  try {
    const application = await CreditApplication.findById(req.params.id)
      .select('documents coBorrower.documents')
      .lean();
    if (!application) throw new ApiError(404, 'Хүсэлт олдсонгүй');

    const doc = documentAt(application, req.params.docIndex);
    if (!doc) throw new ApiError(404, 'Баримт олдсонгүй');

    /**
     * A ticket for this one document, good for a few minutes.
     *
     * The economist's browser cannot put an Authorization header on a new
     * tab, so the authority has to travel in the address. It is scoped to a
     * single document and expires on its own, which is the shape the
     * showroom asked for: only a member of staff opens the file, and only
     * through a link with a clock on it.
     */
    const ticket = signToken(
      { doc: String(req.params.docIndex), app: String(req.params.id) },
      '10m'
    );
    res.json({ success: true, data: { ticket } });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/credit/applications/:id/documents/:docId/view?t=…
 *
 * Shows the document instead of handing it over. Cloudinary's own download
 * endpoint marks everything as an attachment, so a bureau reference arrived
 * on the economist's disk as a nameless file that nothing would open. Here
 * the server fetches the bytes and says plainly what they are, so the PDF
 * opens in the browser's viewer in a tab of its own.
 */
const viewDocument = async (req, res, next) => {
  try {
    let claim;
    try {
      claim = verifyToken(String(req.query.t || ''));
    } catch {
      throw new ApiError(401, 'Линкийн хугацаа дууссан байна. Хуудсаа сэргээнэ үү.');
    }
    if (claim.doc !== String(req.params.docIndex) || claim.app !== String(req.params.id)) {
      throw new ApiError(403, 'Хандах эрхгүй байна.');
    }

    const application = await CreditApplication.findById(req.params.id)
      .select('documents coBorrower.documents')
      .lean();
    const doc = documentAt(application, req.params.docIndex);
    if (!doc) throw new ApiError(404, 'Баримт олдсонгүй');

    const buf = await fetchDocument(doc);
    if (!buf) throw new ApiError(502, 'Файлыг татаж чадсангүй.');

    /** A file name is user input; quotes and line breaks have no business
     *  in a header. */
    const name = String(doc.originalName || `${doc.kind}.${doc.format}`)
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 100);

    res.setHeader('Content-Type', CONTENT_TYPES[doc.format] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${name}"`);
    res.setHeader('Content-Length', String(buf.length));
    // Nobody's bank statement belongs in a shared cache, or in a cache at all.
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(buf);
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/credit/applications/:id   (admin)
 *
 * Status and the economist's note. Every change writes a history line with
 * who made it — the spec asks for that, and it is also the only way to
 * answer later what the showroom knew and when.
 */
const updateApplication = async (req, res, next) => {
  try {
    const application = await CreditApplication.findById(req.params.id);
    if (!application) throw new ApiError(404, 'Хүсэлт олдсонгүй');

    const actor = {
      by: String(req.user?._id || 'unknown'),
      byEmail: String(req.user?.email || ''),
    };
    const entries = [];

    if (req.body?.status !== undefined) {
      if (!STATUS.includes(req.body.status)) throw new ApiError(400, 'Төлөв буруу байна');
      if (req.body.status !== application.status) {
        entries.push({
          ...actor,
          action: 'status',
          detail: `${application.status} → ${req.body.status}`,
        });
        application.status = req.body.status;
      }
    }

    if (req.body?.internalNote !== undefined) {
      application.internalNote = String(req.body.internalNote).slice(0, 4000);
      // The note itself is not copied into the trail. It can hold anything
      // the economist typed, and the trail is the part that gets exported.
      entries.push({ ...actor, action: 'note' });
    }

    // --- what the economist found out ---
    // Each of these moves a gate, so each one is written into the trail by
    // name. Who said the bureau file was clean is exactly the sort of thing
    // somebody asks about six months later.
    const u = req.body?.underwriting;
    if (u && typeof u === 'object') {
      if (u.cib && typeof u.cib === 'object') {
        const before = application.underwriting.cib.pulled;
        application.underwriting.cib.pulled = Boolean(u.cib.pulled);
        application.underwriting.cib.hasBadLoans = Boolean(u.cib.hasBadLoans);
        application.underwriting.cib.badLoansTelecomOnly = Boolean(u.cib.badLoansTelecomOnly);
        application.underwriting.cib.note = String(u.cib.note || '').slice(0, 2000);
        // Who lent it. The gate classifies these itself, which is why they
        // are stored rather than reduced to the tick box above.
        application.underwriting.cib.badLoans = (
          Array.isArray(u.cib.badLoans) ? u.cib.badLoans : []
        )
          .slice(0, 30)
          .map((row) => ({
            creditor: String(row?.creditor || '').trim().slice(0, 120),
            amount: Number.isFinite(Number(row?.amount)) ? Number(row.amount) : null,
          }))
          .filter((row) => row.creditor);
        if (!before && application.underwriting.cib.pulled) {
          application.underwriting.cib.at = new Date();
        }
        entries.push({
          ...actor,
          action: 'cib',
          detail: application.underwriting.cib.pulled
            ? `${application.underwriting.cib.hasBadLoans ? 'муу ангилалтай зээлтэй' : 'цэвэр'}${
                application.underwriting.cib.badLoansTelecomOnly ? ' (зөвхөн холбооны)' : ''
              }`
            : 'аваагүй',
        });
      }
      if (u.score !== undefined) {
        const score = u.score === '' || u.score === null ? null : Number(u.score);
        if (score !== null && (!Number.isFinite(score) || score < 0 || score > 1000)) {
          throw new ApiError(400, 'Зээлжих зэрэглэлийн оноо буруу байна');
        }
        application.underwriting.score = score;
        entries.push({ ...actor, action: 'score', detail: score === null ? 'хоосон' : String(score) });
      }
      if (u.business && typeof u.business === 'object') {
        application.underwriting.business.sector = String(u.business.sector || '').slice(0, 120);
        application.underwriting.business.note = String(u.business.note || '').slice(0, 4000);
        entries.push({
          ...actor,
          action: 'business',
          detail: application.underwriting.business.sector || 'хоосон',
        });
      }
      if (u.vehicleValuation !== undefined) {
        const value =
          u.vehicleValuation === '' || u.vehicleValuation === null
            ? null
            : Number(u.vehicleValuation);
        if (value !== null && (!Number.isFinite(value) || value < 0)) {
          throw new ApiError(400, 'Машины үнэлгээ буруу байна');
        }
        application.underwriting.vehicleValuation = value;
        entries.push({
          ...actor,
          action: 'valuation',
          detail: value === null ? 'хоосон' : String(value),
        });
      }
    }

    if (entries.length) application.history.push(...entries);
    await application.save();

    res.json({ success: true, data: application });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/credit/applications/:id   (admin)
 *
 * Takes the uploaded files with it. A record removed from Mongo while its
 * bank statements stay in Cloudinary is the worst of both — no way to find
 * them, and they are still there.
 */
const deleteApplication = async (req, res, next) => {
  try {
    const application = await CreditApplication.findById(req.params.id);
    if (!application) throw new ApiError(404, 'Хүсэлт олдсонгүй');

    for (const doc of application.documents || []) {
      await destroyDocument(doc.publicId);
    }
    await application.deleteOne();

    res.json({ success: true, message: 'Устгалаа' });
  } catch (error) {
    next(error);
  }
};

/**
 * The files of one walk through the gates: what was uploaded at the end,
 * plus the reference and the score report the gates themselves stored.
 *
 * This mirrors what the main application does inline, where the same loop
 * also drafts the economist's record and cannot be lifted out without
 * taking that with it.
 */
const collectDocuments = async (submitted, screening, purgeAfter = null) => {
  const sent = Array.isArray(submitted) ? submitted.slice(0, 8) : [];
  const documents = [];
  for (const item of sent) {
    const doc = await confirmDocument({
      publicId: item?.publicId,
      kind: item?.kind,
      bank: item?.bank,
      originalName: item?.originalName,
    });
    if (doc) documents.push({ ...doc, purgeAfter });
  }

  for (const kind of ['cib', 'score']) {
    const g = screening?.[kind];
    if (g?.publicId) {
      // The extension lives in the stored id; writing 'pdf' over the top
      // of it served photographs as PDFs that opened as nothing.
      const ext = (String(g.publicId).match(/\.([a-z0-9]+)$/i) || [])[1];
      documents.push({
        kind,
        publicId: g.publicId,
        originalName: g.originalName || '',
        bytes: g.bytes || 0,
        format: (ext || 'pdf').toLowerCase(),
      });
    }
  }

  return { documents, docsRejected: Math.max(0, sent.length - documents.length) };
};

/**
 * GET /api/credit/coborrower/:token   (public)
 *
 * What the second borrower needs to see before they start: which car,
 * who asked them, and whether the invitation is still open.
 *
 * Nothing of the first borrower's file is here — not their income, not
 * their documents, not their score. They asked somebody to co-sign, not
 * to read their bank statements. The first name is enough for the person
 * to know the invitation is genuine.
 */
const getCoBorrowerInvite = async (req, res, next) => {
  try {
    const token = String(req.params.token || '');
    if (token.length < 16) throw new ApiError(404, 'Линк олдсонгүй');

    const application = await CreditApplication.findOne({ 'coBorrower.token': token })
      .select('vehicle applicant coBorrower')
      .lean();
    if (!application) throw new ApiError(404, 'Линк олдсонгүй эсвэл хүчингүй болсон байна');

    res.json({
      success: true,
      data: {
        vehicleId: application.vehicle?.id || '',
        vehicleName: application.vehicle?.name || '',
        invitedBy: String(application.applicant?.name || '').split(/\s+/)[0] || '',
        filled: Boolean(application.coBorrower?.filledAt),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/credit/coborrower/:token   (public)
 *
 * The second borrower's own walk through the same gates, attached to the
 * request that invited them.
 *
 * The gates are not relaxed for them. A co-borrower carrying bad loans or
 * a score under the floor is not help, and letting them past because
 * somebody else vouched for them would make the whole order decorative.
 * Once they are in, the request stops waiting and goes to the economist,
 * who weighs the two together.
 */
const submitCoBorrower = async (req, res, next) => {
  try {
    const body = req.body || {};
    const token = String(req.params.token || '');
    if (token.length < 16) throw new ApiError(404, 'Линк олдсонгүй');
    if (!body.consent || body.consent.given !== true) {
      throw new ApiError(400, 'Мэдээлэл ашиглах зөвшөөрөл өгөөгүй байна');
    }

    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    if (name.length < 2) throw new ApiError(400, 'Нэрээ бүрэн бичнэ үү');
    if (!/^[\d\s+()-]{6,20}$/.test(phone)) throw new ApiError(400, 'Утасны дугаар буруу байна');

    const application = await CreditApplication.findOne({ 'coBorrower.token': token });
    if (!application) throw new ApiError(404, 'Линк олдсонгүй эсвэл хүчингүй болсон байна');
    if (application.coBorrower.filledAt) {
      throw new ApiError(409, 'Энэ линк аль хэдийн бөглөгдсөн байна.');
    }

    const screeningId = String(body.screeningId || '');
    if (!screeningId) {
      throw new ApiError(400, 'Шалгалт хийгдээгүй байна. Эхнээс нь дахин эхлүүлнэ үү.');
    }
    const screening = await CreditScreening.findOne({ sessionId: screeningId }).catch(() => null);
    if (!screening) throw new ApiError(404, 'Шалгалтын сесс олдсонгүй.');
    if (screening.submittedReference) {
      throw new ApiError(409, 'Энэ шалгалт аль хэдийн илгээгдсэн байна.');
    }
    if (screening.cib?.state === 'fail' || screening.score?.state === 'fail') {
      throw new ApiError(422, 'Хамтран зээлдэгчийн шалгалт давсангүй.');
    }

    const settings = await Settings.getSingleton();
    const retentionDays = Number(settings.creditPolicy?.documentRetentionDays);
    const purgeAfter = Number.isFinite(retentionDays)
      ? new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000)
      : null;
    const { documents, docsRejected } = await collectDocuments(
      body.documents,
      screening,
      purgeAfter
    );

    application.coBorrower.fullName = name;
    application.coBorrower.phone = phone;
    application.coBorrower.sector = String(body.sector || '').slice(0, 120);
    application.coBorrower.activity = String(body.activity || '').slice(0, 2000);
    application.coBorrower.tenureMonths = Math.max(0, Number(body.tenureMonths) || 0);
    application.coBorrower.monthlyIncome = Math.max(0, Number(body.monthlyIncome) || 0);
    application.coBorrower.monthlyDebt = Math.max(0, Number(body.monthlyDebt) || 0);
    application.coBorrower.creditScore =
      body.creditScore == null ? null : Number(body.creditScore);
    application.coBorrower.consent = {
      given: true,
      at: new Date(),
      text: String(body.consent.text || '').slice(0, 1000),
    };
    application.coBorrower.documents = documents;
    application.coBorrower.screening = {
      cib: screening.cib || null,
      score: screening.score || null,
    };
    application.coBorrower.filledAt = new Date();
    // Spent. The link opens nothing now, which is also how it is withdrawn.
    application.coBorrower.token = '';

    // It was only ever waiting for this.
    if (application.status === 'coborrower_waiting') application.status = 'new';
    application.history.push({
      by: 'system',
      action: 'coborrower_filled',
      detail: `${name} · ${documents.length} баримт${docsRejected ? ` · ${docsRejected} файл хадгалагдсангүй` : ''}`,
    });
    await application.save();

    await CreditScreening.updateOne(
      { _id: screening._id },
      { $set: { submittedReference: `CO-${application.internalNote || ''}` } }
    ).catch(() => {});

    res.status(201).json({ success: true, data: { ok: true } });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCoBorrowerInvite,
  submitCoBorrower,
  viewDocument,
  createApplication,
  listApplications,
  getApplication,
  getDocumentLink,
  updateApplication,
  deleteApplication,
};
