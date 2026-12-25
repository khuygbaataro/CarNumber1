import type { StatementReading } from '@/types';
import { API_URL } from './api';
import { getToken, clearToken } from './auth';
import {
  AssistantTurn,
  CreditApplication,
  CreditStatus,
  Lead,
  Settings,
  Vehicle,
  TrafficStats,
  TrafficWindow,
  VehicleFormData,
  VehicleListResponse,
} from '@/types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Authenticated request helper for the admin panel (runs in the browser). */
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const isForm = options.body instanceof FormData;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    // An expired token used to be cleared and nothing more, so the panel
    // stayed open: the public endpoints kept answering and only the
    // protected ones failed, which reads as a broken page rather than a
    // finished session. Sign-in itself is exempt — a wrong password is a
    // 401 too, and bouncing the login page to itself helps nobody.
    if (res.status === 401 && path !== '/auth/login') {
      clearToken();
      if (typeof window !== 'undefined') window.location.replace('/admin/login');
    }
    throw new ApiError(res.status, json.message || `Алдаа (${res.status})`);
  }
  return json.data as T;
}

/**
 * The same request, when the envelope's `meta` matters too.
 *
 * The credit list sends per-status counts alongside the rows so the filter
 * tabs can show numbers without a second round trip, and `request` above
 * throws `meta` away. Rather than change its signature everywhere, this
 * sits beside it.
 */
async function requestWithMeta<T, M>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; meta: M }> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      clearToken();
      if (typeof window !== 'undefined') window.location.replace('/admin/login');
    }
    throw new ApiError(res.status, json.message || `Алдаа (${res.status})`);
  }
  return { data: json.data as T, meta: (json.meta || {}) as M };
}

export interface LoginResult {
  token: string;
  user: { id: string; email: string; role: string };
}

export const adminApi = {
  login: (email: string, password: string) =>
    request<LoginResult>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ id: string; email: string; role: string }>('/auth/me'),

  // Fetch ALL vehicles across pages so the admin list never silently caps
  // (the API limits each request to 50). Sold + available, newest first.
  listVehicles: async (): Promise<VehicleListResponse> => {
    const first = await request<VehicleListResponse>(
      '/vehicles?limit=50&sort=newest&page=1'
    );
    const items = [...first.items];
    for (let p = 2; p <= first.pagination.pages; p++) {
      const next = await request<VehicleListResponse>(
        `/vehicles?limit=50&sort=newest&page=${p}`
      );
      items.push(...next.items);
    }
    return {
      items,
      pagination: { ...first.pagination, page: 1, limit: items.length },
    };
  },
  getVehicle: (id: string) => request<Vehicle>(`/vehicles/${id}`),
  createVehicle: (data: VehicleFormData) =>
    request<Vehicle>('/vehicles', { method: 'POST', body: JSON.stringify(data) }),
  updateVehicle: (id: string, data: VehicleFormData) =>
    request<Vehicle>(`/vehicles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteVehicle: (id: string) =>
    request<unknown>(`/vehicles/${id}`, { method: 'DELETE' }),
  setStatus: (id: string, status: 'available' | 'sold') =>
    request<Vehicle>(`/vehicles/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  // /settings/full, not /settings: the public endpoint strips the credit
  // policy down to `enabled`, and the admin screen needs the rest of it.
  getSettings: () => request<Settings>('/settings/full'),
  updateSettings: (data: Partial<Settings>) =>
    request<Settings>('/settings', { method: 'PUT', body: JSON.stringify(data) }),

  listLeads: () => request<Lead[]>('/leads'),
  setLeadStatus: (id: string, status: 'new' | 'contacted') =>
    request<Lead>(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteLead: (id: string) => request<unknown>(`/leads/${id}`, { method: 'DELETE' }),

  // --- credit pre-qualification ---
  listCreditApplications: (status?: CreditStatus) =>
    requestWithMeta<CreditApplication[], { counts: Record<string, number>; total: number }>(
      `/credit/applications${status ? `?status=${status}` : ''}`
    ),
  getCreditApplication: (id: string) =>
    request<CreditApplication>(`/credit/applications/${id}`),
  /**
   * A fresh download link, asked for at the moment of the click.
   *
   * These links are deliberately short-lived, so one handed out when the
   * page loaded is dead by the time anybody reads far enough to want it.
   */
  analyseStatement: (id: string) =>
    request<StatementReading>(`/credit/applications/${id}/statement`, { method: 'POST' }),

  /**
   * What the economist says a description really is. Comes back with the
   * whole reading worked out again, not just the part that changed.
   */
  setStatementBins: (id: string, notes: string[], bin: string) =>
    request<StatementReading>(`/credit/applications/${id}/statement/bins`, {
      method: 'PATCH',
      body: JSON.stringify({ notes, bin }),
    }),

  documentLink: (id: string, docId: string) =>
    request<{ ticket: string }>(`/credit/applications/${id}/documents/${docId}/link`),

  updateCreditApplication: (
    id: string,
    patch: {
      status?: CreditStatus;
      internalNote?: string;
      underwriting?: {
        cib?: {
          pulled: boolean;
          hasBadLoans: boolean;
          badLoansTelecomOnly: boolean;
          badLoans?: { creditor: string; amount?: number | null }[];
          note: string;
        };
        score?: number | null;
        business?: { sector: string; note: string };
        vehicleValuation?: number | null;
      };
    }
  ) =>
    request<CreditApplication>(`/credit/applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteCreditApplication: (id: string) =>
    request<unknown>(`/credit/applications/${id}`, { method: 'DELETE' }),

  /**
   * Asks the assistant about one application. An empty message means
   * "read it and tell me what you see" — the economist's first click.
   */
  askCreditAssistant: (id: string, message: string) =>
    request<{ reply: string; thread: AssistantTurn[] }>(
      `/credit/applications/${id}/assistant`,
      { method: 'POST', body: JSON.stringify({ message }) }
    ),

  clearCreditAssistant: (id: string) =>
    request<{ thread: AssistantTurn[] }>(`/credit/applications/${id}/assistant`, {
      method: 'DELETE',
    }),

  /** Public-site traffic for the dashboard. */
  getTraffic: (window: TrafficWindow) =>
    request<TrafficStats>(`/stats/traffic?window=${window}`),

  /** Re-stamps every existing photo with the current watermark. Re-runnable. */
  rewatermarkVehicles: () =>
    request<{ vehicles: number; updated: number; images: number; skipped: number }>(
      '/vehicles/rewatermark',
      { method: 'POST' }
    ),

  // watermark=true bakes the configured text watermark in (vehicle photos only).
  uploadImages: (files: File[], watermark = false) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('images', f));
    const qs = watermark ? '?watermark=1' : '';
    return request<{ urls: string[] }>(`/upload/images${qs}`, {
      method: 'POST',
      body: fd,
    });
  },
  uploadVideo: (file: File) => {
    const fd = new FormData();
    fd.append('video', file);
    return request<{ url: string }>('/upload/video', { method: 'POST', body: fd });
  },
};
