import mongoose, { Schema, Model } from 'mongoose';

// These schemas mirror the backend models. They exist here only so the
// Messenger webhook (running on Vercel) can read/write the same collections
// the Express backend uses. Keep the field lists in sync with backend/src/models.

// --- Vehicle (subset the bot writes; matches backend/src/models/Vehicle.js) ---
const vehicleSchema = new Schema(
  {
    brand: { type: String, required: true, trim: true },
    model: { type: String, required: true, trim: true },
    year: { type: Number, required: true },
    month: { type: Number, default: null }, // үйлдвэрлэсэн сар (1-12)
    price: { type: Number, required: true, min: 0 },
    mileage: { type: Number, required: true, min: 0 },
    engine: { type: String, trim: true, default: '' },
    exteriorColor: { type: String, trim: true, default: '' },
    interiorColor: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    images: { type: [String], default: [] },
    video: { type: String, default: '' },
    status: { type: String, enum: ['available', 'sold'], default: 'available' },
    featured: { type: Boolean, default: false },
    downPercent: { type: Number, default: null },
    transmission: { type: String, default: '' },
    steering: { type: String, default: '' },
    drive: { type: String, default: '' }, // Хөтлөгч: Урдаа/Хойноо/4WD/2WD
    fuel: { type: String, default: '' },
  },
  { timestamps: true }
);

// --- Settings (read-only here; used for the image transformation) ---
const settingsSchema = new Schema({}, { strict: false, timestamps: true });

// --- Bot conversation state (this collection is owned by the bot) ---
// versionKey off: concurrent webhook deliveries otherwise trigger
// VersionError on array saves.
const botSessionSchema = new Schema(
  {
    senderId: { type: String, required: true, unique: true, index: true },
    messages: {
      type: [{ role: String, content: String, _id: false }],
      default: [],
    },
    images: { type: [String], default: [] }, // Cloudinary URLs collected this draft
    // Sort keys for images, pushed in the same update so the two stay in
    // step. What they order is explained on MessagingEvent.at.
    imageAt: { type: [Number], default: [] },
    processedMids: { type: [String], default: [] }, // recent FB message ids (dedupe)
  },
  { timestamps: true, versionKey: false }
);

// --- Credit chat (this collection is owned by the public credit assistant) ---
// The transcript of one buyer's conversation about studying a loan.
//
// It expires. A chat that never became an application is a stranger's
// income and phone number sitting in a database for no reason, and the
// showroom's own rule about documents ("тохируулсан хугацааны дараа
// автоматаар устга") is the same rule. A chat that DID become an
// application has its transcript copied onto that record first, so the
// economist keeps the context and the loose copy still goes away.
const creditChatSchema = new Schema(
  {
    // Minted by the browser, held in sessionStorage. Not a user id: it
    // identifies a conversation, and it is gone when the tab is.
    sessionId: { type: String, required: true, unique: true, index: true },
    vehicleId: { type: String, default: '' },
    vehicleName: { type: String, default: '' },
    wantsZeroDown: { type: Boolean, default: false },
    messages: {
      type: [{ role: String, content: String, at: Date, _id: false }],
      default: [],
    },
    // What the assistant has written down so far. Loose on purpose: the
    // shape is creditSlots' Answers, and that file is the one to read.
    answers: { type: Schema.Types.Mixed, default: {} },
    documents: {
      type: [
        {
          kind: { type: String, enum: ['cib', 'score', 'statement'] },
          publicId: String,
          originalName: String,
          bytes: Number,
          format: String,
          _id: false,
        },
      ],
      default: [],
    },
    submitted: { type: Boolean, default: false },
    reference: { type: String, default: '' },
    // Rules the model's own wording broke, by name only. No message text:
    // a log of what the bot nearly said about somebody's loan is still a
    // log about somebody's loan.
    blocked: { type: [String], default: [] },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  { timestamps: true, versionKey: false }
);

// Guard against model recompilation on hot reload / warm lambdas.
export const Vehicle: Model<any> =
  mongoose.models.Vehicle || mongoose.model('Vehicle', vehicleSchema);
export const Settings: Model<any> =
  mongoose.models.Settings || mongoose.model('Settings', settingsSchema);
export const BotSession: Model<any> =
  mongoose.models.BotSession || mongoose.model('BotSession', botSessionSchema);
export const CreditChat: Model<any> =
  mongoose.models.CreditChat || mongoose.model('CreditChat', creditChatSchema);
