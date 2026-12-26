export type VehicleStatus = 'available' | 'sold';

export interface Vehicle {
  _id: string;
  brand: string;
  model: string;
  year: number;
  month?: number | null; // үйлдвэрлэсэн сар (1-12), сонголт
  price: number;
  mileage: number;
  engine: string;
  exteriorColor: string;
  interiorColor: string;
  description: string;
  images: string[];
  video?: string;
  status: VehicleStatus;
  featured: boolean;
  downPercent?: number | null;
  transmission?: string;
  steering?: string;
  drive?: string;
  fuel?: string;
  createdAt: string;
  updatedAt: string;
}

export type TrafficWindow = 'day' | 'week' | 'month';

export interface TrafficPoint {
  at: string;
  views: number;
  visitors: number;
}

export interface TrafficStats {
  window: TrafficWindow;
  /** Whether a point is an hour or a day. */
  bucket: 'hour' | 'day';
  totals: { views: number; visitors: number; carViews: number };
  points: TrafficPoint[];
  topVehicles: (Pick<Vehicle, '_id' | 'brand' | 'model' | 'images' | 'price'> & {
    views: number;
  })[];
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface VehicleListResponse {
  items: Vehicle[];
  pagination: Pagination;
}

export interface Contact {
  phone: string;
  email: string;
  address: string;
  mapUrl: string;
}

export interface Social {
  facebook: string;
  instagram: string;
  youtube: string;
}

export interface LoanConfig {
  minDownPercent: number;
  monthlyInterestRate: number; // % per month
  termOptions: number[]; // months, e.g. [12, 24, 36]
}

export interface Testimonial {
  name: string;
  text: string;
}

export type WatermarkPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'
  | 'center';

export type WatermarkFont = 'Arial' | 'Verdana' | 'Impact' | 'Georgia' | 'Montserrat';

export interface WatermarkConfig {
  enabled: boolean;
  text: string; // empty → falls back to companyName
  position: WatermarkPosition;
  fontFamily: WatermarkFont;
  fontSize: number;
  opacity: number; // 0–100
  color: string;
  /** The brand overlays. Set, they replace everything above. */
  frameMark: string;
  logoMark: string;
  phoneMark: string;
  websiteMark: string;
}

export interface ImagesConfig {
  maxWidth: number;
  watermark: WatermarkConfig;
}

export interface Settings {
  companyName: string;
  logo: string;
  banner: string;
  contact: Contact;
  social: Social;
  loan: LoanConfig;
  about: string;
  workingHours: string;
  postPerks: string[];
  testimonials: Testimonial[];
  partners: string[];
  images: ImagesConfig;
  creditPolicy: CreditPolicy;
}

export interface VehicleFormData {
  brand: string;
  model: string;
  year: number;
  month?: number | null;
  price: number;
  mileage: number;
  engine: string;
  exteriorColor: string;
  interiorColor: string;
  description: string;
  images: string[];
  video: string;
  status: VehicleStatus;
  featured: boolean;
  downPercent: number | null;
  transmission: string;
  steering: string;
  drive: string;
  fuel: string;
}

export interface Lead {
  _id: string;
  name: string;
  phone: string;
  message: string;
  vehicleId?: string;
  vehicleName?: string;
  status: 'new' | 'contacted';
  createdAt: string;
}

export interface VehicleQuery {
  brand?: string;
  model?: string;
  year?: string;
  minPrice?: string;
  maxPrice?: string;
  status?: string;
  search?: string;
  sort?: string;
  page?: string;
  limit?: string;
}

/**
 * The terms the online credit check works to.
 *
 * Every number is nullable and starts null. The public site is only ever
 * served `enabled` — the rest of it is stripped by the API, so on a public
 * page the other fields are always undefined and there is nothing to read.
 */
export interface CreditPolicy {
  enabled: boolean;
  dtiLimit?: number | null;
  monthlyRatePercent?: number | null;
  termMonths?: number | null;
  maxDownPercent?: number | null;
  /** Below this share of the price, the house requires a second borrower. */
  coBorrowerBelowPercent?: number | null;
  /** Зээлжих зэрэглэлийн онооны доод хязгаар. A gate, not a band. */
  minScore?: number | null;
  scoreTiers?: ScoreTier[];
  documentRetentionDays?: number | null;
}

export interface ScoreTier {
  minScore: number;
  label: string;
  minDownPercent: number;
}

export type Employment =
  | 'salaried'
  | 'public'
  | 'business'
  | 'freelance'
  | 'pension'
  | 'other';

export type CreditStatus =
  // Set by the system, not chosen by anybody: the file is waiting on a
  // second borrower who is not in the building.
  | 'coborrower_waiting'
  | 'new'
  | 'reviewing'
  | 'needs_documents'
  | 'in_committee'
  | 'approved'
  | 'declined'
  | 'contracted';

/** Where the machine got to, which is not where the person got to. */
export type AnalysisState = 'pending' | 'running' | 'done' | 'failed' | 'manual';

export interface CreditDocument {
  id?: string;
  kind: 'statement' | 'score' | 'cib';
  bank?: string;
  format: string;
  bytes: number;
  originalName: string;
  uploadedAt: string;
  purgeAfter?: string | null;
  /** Signed, and short-lived. Minted per request; never stored. */
  url?: string;
}

export interface CreditHistoryEntry {
  at: string;
  by: string;
  byEmail: string;
  action: string;
  detail: string;
}

export interface CreditApplication {
  /** What the buyer said they would put down. Zero is a real answer. */
  downPayment?: number;
  /** The second borrower, suggested when the down payment is thin. */
  coBorrower?: {
    suggested: boolean;
    token?: string;
    invitedAt?: string | null;
    filledAt?: string | null;
    fullName?: string;
    phone?: string;
    sector?: string;
    activity?: string;
    tenureMonths?: number;
    monthlyIncome?: number;
    monthlyDebt?: number;
    creditScore?: number | null;
    documents?: CreditDocument[];
  };
  _id: string;
  applicant: { name: string; phone: string };
  consent: { given: boolean; at: string; text: string };
  vehicle: { id: string; name: string; price: number };
  wantsZeroDown: boolean;
  declared: {
    employment: Employment;
    tenureMonths: number;
    monthlyIncome: number;
    monthlyDebt: number;
    termMonths: number;
    creditScore: number | null;
  };
  /** Absent from the list endpoint, which does not send them. */
  documents?: CreditDocument[];
  analysisState: AnalysisState;
  analysisNote: string;
  analysis?: unknown;
  assessment?: unknown;
  warnings: string[];
  status: CreditStatus;
  internalNote: string;
  history: CreditHistoryEntry[];
  underwriting?: CreditUnderwriting;
  /** What the gates read off the documents, before a human touched it. */
  screening?: CreditScreeningRead;
  /**
   * Notes about the two gate documents. Computed live, never stored, and
   * kept apart from `warnings`, which the statement analysis writes.
   */
  documentWarnings?: string[];
  /** The economist's working notes with the assistant, kept on the file. */
  assistantThread?: AssistantTurn[];
  /** 'chat' when the assistant on the car page collected it. */
  source?: 'form' | 'chat';
  transcript?: { role: string; content: string }[];
  review?: CreditReview;
  createdAt: string;
  updatedAt: string;
  /** Only on the detail endpoint: how long its document links last. */
}

/** One line off the bureau reference, as the reader found it. */
export interface CreditScreeningLoan {
  creditor: string;
  classification: string;
  amount: number | null;
  overdueDays: number | null;
  closed: boolean;
  bad: boolean;
}

/** The automatic reading of the two gate documents. */
export interface CreditScreeningRead {
  at?: string | null;
  cib: {
    state: 'none' | 'pass' | 'fail' | 'review';
    message: string;
    detail: string;
    badLoans: { creditor: string; classification: string }[];
    loans?: CreditScreeningLoan[];
    readMode?: string;
  };
  score: {
    state: 'none' | 'pass' | 'fail' | 'review';
    message: string;
    detail: string;
    value: number | null;
    declared: boolean;
    band?: string;
    readMode?: string;
  };
}

/** What the browser needs to put one file in Cloudinary and nothing more. */
export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  resourceType: string;
  publicId: string;
  timestamp: number;
  type: string;
  signature: string;
  expiresIn: number;
  maxBytes: number;
}

/**
 * The four gates, as the server runs them: the bureau reference, the
 * rating score, the income, then the car. Recomputed on every view and
 * never stored, and never shown to a customer.
 */
export type GateKey = 'cib' | 'score' | 'income' | 'vehicle';
export type GateState = 'pending' | 'pass' | 'fail' | 'review';

export interface DownPaymentResult {
  ok: boolean;
  reason?: string;
  note?: string;
  maxPayment?: number;
  maxLoan?: number;
  ratioPercent?: number;
  tierPercent?: number;
  tier?: { minScore: number; label: string; minDownPercent: number } | null;
  downPercent?: number;
  downAmount?: number;
  loanAmount?: number;
  monthlyPayment?: number;
  termMonths?: number;
  monthlyRatePercent?: number;
  overCap?: boolean;
  capPercent?: number;
  affordablePrice?: number;
}

export interface Gate {
  key: GateKey;
  state: GateState;
  note: string;
  /** score gate */
  score?: number;
  /** income gate */
  income?: number;
  debt?: number;
  allowance?: number;
  ratioPercent?: number;
  verified?: boolean;
  /** vehicle gate */
  against?: number;
  zeroDown?: boolean;
  result?: DownPaymentResult;
}

export interface CreditReview {
  state: GateState;
  stoppedAt: GateKey | null;
  steps: Gate[];
  note: string;
}

/** What the office found out, which the buyer cannot supply themselves. */
export interface AssistantTurn {
  role: 'user' | 'assistant';
  content: string;
  at?: string;
}

export interface CreditUnderwriting {
  cib: {
    pulled: boolean;
    hasBadLoans: boolean;
    badLoansTelecomOnly: boolean;
    /** Who lent the money. The gate classifies these itself. */
    badLoans?: { creditor: string; amount?: number | null }[];
    note: string;
    at: string | null;
  };
  score: number | null;
  business: { sector: string; note: string };
  vehicleValuation: number | null;
}


/** What reading the attached bank statements produced. Every figure is a sum
 *  the server computed from parsed rows, never a number a model wrote. */
export interface StatementSummary {
  from: string | null;
  to: string | null;
  months: number;
  rowCount: number;
  credit: Record<string, number>;
  debit: Record<string, number>;
  salaryMonthly: number;
  earnedMonthly: number;
  loanPaymentMonthly: number;
  unexplained: { date: string; amount: number; note: string }[];
  unexplainedCount: number;
  tallies: { credit: number; debit: number; agrees: boolean } | null;
}

export interface StatementReading {
  ok: boolean;
  files?: string[];
  unreadable?: { name: string; reason: string }[];
  /** True when no bank's layout was recognised and the balances were read instead. */
  generic?: boolean;
  /** The model's read of the figures the code computed. */
  opinion?: {
    ok: boolean;
    reason?: string;
    detail?: string;
    model?: string;
    notes?: string[];
    watch?: string[];
    unclear?: string[];
  };
  /** Descriptions the economist has ruled on, and who ruled when. */
  bins?: Record<string, string>;
  binsBy?: string;
  binsAt?: string | null;
  summary?: StatementSummary;
  message?: string;
}
