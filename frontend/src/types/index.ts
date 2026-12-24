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
  kind: 'statement' | 'score';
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
  preview?: CreditPreview;
  createdAt: string;
  updatedAt: string;
  /** Only on the detail endpoint: how long its document links last. */
  linkTtlSeconds?: number;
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
 * The arithmetic, as the server works it out for the economist's screen.
 * Never stored and never shown to a customer: it is recomputed on each
 * view from whatever the policy says today.
 */
export interface CreditPreview {
  ok: boolean;
  basedOn: 'declared' | 'statement';
  /** Present when ok is false — why no figure could be produced. */
  reason?: 'policy_incomplete' | 'bad_input' | 'score_missing' | 'score_below_tiers';
  note?: string;
  income?: number;
  debt?: number;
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
