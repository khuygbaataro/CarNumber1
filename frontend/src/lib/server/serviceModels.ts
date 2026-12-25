import mongoose, { Schema, Model } from 'mongoose';
import { connectDB } from './db';

// Collections for the Sain Hybrid service billing. Only this Next app touches
// them; the Express backend does not know they exist.

const opts = { timestamps: true, versionKey: false as const, autoIndex: false };

const invoiceSchema = new Schema(
  {
    status: { type: String, enum: ['draft', 'unpaid', 'paid', 'void'], default: 'draft' },
    // Bumped on every edit. The confirm button carries the revision it was
    // drawn for, so an old card cannot confirm numbers it never showed.
    rev: { type: Number, default: 1 },
    slipNo: { type: Number, default: null },
    // Set only while the invoice is live, and unique.
    activeSlipNo: { type: Number },
    // The number written on the paper: which car of that day. Day and number
    // together, live invoices only, are unique for the same reason.
    dayNo: { type: Number, default: null },
    activeDayKey: { type: String },
    customerType: { type: String, enum: ['victory', 'other', null], default: null },
    chassis: { type: String, default: '' },
    last4: { type: String, default: '' },
    vehicleId: { type: String, default: '' },
    plate: { type: String, default: '' },
    customerName: { type: String, default: '' },
    customerPhone: { type: String, default: '' },
    carName: { type: String, default: '' },
    serviceDate: { type: String, required: true }, // YYYY-MM-DD, Ulaanbaatar
    dateWasRead: { type: Boolean, default: true },
    lines: {
      type: [{ name: String, qty: Number, amount: { type: Number, default: null }, _id: false }],
      default: [],
    },
    total: { type: Number, default: 0 },
    writtenTotal: { type: Number, default: null },
    duplicateShown: { type: Boolean, default: false },
    image: { type: String, default: '' },
    senderId: { type: String, default: '' },
    confirmedAt: Date,
    paidAt: { type: Date, default: null },
    paidDate: { type: String, default: null }, // YYYY-MM-DD, Ulaanbaatar
    paidBy: { type: String, default: '' },
    payBatch: { type: String, default: '' },
    voidedAt: Date,
    voidedBy: { type: String, default: '' },
  },
  opts
);
invoiceSchema.index({ activeSlipNo: 1 }, { unique: true, sparse: true });
invoiceSchema.index({ activeDayKey: 1 }, { unique: true, sparse: true });
invoiceSchema.index({ customerType: 1, status: 1, serviceDate: -1 });

const contactSchema = new Schema(
  {
    psid: { type: String, required: true },
    name: { type: String, default: '' },
    code: { type: String, default: '' },
    role: { type: String, enum: ['pending', 'sain', 'victory', 'blocked'], default: 'pending' },
    history: { type: [{ role: String, content: String, _id: false }], default: [] },
    lastSeenAt: Date,
  },
  opts
);
contactSchema.index({ psid: 1 }, { unique: true });

const counterSchema = new Schema(
  { _id: String, value: { type: Number, default: 0 } },
  { versionKey: false, autoIndex: false }
);

const settingsSchema = new Schema(
  {
    _id: String,
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    accountHolder: { type: String, default: '' },
    changedBy: { type: String, default: '' },
    changedAt: Date,
  },
  { versionKey: false, autoIndex: false }
);

// One row per Facebook event already handled. Facebook redelivers.
const eventSchema = new Schema(
  { _id: String, at: { type: Date, default: Date.now } },
  { versionKey: false, autoIndex: false }
);
eventSchema.index({ at: 1 }, { expireAfterSeconds: 3 * 24 * 3600 });

const model = (name: string, schema: Schema): Model<any> =>
  mongoose.models[name] || mongoose.model(name, schema);

export const ServiceInvoice = model('ServiceInvoice', invoiceSchema);
export const ServiceContact = model('ServiceContact', contactSchema);
export const ServiceCounter = model('ServiceCounter', counterSchema);
export const ServiceSettings = model('ServiceSettings', settingsSchema);
export const ServiceEvent = model('ServiceEvent', eventSchema);

let indexes: Promise<unknown> | null = null;

/** Connect, and make sure the unique indexes the money rules lean on exist. */
export async function serviceDB(): Promise<void> {
  await connectDB();
  if (!indexes) {
    indexes = Promise.all(
      [ServiceInvoice, ServiceContact, ServiceEvent].map((m) => m.createIndexes())
    ).catch((e) => {
      indexes = null;
      throw e;
    });
  }
  await indexes;
}

/** The next invoice number. Handed out once and never again. */
export async function nextSlipNo(): Promise<number> {
  const c = await ServiceCounter.findOneAndUpdate(
    { _id: 'slip' },
    { $inc: { value: 1 } },
    { upsert: true, new: true }
  ).lean<{ value: number }>();
  return (c as { value: number }).value;
}
