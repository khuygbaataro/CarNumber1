import { NextRequest, NextResponse, after } from 'next/server';
import { handleServiceEvent } from '@/lib/server/serviceBot';
import {
  parseServiceEvents, serviceVerifyToken, verifyServiceSignature,
} from '@/lib/server/serviceMessenger';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Facebook's one-time handshake when the webhook address is saved.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const token = serviceVerifyToken();
  if (token && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === token) {
    return new NextResponse(q.get('hub.challenge') || '', { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verifyServiceSignature(raw, req.headers.get('x-hub-signature-256'))) {
    return new NextResponse('Invalid signature', { status: 403 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse('Bad request', { status: 400 });
  }
  const events = parseServiceEvents(body);
  // Answer at once: reading a slip outlasts Facebook's patience, and a slow
  // webhook is redelivered and eventually switched off.
  after(() => Promise.all(events.map(handleServiceEvent)));
  return NextResponse.json({ ok: true });
}
