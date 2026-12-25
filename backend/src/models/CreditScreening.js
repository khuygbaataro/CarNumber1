const mongoose = require('mongoose');

/**
 * One buyer's walk through the gates, kept on the server because the gates
 * are the point.
 *
 * A check that lives only in the browser is a check that anybody can skip
 * with a developer console, so each gate's verdict is written here and the
 * finished application is refused unless this record says both gates were
 * passed. The browser holds nothing but an id.
 *
 * It expires. A screening is a few minutes of somebody's evening, and once
 * it has become an application there is nothing here worth keeping — the
 * application carries what matters.
 */

const verdictSchema = {
  /**
   * pass   — the code decided this gate is cleared.
   * fail   — the code decided it is not, on a rule the showroom stated.
   * review — nobody can tell from the document; the economist looks.
   * none   — not attempted yet.
   */
  state: { type: String, enum: ['none', 'pass', 'fail', 'review'], default: 'none' },
  /** Shown to the buyer. Written by code, never by a model. */
  message: { type: String, default: '' },
  /** Why, for the economist. Not shown to the buyer. */
  detail: { type: String, default: '' },
  at: { type: Date, default: null },
};

const creditScreeningSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },

    vehicleId: { type: String, default: '' },
    vehicleName: { type: String, default: '' },
    vehiclePrice: { type: Number, default: 0 },
    wantsZeroDown: { type: Boolean, default: false },

    // step 1
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    consent: { type: Boolean, default: false },

    // step 2 — the bureau reference
    cib: {
      ...verdictSchema,
      /** What the model read off the reference, after masking. */
      /**
       * Every loan on the reference, good and bad, open and closed.
       *
       * `badLoans` is what the gate decided on and stays as it was. This is
       * for the economist, who asked to see the whole file — "таны зээлүүд
       * иймэрхүү байна" — rather than only the lines that stopped somebody.
       */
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
      /** The day the bureau issued the reference, as printed on it. */
      issuedAt: { type: Date, default: null },
      /** text | image | document | none — how the page was given to the model. */
      readMode: { type: String, default: '' },
      badLoans: {
        type: [{ creditor: String, classification: String, _id: false }],
        default: [],
      },
      publicId: { type: String, default: '' },
      originalName: { type: String, default: '' },
      bytes: { type: Number, default: 0 },
    },

    // step 3 — the rating score
    score: {
      ...verdictSchema,
      /** The number the code compared against the floor. */
      value: { type: Number, default: null },
      /** The band printed beside the number, when the page gives one. */
      band: { type: String, default: '' },
      /** The day the score report was issued, as printed on it. */
      asOf: { type: Date, default: null },
      /**
       * The summary table's own counts.
       *
       * Worth keeping because they are a second account of the same person
       * from a different day, and the two disagreeing is exactly the thing
       * the economist needs told.
       */
      totalLoans: { type: Number, default: null },
      overdueLoans: { type: Number, default: null },
      readMode: { type: String, default: '' },
      /** True when the buyer typed it because the document could not be read. */
      declared: { type: Boolean, default: false },
      publicId: { type: String, default: '' },
      originalName: { type: String, default: '' },
      bytes: { type: Number, default: 0 },
    },

    /** Set once this became an application, so it cannot be spent twice. */
    submittedReference: { type: String, default: '' },

    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CreditScreening', creditScreeningSchema);
