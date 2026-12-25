import { NextRequest, NextResponse } from 'next/server';
import { serviceDB } from './serviceModels';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Admin routes here use the same login as the rest of the admin panel: the
 * token is handed to the backend, which is the only one able to vouch for it.
 */
async function requireAdmin(req: NextRequest): Promise<string> {
  const authorization = req.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) throw new HttpError(401, 'Нэвтэрнэ үү');
  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: authorization },
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(502, 'Нэвтрэлтийг шалгаж чадсангүй. Дахин оролдоно уу.');
  }
  if (res.status === 401 || res.status === 403) throw new HttpError(401, 'Нэвтрэх эрх хүчингүй байна');
  const email = res.ok ? (await res.json().catch(() => null))?.data?.email : null;
  if (typeof email !== 'string' || !email)
    throw new HttpError(502, 'Нэвтрэлтийг шалгаж чадсангүй. Дахин оролдоно уу.');
  return email;
}

/** Wraps a route: login, database, and errors as `{success:false,message}`. */
export function adminRoute(
  fn: (req: NextRequest, admin: string) => Promise<unknown>
): (req: NextRequest) => Promise<Response> {
  return async (req) => {
    try {
      const admin = await requireAdmin(req);
      await serviceDB();
      const data = await fn(req, admin);
      return data instanceof Response ? data : NextResponse.json({ success: true, data });
    } catch (e) {
      const known = e instanceof HttpError;
      if (!known) console.error('[service admin]', e instanceof Error ? e.message : e);
      return NextResponse.json(
        { success: false, message: known ? e.message : 'Серверийн алдаа гарлаа' },
        { status: known ? e.status : 500 }
      );
    }
  };
}

export async function jsonBody(req: NextRequest): Promise<any> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Буруу хүсэлт');
  return body;
}

export function idList(v: unknown): string[] {
  const ids = Array.isArray(v) ? [...new Set(v)] : [];
  if (!ids.length || ids.length > 500 || !ids.every((x) => typeof x === 'string' && /^[a-f0-9]{24}$/.test(x)))
    throw new HttpError(400, 'Нэхэмжлэх сонгоно уу');
  return ids as string[];
}
