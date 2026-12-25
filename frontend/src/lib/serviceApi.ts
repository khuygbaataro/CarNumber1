import { clearToken, getToken } from './auth';

export interface ServiceLine { name: string; qty: number; amount: number | null }
export interface ServiceInvoice {
  _id: string;
  status: 'unpaid' | 'paid' | 'void';
  slipNo: number;
  chassis: string;
  last4: string;
  carName: string;
  serviceDate: string;
  lines: ServiceLine[];
  total: number;
  image: string;
  paidDate: string | null;
  paidBy: string;
}
export interface Bank {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  changedBy: string;
  changedAt: string | null;
}
interface Sum { total: number; count: number }
export interface ServiceData {
  rows: ServiceInvoice[];
  summary: { unpaid: Sum; week: Sum; drafts: number };
  bank: Bank;
}
export type Role = 'pending' | 'sain' | 'victory' | 'blocked';
export interface Contact { _id: string; name: string; code: string; role: Role; lastSeenAt: string }
export interface PayResult {
  count: number;
  total: number;
  complete: boolean;
  notified: { sent: number; total: number };
}

// These routes live in this Next app, not on the Express backend, so they are
// same-origin — but they take the same admin token.
async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`/api/service${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${getToken() || ''}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (res.status === 401) {
    clearToken();
    window.location.href = '/admin/login';
    throw new Error('Дахин нэвтэрнэ үү');
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || 'Алдаа гарлаа');
  return res;
}
const json = async <T,>(path: string, method = 'GET', body?: unknown): Promise<T> =>
  (await (await call(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) })).json()).data;

export const serviceApi = {
  list: (query: string) => json<ServiceData>(`/invoices?${query}`),
  pay: (ids: string[], expectedTotal: number) => json<PayResult>('/pay', 'POST', { ids, expectedTotal }),
  unpay: (id: string) => json<{ ok: true }>('/unpay', 'POST', { id }),
  saveBank: (b: Pick<Bank, 'bankName' | 'accountNumber' | 'accountHolder'>) => json<Bank>('/settings', 'PUT', b),
  contacts: () => json<Contact[]>('/contacts'),
  setRole: (id: string, role: Role) => json<Contact>('/contacts', 'PATCH', { id, role }),
  lastSlip: () => json<{ last: number }>('/slips'),
  reserve: (sheets: number) => json<{ first: number; last: number }>('/slips', 'POST', { sheets }),
  excel: async (query: string) => {
    const blob = await (await call(`/export?${query}`)).blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sain-hybrid.xlsx';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
