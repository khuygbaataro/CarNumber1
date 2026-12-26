const mongoose = require('mongoose');

/**
 * One customer's request to be pre-qualified for a car on credit.
 *
 * Deliberately NOT a Lead. A lead is a name and a phone number that a
 * salesperson rings back; this carries income, debts and bank statements,
 * is read by one person in the office rather than the sales floor, and has
 * to be disposed of on a schedule. Keeping the two apart is what lets the
 * leads list stay open on a shared screen.
 *
 * Nothing here is an answer to the customer. `assessment` is a draft the
 * code produced; `status` is where a person has taken it. The two are
 * stored apart on purpose — see status below.
 */

/** What the showroom has been told the applicant does for a living. */
const EMPLOYMENT = [
  'salaried', // цалинтай ажилтан
  'public', // төрийн албан хаагч
  'business', // өөрийн бизнес
  'freelance', // хувиараа хөдөлмөр эрхлэгч
  'pension', // тэтгэвэр
  'other',
];

/**
 * Where a person has taken the request. Only a person moves this — see
 * the controller; there is no path that sets `approved` or `declined` from
 * a calculation, and there is not meant to be one.
 */
const STATUS = [
  'coborrower_waiting', // хамтран зээлдэгч хүлээгдэж байна
  'new', // шинэ
  'reviewing', // шалгаж байна
  'needs_documents', // нэмэлт материал хэрэгтэй
  'in_committee', // хуралд орсон
  'approved', // зөвшөөрсөн
  'declined', // татгалзсан
  'contracted', // гэрээ хийсэн
];

/**
 * Where the machine has got to, which is a different question from where
 * the person has. A request can sit in `reviewing` for a week while its
 * analysis is long since `done`, and an analysis that fell over does not
 * move the request out of `new`.
 *
 * `manual` is the state this reaches whenever the code declines to answer:
 * no policy configured, no parser for the bank, a statement that would not
 * read. It is not an error — it is the request going to a human, which is
 * where it would have gone anyway before any of this existed.
 */
const ANALYSIS = ['pending', 'running', 'done', 'failed', 'manual'];

/**
 * A file the applicant uploaded, by reference only.
 *
 * `publicId` is a Cloudinary id under an authenticated, non-public folder.
 * There is no URL field and there should never be one: a URL in a document
 * is a URL in a database export, in a log line, and in whatever a browser
 * extension decides to do with the page. Links are minted on demand, for
 * minutes at a time, by the admin endpoint.
 */
const documentSchema = new mongoose.Schema(
  {
    /**
     * 'cib' is the credit information bureau reference — the first thing
     * the office reads and the one the whole order of checks turns on. It
     * arrived later than the other two because the written form predates
     * the showroom spelling out their real sequence.
     */
    kind: { type: String, enum: ['cib', 'statement', 'score'], required: true },
    /** Which bank the statement is from, when the applicant said. */
    bank: { type: String, default: '' },
    publicId: { type: String, required: true },
    resourceType: { type: String, default: 'raw' },
    format: { type: String, default: '' },
    bytes: { type: Number, default: 0 },
    /** For the economist's eyes only — what the file was called. */
    originalName: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
    /** When the retention sweep may delete it. Null until policy is set. */
    purgeAfter: { type: Date, default: null },
  },
  { _id: false }
);

/** One line of the audit trail. Append-only; nothing edits these. */
const historySchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    /** The admin user's id, or 'system' for what the code did itself. */
    by: { type: String, default: 'system' },
    byEmail: { type: String, default: '' },
    action: { type: String, default: '' },
    detail: { type: String, default: '' },
  },
  { _id: false }
);

const creditApplicationSchema = new mongoose.Schema(
  {
    // --- who ---
    applicant: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
    },

    /**
     * Consent, with the wording that was on screen when they gave it.
     *
     * Storing the text rather than a version number means a question six
     * months from now about what somebody agreed to is answered by reading
     * the record, not by checking out the repository at the right commit.
     */
    consent: {
      given: { type: Boolean, required: true },
      at: { type: Date, default: Date.now },
      text: { type: String, default: '' },
    },

    // --- which car ---
    // A snapshot, because the price moves and the car gets sold. What the
    // assessment was run against has to stay readable afterwards.
    vehicle: {
      id: { type: String, default: '', index: true },
      name: { type: String, default: '' },
      price: { type: Number, default: 0 },
    },
    /** They ticked "урьдчилгаагүй авах" on the car page. A wish, not a term. */
    /**
     * 'form' — the four-step written form. 'chat' — the assistant on the
     * car page. Kept because the two collect the same facts by different
     * roads, and an economist reading a terse file should know which.
     */
    source: { type: String, enum: ['form', 'chat'], default: 'form' },
    /** The transcript, when a chat produced this. Copied off the chat
     * session so the context survives that session expiring. */
    transcript: {
      type: [{ role: String, content: String, _id: false }],
      default: [],
    },
    wantsZeroDown: { type: Boolean, default: false },

    /**
     * What the buyer says they will put down, in tugrik.
     *
     * The field arrives filled with the figure the car page quotes and the
     * buyer may change it, zero included. It is their intention, not a
     * term — but it decides whether the house's co-borrower rule applies,
     * so it is kept as given rather than recomputed from a percentage.
     */
    downPayment: { type: Number, default: 0, min: 0 },

    /**
     * The second borrower, suggested when the down payment is thin.
     *
     * A suggestion, not a condition. The showroom's experience is that a
     * small down payment with somebody signing alongside gets through
     * more often, and that is worth saying to a buyer — but the request
     * goes to the economist either way, and nobody is stopped at a form
     * for declining to involve a relative.
     *
     * The link is a secret of its own rather than a signed ticket: it has
     * to survive until somebody who is not at this computer gets round to
     * filling it in, and it has to be possible to take it away again.
     * Clearing the token is how an invitation is withdrawn.
     */
    coBorrower: {
      suggested: { type: Boolean, default: false },
      token: { type: String, default: '', index: true },
      invitedAt: { type: Date, default: null },
      filledAt: { type: Date, default: null },
      fullName: { type: String, default: '' },
      phone: { type: String, default: '' },
      sector: { type: String, default: '' },
      activity: { type: String, default: '' },
      tenureMonths: { type: Number, default: 0, min: 0 },
      monthlyIncome: { type: Number, default: 0, min: 0 },
      monthlyDebt: { type: Number, default: 0, min: 0 },
      creditScore: { type: Number, default: null },
      consent: {
        given: { type: Boolean, default: false },
        text: { type: String, default: '' },
        at: { type: Date, default: null },
      },
      documents: { type: [documentSchema], default: [] },
      screening: { type: mongoose.Schema.Types.Mixed, default: null },
    },

    /**
     * How many files the buyer sent that never made it into storage.
     *
     * A document that fails to confirm used to disappear without a word, so
     * an application could arrive looking as though no statement had ever
     * been attached. The economist needs to know the difference between a
     * buyer who sent nothing and a buyer whose file was lost.
     */
    docsRejected: { type: Number, default: 0 },

    // --- what they told us (step 2) ---
    declared: {
      employment: { type: String, enum: EMPLOYMENT, default: 'other' },
      tenureMonths: { type: Number, default: 0, min: 0 },
      /** Net, per month, in tugrik. */
      monthlyIncome: { type: Number, default: 0, min: 0 },
      /** Everything they already pay monthly on other loans. */
      monthlyDebt: { type: Number, default: 0, min: 0 },
      /** The term they asked for. What the maths uses is settled in the policy. */
      termMonths: { type: Number, default: 0, min: 0 },
      /**
       * What they can put down, as they said it. The arithmetic ignores
       * this — it works out what is needed — but an economist ringing
       * somebody wants to know what the person thought they could manage.
       */
      downAmount: { type: Number, default: 0 },
      /** Чиглэл, from the showroom's own list. A code, not free text. */
      sector: { type: String, default: '', trim: true },
      /** What they actually do and where the money comes from, their words. */
      activity: { type: String, default: '' },
      /** Overdue debts they volunteered. Their account, not the bureau's. */
      arrears: { type: String, default: '' },
      /** Their own reading of their credit score. Checked against the file. */
      creditScore: { type: Number, default: null },
    },

    // --- what they sent (step 3) ---
    documents: { type: [documentSchema], default: [] },

    /**
     * What the economist found out, which the applicant cannot supply.
     *
     * The credit bureau reference and the rating score are pulled by the
     * office, not uploaded by the buyer, so these are typed in here after
     * the request arrives. Until they are, the checks that depend on them
     * sit at "pending" rather than passing quietly.
     */
    underwriting: {
      cib: {
        /** The bureau reference has been pulled. Nothing runs before this. */
        pulled: { type: Boolean, default: false },
        /** Unpaid or overdue loans in a bad class sit on the file. */
        hasBadLoans: { type: Boolean, default: false },
        /**
         * ...but all of them are phone or telecom credit.
         *
         * The showroom's own rule, and the reason this is two fields rather
         * than one: a Unitel handset in arrears is not the same fact as a
         * defaulted car loan, and the office does not want it read as one.
         */
        badLoansTelecomOnly: { type: Boolean, default: false },
        /**
         * The bad-classification lines off the reference, as the economist
         * read them. Who lent the money is the question the whole gate
         * turns on — see utils/creditors.js.
         */
        badLoans: {
          type: [{ creditor: String, amount: { type: Number, default: null }, _id: false }],
          default: [],
        },
        note: { type: String, default: '' },
        at: { type: Date, default: null },
      },
      /** Зээлжих зэрэглэлийн оноо, as pulled — not the buyer's guess. */
      score: { type: Number, default: null },
      /** What they actually do, in the economist's words. */
      business: {
        sector: { type: String, default: '', trim: true },
        note: { type: String, default: '' },
      },
      /**
       * What the car is worth, when that is not what it is priced at.
       * Lending is against the valuation; empty means use the price.
       */
      vehicleValuation: { type: Number, default: null },
    },

    /**
     * What the gates read off the documents, before any human touched it.
     *
     * Kept verbatim and separate from `underwriting` on purpose. The
     * economist's record is theirs to correct — they may well read a
     * creditor the model misread, or a score off a page it could not parse
     * — and once they do, the two differ. Keeping the machine's original
     * reading here means the page can show both, and a correction is
     * visible as a correction rather than quietly replacing the evidence.
     *
     * Empty on an application that never walked the gates.
     */
    screening: {
      at: { type: Date, default: null },
      cib: {
        state: { type: String, enum: ['none', 'pass', 'fail', 'review'], default: 'none' },
        message: { type: String, default: '' },
        detail: { type: String, default: '' },
        badLoans: {
          type: [{ creditor: String, classification: String, _id: false }],
          default: [],
        },
        /** Every line on the reference, not only the ones that decided. */
        loans: {
          type: [
            {
              creditor: String,
              classification: String,
              amount: { type: Number, default: null },
              overdueDays: { type: Number, default: null },
              closed: { type: Boolean, default: false },
              bad: { type: Boolean, default: false },
              _id: false,
            },
          ],
          default: [],
        },
        issuedAt: { type: Date, default: null },
        readMode: { type: String, default: '' },
      },
      score: {
        state: { type: String, enum: ['none', 'pass', 'fail', 'review'], default: 'none' },
        message: { type: String, default: '' },
        detail: { type: String, default: '' },
        value: { type: Number, default: null },
        band: { type: String, default: '' },
        asOf: { type: Date, default: null },
        totalLoans: { type: Number, default: null },
        overdueLoans: { type: Number, default: null },
        readMode: { type: String, default: '' },
        /** True when the buyer typed it because the page would not give it up. */
        declared: { type: Boolean, default: false },
      },
    },

    // --- what the machine made of it (phases 3 and 4 fill these) ---
    analysisState: { type: String, enum: ANALYSIS, default: 'pending', index: true },
    /** Why it went to a human, when it did. Shown to the economist. */
    analysisNote: { type: String, default: '' },
    analysis: { type: mongoose.Schema.Types.Mixed, default: null },

    /**
     * The economist's own reading of a transaction description.
     *
     * Keyed by the description rather than by a row, because the rows are
     * re-parsed out of the PDFs every time and have no identity that
     * survives that. It is also the more useful behaviour: wages arrive
     * every month under the same description, so saying once that this is
     * wages says it for all six months.
     *
     * Who and when are kept beside it. A figure an economist corrected by
     * hand is a figure somebody has to be able to ask about later.
     */
    statementBins: { type: Map, of: String, default: () => new Map() },
    statementBinsBy: { type: String, default: '' },
    statementBinsAt: { type: Date, default: null },
    assessment: { type: mongoose.Schema.Types.Mixed, default: null },
    /** Things the economist should look at before trusting the figures. */
    warnings: { type: [String], default: [] },

    // --- where a person has taken it ---
    /**
     * The economist's conversation with the assistant about this file.
     *
     * Kept on the record rather than in a session, because it is working
     * notes on one application and that is where an economist looks for
     * them six weeks later. Capped in the controller.
     */
    assistantThread: {
      type: [{ role: String, content: String, at: { type: Date, default: Date.now }, _id: false }],
      default: [],
    },
    status: { type: String, enum: STATUS, default: 'new', index: true },
    /** The economist's own notes. Never shown to the applicant. */
    internalNote: { type: String, default: '' },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

creditApplicationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('CreditApplication', creditApplicationSchema);
module.exports.EMPLOYMENT = EMPLOYMENT;
module.exports.STATUS = STATUS;
module.exports.ANALYSIS = ANALYSIS;
