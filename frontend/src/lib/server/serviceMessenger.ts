import crypto from 'crypto';
import { splitText } from './serviceLogic';

// Messenger plumbing for the SERVICE page — a different Facebook page and app
// from the add-car bot, so it has its own three secrets. On the add-car page a
// photo means "a photo of a car"; here it means "a repair slip". One page
// could not tell the two apart.
const env = (name: string) => (process.env[name] || '').trim().replace(/^["']|["']$/g, '');
const GRAPH = (process.env.SERVICE_GRAPH_BASE || 'https://graph.facebook.com/v23.0').trim();

export const serviceVerifyToken = () => env('SERVICE_VERIFY_TOKEN');

/** Unlike the add-car bot this fails closed: no secret, no entry. */
export function verifyServiceSignature(raw: string, header: string | null): boolean {
  const secret = env('SERVICE_APP_SECRET');
  if (!secret) {
    console.error('[service] SERVICE_APP_SECRET is not set — refusing webhook');
    return false;
  }
  if (!header?.startsWith('sha256=')) return false;
  const a = crypto.createHmac('sha256', secret).update(raw, 'utf8').digest();
  const b = Buffer.from(header.slice(7), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function post(psid: string, message: unknown): Promise<boolean> {
  const token = env('SERVICE_PAGE_ACCESS_TOKEN');
  if (!token) {
    console.error('[service] SERVICE_PAGE_ACCESS_TOKEN is not set');
    return false;
  }
  try {
    const res = await fetch(`${GRAPH}/me/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ recipient: { id: psid }, messaging_type: 'RESPONSE', message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return true;
    console.error(`[service] Graph ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  } catch (e) {
    console.error('[service] send failed:', e instanceof Error ? e.message : e);
  }
  return false;
}

export interface Button {
  title: string; // Facebook cuts at 20 characters
  payload: string;
}

/** True only when every part was accepted by Facebook. */
export async function send(psid: string, text: string, quick?: Button[]): Promise<boolean> {
  const parts = splitText(text);
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const ok = await post(psid, {
      text: parts[i],
      ...(last && quick?.length
        ? {
            quick_replies: quick.map((q) => ({
              content_type: 'text',
              title: q.title.slice(0, 20),
              payload: q.payload,
            })),
          }
        : {}),
    });
    if (!ok) return false;
  }
  return true;
}

export const sendButtons = (psid: string, text: string, buttons: Button[]) =>
  post(psid, {
    attachment: {
      type: 'template',
      payload: {
        template_type: 'button',
        text: text.slice(0, 640),
        buttons: buttons
          .slice(0, 3)
          .map((b) => ({ type: 'postback', title: b.title.slice(0, 20), payload: b.payload })),
      },
    },
  });

/** The person's Facebook name, so the admin knows whom they are approving. */
export async function profileName(psid: string): Promise<string> {
  try {
    const res = await fetch(`${GRAPH}/${encodeURIComponent(psid)}?fields=first_name,last_name`, {
      headers: { Authorization: `Bearer ${env('SERVICE_PAGE_ACCESS_TOKEN')}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return '';
    const j = await res.json();
    return [j.first_name, j.last_name].filter(Boolean).join(' ').slice(0, 80);
  } catch {
    return '';
  }
}

export interface ServiceEventIn {
  id: string; // dedupe key
  psid: string;
  text: string;
  images: string[];
  payload: string; // from a button or a quick reply
}

export function parseServiceEvents(body: any): ServiceEventIn[] {
  const out: ServiceEventIn[] = [];
  if (body?.object !== 'page') return out;
  for (const entry of Array.isArray(body.entry) ? body.entry : []) {
    for (const m of Array.isArray(entry?.messaging) ? entry.messaging : []) {
      const psid = m?.sender?.id;
      if (typeof psid !== 'string' || !/^\d{1,40}$/.test(psid)) continue;
      const msg = m.message;
      if (msg?.is_echo || (!msg && !m.postback)) continue;
      const images = (Array.isArray(msg?.attachments) ? msg.attachments : [])
        // The thumbs-up arrives as an image too. It is not a slip.
        .filter((a: any) => a?.type === 'image' && a.payload?.url && !a.payload.sticker_id)
        .map((a: any) => String(a.payload.url));
      const text = typeof msg?.text === 'string' ? msg.text.trim() : '';
      const payload = String(m.postback?.payload || msg?.quick_reply?.payload || '');
      if (!text && !images.length && !payload) continue;
      out.push({
        id: String(msg?.mid || m.postback?.mid || `${psid}:${m.timestamp}:${payload}`),
        psid,
        text,
        images,
        payload,
      });
    }
  }
  return out;
}
