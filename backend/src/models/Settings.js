const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    companyName: { type: String, default: 'Авто Дилер' },
    logo: { type: String, default: '' }, // Cloudinary URL
    banner: { type: String, default: '' }, // Cloudinary URL
    contact: {
      phone: { type: String, default: '' },
      email: { type: String, default: '' },
      address: { type: String, default: '' },
      mapUrl: { type: String, default: '' }, // Google Maps share/place link
    },
    social: {
      facebook: { type: String, default: '' },
      instagram: { type: String, default: '' },
      youtube: { type: String, default: '' },
    },
    // Trust signals (all admin-editable, optional).
    about: { type: String, default: '' },
    workingHours: { type: String, default: '' },
    // Standing lines on every Facebook post — what the showroom always
    // throws in. Seasonal by nature ("Өвлийн дугуй"), so it is editable
    // here rather than written into the post template, where changing it
    // would mean a deploy.
    postPerks: {
      type: [String],
      default: ['Өвлийн дугуй, өвлийн үйлчилгээ', 'Баталгаатай', 'НӨАТ-ын баримт олгоно'],
    },
    testimonials: {
      type: [{ name: String, text: String, _id: false }],
      default: [],
    },
    partners: { type: [String], default: [] }, // partner logo URLs
    // Loan calculator config — set once by admin, applies to all vehicles.
    loan: {
      minDownPercent: { type: Number, default: 30 }, // minimum down payment %
      monthlyInterestRate: { type: Number, default: 2.8 }, // % per month
      termOptions: { type: [Number], default: [12, 24, 36] }, // months
    },
    /**
     * The terms the online credit check works to. Separate from `loan`
     * above, which only drives the public calculator: that one advertises,
     * this one decides what a person is told about their own money.
     *
     * Every number starts null and the feature starts off. That is the
     * point of them, not an oversight — a down payment computed from a
     * guessed debt-to-income limit is a number the showroom would have to
     * walk back in person. Until somebody sets these, every application
     * goes straight to the economist, which is where they all went before
     * this existed, so nothing is lost by the feature being unconfigured.
     */
    creditPolicy: {
      enabled: { type: Boolean, default: false },
      /** Share of income that may go to loan payments. 0.45 = 45%. */
      dtiLimit: { type: Number, default: null },
      /** Monthly interest used for the assessment, in percent. */
      monthlyRatePercent: { type: Number, default: null },
      /** Term the assessment is run over, in months. */
      termMonths: { type: Number, default: null },
      /** Nobody is quoted above this. Past it, the economist takes over. */
      maxDownPercent: { type: Number, default: null },
      /**
       * The floor on зээлжих зэрэглэлийн оноо. Below it the request stops
       * before a statement is ever read — a hard gate, not a band.
       */
      minScore: { type: Number, default: null },
      /**
       * Below this share of the price, the showroom's own rule is that a
       * second borrower signs. It is a rule of the house rather than
       * arithmetic, so it sits here where the house can change it.
       */
      coBorrowerBelowPercent: { type: Number, default: 20 },
      /**
       * Credit score bands, each with the least it may be bought with.
       * Read top down by minScore; a score below every band gets no
       * automatic answer at all.
       */
      scoreTiers: {
        type: [
          {
            minScore: Number,
            label: String,
            minDownPercent: Number,
            _id: false,
          },
        ],
        default: [],
      },
      /** Days a bank statement is kept before the sweep deletes it. */
      documentRetentionDays: { type: Number, default: null },
    },
    // Image processing — applied to vehicle photos at upload time (baked in).
    // Changing these only affects images uploaded afterwards.
    images: {
      maxWidth: { type: Number, default: 1600 }, // resize: max width in px (keeps aspect ratio)
      watermark: {
        enabled: { type: Boolean, default: true },
        text: { type: String, default: '' }, // empty → falls back to companyName
        position: { type: String, default: 'bottom-right' }, // bottom-right|bottom-left|top-right|top-left|center
        fontFamily: { type: String, default: 'Arial' }, // Arial|Verdana|Impact|Georgia|Montserrat
        fontSize: { type: Number, default: 48 },
        opacity: { type: Number, default: 40 }, // 0–100
        color: { type: String, default: '#FFFFFF' },
        // The brand overlay set: gold frame, website pill top centre, logo
        // bottom left, phone pill bottom right. Configured artwork is what
        // switches it on; the fields above are the fallback when there is none.
        frameMark: { type: String, default: '' }, // Cloudinary URL
        logoMark: { type: String, default: '' }, // Cloudinary URL
        phoneMark: { type: String, default: '' }, // Cloudinary URL
        websiteMark: { type: String, default: '' }, // Cloudinary URL
      },
    },
  },
  { timestamps: true }
);

/**
 * The site has exactly one settings document. This helper always
 * returns it, creating it with defaults on first access.
 */
settingsSchema.statics.getSingleton = async function () {
  let settings = await this.findOne();
  if (!settings) settings = await this.create({});
  return settings;
};

module.exports = mongoose.model('Settings', settingsSchema);
