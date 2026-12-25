import {
  Settings,
  UploadSignature,
  Vehicle,
  VehicleListResponse,
  VehicleQuery,
} from '@/types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

/**
 * GET helper. Uses `no-store` so admin edits are reflected on the
 * public site immediately (the catalog is small enough not to cache).
 */
async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Request failed (${res.status}): ${path}`);
  const json: ApiEnvelope<T> = await res.json();
  return json.data;
}

export const DEFAULT_SETTINGS: Settings = {
  companyName: 'Авто Дилер',
  logo: '',
  banner: '',
  contact: { phone: '', email: '', address: '', mapUrl: '' },
  social: { facebook: '', instagram: '', youtube: '' },
  loan: { minDownPercent: 30, monthlyInterestRate: 2.8, termOptions: [12, 24, 36] },
  about: '',
  workingHours: '',
  postPerks: [],
  testimonials: [],
  partners: [],
  // Off until the showroom fills in the policy. The public API never sends
  // more of this block than `enabled`, so there is nothing else to default.
  creditPolicy: { enabled: false },
  images: {
    maxWidth: 1600,
    watermark: {
      enabled: true,
      text: '',
      position: 'bottom-right',
      fontFamily: 'Arial',
      fontSize: 48,
      opacity: 40,
      color: '#FFFFFF',
      frameMark: '',
      logoMark: '',
      phoneMark: '',
      websiteMark: '',
    },
  },
};

// --- Raw fetchers (may throw) ---
export const getSettings = () => apiGet<Settings>('/settings');
export const getVehicle = (id: string) => apiGet<Vehicle>(`/vehicles/${id}`);

function buildQuery(query: VehicleQuery): string {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const getVehicles = (query: VehicleQuery = {}) =>
  apiGet<VehicleListResponse>(`/vehicles${buildQuery(query)}`);

// --- Safe fetchers (never throw — return fallback so pages still render) ---
export async function getSettingsSafe(): Promise<Settings> {
  try {
    return await getSettings();
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export interface CategoryInfo {
  label: string;
  count: number;
}
export interface CategoriesResponse {
  categories: CategoryInfo[];
  years: number[];
  total: number;
}
// Ангиллыг frontend дээр /vehicles-ээс тооцно (тусдаа backend endpoint-оос
// хамаарахгүй — backend redeploy шаардлагагүй). Каталог жижиг тул бүх машиныг
// татаад бүлэглэнэ (хуудас тус бүр 50, дээд тал нь ~6 хуудас).
export async function getCategoriesSafe(): Promise<CategoriesResponse> {
  try {
    const { categoryOf } = await import('./category');
    const first = await getVehicles({ status: 'available', limit: '50', page: '1' });
    let items = first.items;
    const pages = Math.min(first.pagination.pages || 1, 6);
    for (let p = 2; p <= pages; p++) {
      const more = await getVehicles({ status: 'available', limit: '50', page: String(p) });
      items = items.concat(more.items);
    }

    const counts: Record<string, number> = {};
    const years = new Set<number>();
    for (const v of items) {
      const c = categoryOf(v.model);
      counts[c] = (counts[c] || 0) + 1;
      const y = Math.trunc(Number(v.year));
      if (y >= 1990 && y <= 2030) years.add(y);
    }
    const categories: CategoryInfo[] = Object.entries(counts)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => {
        if (a.label === 'Бусад') return 1;
        if (b.label === 'Бусад') return -1;
        return b.count - a.count;
      });
    return { categories, years: [...years].sort((a, b) => b - a), total: items.length };
  } catch {
    return { categories: [], years: [], total: 0 };
  }
}

export async function getFeaturedSafe(): Promise<Vehicle[]> {
  try {
    return await apiGet<Vehicle[]>('/vehicles/featured');
  } catch {
    return [];
  }
}

export async function getLatestSafe(): Promise<Vehicle[]> {
  try {
    return await apiGet<Vehicle[]>('/vehicles/latest');
  } catch {
    return [];
  }
}

// --- Public lead submission ---
export interface LeadPayload {
  name: string;
  phone: string;
  message?: string;
  vehicleId?: string;
  vehicleName?: string;
}

export async function createLead(payload: LeadPayload): Promise<void> {
  const res = await fetch(`${API_URL}/leads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Илгээхэд алдаа гарлаа');
}

export async function getVehiclesSafe(
  query: VehicleQuery = {}
): Promise<VehicleListResponse> {
  try {
    return await getVehicles(query);
  } catch {
    return {
      items: [],
      pagination: { total: 0, page: 1, limit: 12, pages: 1 },
    };
  }
}

// --- Credit pre-qualification (public side) ---

/** 'cib' is the credit bureau reference — the first thing the office reads. */
export type CreditDocumentKind = 'cib' | 'statement' | 'score';

export interface CreditDocumentRef {
  kind: CreditDocumentKind;
  publicId: string;
  bank?: string;
  originalName?: string;
}

export interface CreditApplicationPayload {
  vehicleId: string;
  name: string;
  phone: string;
  consent: { given: boolean; text: string };
  wantsZeroDown: boolean;
  /** What they put under the price on the car page. Zero is a real answer. */
  downPayment?: number;
  employment: string;
  tenureMonths: number;
  monthlyIncome: number;
  monthlyDebt: number;
  termMonths: number;
  creditScore: number | null;
  documents: CreditDocumentRef[];
  /** The chat fills these; the written form leaves them out. */
  source?: 'form' | 'chat';
  downAmount?: number;
  sector?: string;
  activity?: string;
  declaredArrears?: string;
  transcript?: { role: string; content: string }[];
  /** Ties the form back to the gates it passed. */
  screeningId?: string;
}

// --- The gates ---

/** What a gate decided. Written by the server; the browser only displays it. */
export type GateState = 'none' | 'pass' | 'fail' | 'review';

export interface ScreeningView {
  sessionId: string;
  /** Which window is open now: 2 the reference, 3 the score, 4 the rest. */
  step: number;
  cib: { state: GateState; message: string };
  score: { state: GateState; message: string; value: number | null };
  /** True once a gate turned this down. Nothing further opens. */
  blocked: boolean;
}

const screenCall = async (path: string, body: unknown): Promise<ScreeningView> => {
  const res = await fetch(`${API_URL}/credit/screen/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Алдаа гарлаа');
  return json.data as ScreeningView;
};

/** Step 1. Opens a screening and gets back the id the rest of it hangs on. */
export const startScreening = (body: {
  vehicleId: string;
  name: string;
  phone: string;
  consent: boolean;
  wantsZeroDown: boolean;
}) => screenCall('start', body);

/**
 * The bytes of a gate document, as base64.
 *
 * These two files go through the API rather than straight to Cloudinary,
 * because the server has to read them to decide the gate anyway. A bureau
 * reference is a page or two and fits inside a serverless request; the
 * six-month statement does not, and keeps the direct upload above.
 */
const toBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Файлыг уншиж чадсангүй'));
    reader.readAsDataURL(file);
  });

/** Step 2 — the bureau reference. */
export async function screenCib(sessionId: string, file: File) {
  return screenCall('cib', {
    sessionId,
    originalName: file.name,
    fileBase64: await toBase64(file),
  });
}

/** Step 3 — the rating score. `declaredScore` is only a fallback. */
export async function screenScore(
  sessionId: string,
  file: File,
  declaredScore?: number | null
) {
  return screenCall('score', {
    sessionId,
    originalName: file.name,
    declaredScore: declaredScore ?? null,
    fileBase64: await toBase64(file),
  });
}

/**
 * Asks the API for permission to put one file in Cloudinary.
 *
 * The signature is for one public_id that the server chose, so there is
 * nothing here the browser could point somewhere else.
 */
export async function getUploadSignature(
  kind: CreditDocumentKind,
  fileName: string
): Promise<UploadSignature> {
  // The extension travels with the request so the stored file keeps it.
  // Without one the server cannot tell a PDF from anything else, and the
  // browser will not show the file — it downloads a nameless blob instead.
  const format = (fileName.split('.').pop() || '').toLowerCase();
  const res = await fetch(`${API_URL}/credit/upload-signature`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, format }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Файл илгээхэд алдаа гарлаа');
  return json.data as UploadSignature;
}

/**
 * Uploads one file straight to Cloudinary with that signature.
 *
 * It does not pass through our API at all, which is the point: the API runs
 * as a serverless function with a request body capped near 4.5 MB, and six
 * months of statements is often more than that. `onProgress` exists because
 * a statement on a phone connection takes long enough that a bar is the
 * difference between waiting and giving up.
 */
export function uploadCreditFile(
  sig: UploadSignature,
  file: File,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    // Exactly the signed parameters, in any order, and nothing besides.
    // One extra field here and Cloudinary rejects the whole upload.
    form.append('file', file);
    form.append('api_key', sig.apiKey);
    form.append('timestamp', String(sig.timestamp));
    form.append('public_id', sig.publicId);
    form.append('type', sig.type);
    form.append('signature', sig.signature);

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/${sig.resourceType}/upload`
    );
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error('Файл байршуулж чадсангүй'));
    };
    xhr.onerror = () => reject(new Error('Сүлжээний алдаа'));
    xhr.send(form);
  });
}

/** Submits the application. Comes back with a reference number, nothing else. */
/**
 * What comes back when the down payment is too thin for the house rule:
 * the token for the second borrower's link, and the figures behind the
 * demand so the buyer is told why rather than just told.
 */
export interface CoBorrowerInvite {
  required: boolean;
  token?: string;
  downPercent?: number;
  floor?: number;
}

export async function createCreditApplication(
  payload: CreditApplicationPayload
): Promise<{ reference: string; id: string; coBorrower?: CoBorrowerInvite }> {
  const res = await fetch(`${API_URL}/credit/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Илгээхэд алдаа гарлаа');
  return json.data as { reference: string; id: string; coBorrower?: CoBorrowerInvite };
}

/**
 * The second borrower's end of the link.
 *
 * Reading it tells them which car and who asked — nothing of the first
 * borrower's file, which they were invited to co-sign, not to read.
 */
export async function getCoBorrowerInvite(token: string): Promise<{
  vehicleId: string;
  vehicleName: string;
  invitedBy: string;
  filled: boolean;
}> {
  const res = await fetch(`${API_URL}/credit/coborrower/${token}`, { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Линк олдсонгүй');
  return json.data;
}

export async function submitCoBorrower(
  token: string,
  payload: Omit<CreditApplicationPayload, 'vehicleId' | 'wantsZeroDown' | 'employment'>
): Promise<void> {
  const res = await fetch(`${API_URL}/credit/coborrower/${token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Илгээхэд алдаа гарлаа');
}

/**
 * Send one spoken clip for transcription.
 *
 * A failure is not an exception here: the endpoint answers with a sentence
 * for the buyer either way, because losing a recording should cost them a
 * retry, not their place in the form.
 */
export async function transcribeVoice(
  wav: Blob
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const res = await fetch(`${API_URL}/credit/voice/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: wav,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, message: json.message || 'Бичлэгийг илгээж чадсангүй.' };
  }
  const d = json.data || {};
  return d.ok ? { ok: true, text: d.text } : { ok: false, message: d.message };
}

export type VoiceCompose = {
  summary: string;
  missing: string[];
  question: string | null;
  polished: boolean;
};

/** Tidy everything said so far, and ask for whatever is still missing. */
export async function composeVoice(
  turns: { question: string; answer: string }[]
): Promise<VoiceCompose> {
  const res = await fetch(`${API_URL}/credit/voice/compose`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ turns }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Боловсруулахад алдаа гарлаа');
  return json.data as VoiceCompose;
}

