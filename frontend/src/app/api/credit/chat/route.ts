import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/server/db';
import { CreditChat, Settings, Vehicle } from '@/lib/server/models';
import { replyTo, type ChatTurn } from '@/lib/server/creditChat';
import { isComplete, nextSlot, type Answers } from '@/lib/server/creditSlots';

/**
 * The public credit assistant's endpoint.
 *
 * It keeps the transcript, calls the model, and hands back what to say.
 * What it deliberately does NOT do is create the application itself: the
 * browser posts that to the backend's own /credit/applications, the same
 * call the written form makes. That endpoint already re-reads the car's
 * price from the database, confirms every uploaded file against
 * Cloudinary, checks the policy is switched on, mints the reference and
 * rate-limits by the buyer's own address. Going through it means one
 * path into the office's queue instead of two that have to agree.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CHAT_TTL_DAYS = 30;
/** Enough conversation for a careful buyer, not enough to be a bill. */
const MAX_MESSAGES = 60;
const MAX_INPUT_CHARS = 1500;

const bad = (message: string, status = 400) =>
  NextResponse.json({ success: false, message }, { status });

const OPENER =
  'Сайн байна уу. Би Victory Car-ийн зээлийн судалгааны туслах байна. ' +
  'Хэдэн асуулт асууж, мэдээллийг тань цэгцлээд зээлийн эдийн засагчид дамжуулна. ' +
  'Эхлэхийн тулд мэдээллийг тань ашиглах, зээлийн мэдээллийн сангаас лавлагаа авах ' +
  'зөвшөөрлийг тань асууя. Зөвшөөрч байна уу?';

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return bad('Хүсэлт уншигдахгүй байна.');
  }

  const sessionId = String(body.sessionId || '').trim();
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(sessionId)) return bad('Сешн буруу байна.');

  await connectDB();

  // The showroom has to have switched the thing on, same as the form.
  const settings = await Settings.findOne().lean<{ creditPolicy?: { enabled?: boolean } }>();
  if (!settings?.creditPolicy?.enabled) {
    return bad('Зээлийн судалгаа одоогоор идэвхгүй байна.', 503);
  }

  let session = await CreditChat.findOne({ sessionId });

  // --- opening the conversation -------------------------------------
  if (!session) {
    const vehicleId = String(body.vehicleId || '').trim();
    if (!/^[a-f\d]{24}$/i.test(vehicleId)) return bad('Машин олдсонгүй.');

    const vehicle = await Vehicle.findById(vehicleId).lean<{
      brand: string; model: string; year: number; status: string;
    }>();
    if (!vehicle) return bad('Машин олдсонгүй.', 404);
    if (vehicle.status === 'sold') return bad('Энэ машин зарагдсан байна.', 409);

    const vehicleName = `${vehicle.brand} ${vehicle.model} ${vehicle.year}`.trim();

    session = await CreditChat.create({
      sessionId,
      vehicleId,
      vehicleName,
      wantsZeroDown: Boolean(body.wantsZeroDown),
      messages: [{ role: 'assistant', content: OPENER, at: new Date() }],
      answers: {},
      expiresAt: new Date(Date.now() + CHAT_TTL_DAYS * 24 * 60 * 60 * 1000),
    });

    return NextResponse.json({
      success: true,
      data: { reply: OPENER, asking: 'consent', complete: false, vehicleName },
    });
  }

  if (session.submitted) {
    return NextResponse.json({
      success: true,
      data: {
        reply:
          'Хүсэлт тань аль хэдийн илгээгдсэн байна. Зээлийн эдийн засагч тантай ' +
          'утсаар холбогдоно.',
        asking: null,
        complete: true,
        reference: session.reference,
      },
    });
  }

  // --- a file arrived, not a sentence -------------------------------
  const doc = body.document as
    | { kind?: string; publicId?: string; originalName?: string; bytes?: number; format?: string }
    | undefined;

  if (doc) {
    const kind = String(doc.kind || '');
    if (!['cib', 'score', 'statement'].includes(kind)) return bad('Файлын төрөл буруу байна.');
    if (!String(doc.publicId || '').trim()) return bad('Файл дутуу байна.');

    // One of each kind. A second upload replaces the first rather than
    // piling up, which is what somebody re-attaching a file means.
    const documents = (session.documents || []).filter(
      (d: { kind: string }) => d.kind !== kind
    );
    documents.push({
      kind,
      publicId: String(doc.publicId),
      originalName: String(doc.originalName || '').slice(0, 160),
      bytes: Number(doc.bytes) || 0,
      format: String(doc.format || '').slice(0, 12),
    });
    session.documents = documents;

    const answers: Answers = {
      ...(session.answers || {}),
      documents: documents.map((d: { kind: string }) => ({ kind: d.kind })),
    };
    session.answers = answers;

    const label =
      kind === 'cib' ? 'Зээлийн мэдээллийн сангийн лавлагаа'
      : kind === 'score' ? 'Зээлжих зэрэглэлийн онооны лавлагаа'
      : 'Банкны хуулга';

    const still = nextSlot(answers);
    const reply = still
      ? `${label} хүлээн авлаа.`
      : 'Бүх файл хүлээн авлаа. Мэдээлэл бүрэн боллоо.';

    session.messages.push({ role: 'assistant', content: reply, at: new Date() });
    await session.save();

    return NextResponse.json({
      success: true,
      data: {
        reply,
        asking: still,
        complete: isComplete(answers),
        payload: isComplete(answers) ? buildPayload(session) : null,
      },
    });
  }

  // --- an ordinary message ------------------------------------------
  const message = String(body.message || '').trim().slice(0, MAX_INPUT_CHARS);
  if (!message) return bad('Мессеж хоосон байна.');

  if ((session.messages || []).length >= MAX_MESSAGES) {
    return bad(
      'Яриа хэтэрхий урт боллоо. Утсаар холбогдвол илүү хурдан байх болно: 9909 9191.',
      429
    );
  }

  const history: ChatTurn[] = (session.messages || [])
    .slice(-20)
    .map((m: { role: string; content: string }) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    }));

  let result;
  try {
    result = await replyTo(
      {
        vehicleName: session.vehicleName,
        wantsZeroDown: session.wantsZeroDown,
        answers: (session.answers || {}) as Answers,
        history,
      },
      message
    );
  } catch (error) {
    // Nothing about the buyer goes into this line.
    console.error('[credit-chat] model call failed:', (error as Error).message);
    return bad('Түр алдаа гарлаа. Дахин оролдоно уу.', 502);
  }

  session.messages.push({ role: 'user', content: message, at: new Date() });
  session.messages.push({ role: 'assistant', content: result.reply, at: new Date() });
  session.answers = { ...result.answers, documents: result.answers.documents };
  if (result.blocked.length) {
    session.blocked = [...new Set([...(session.blocked || []), ...result.blocked])];
  }
  await session.save();

  return NextResponse.json({
    success: true,
    data: {
      reply: result.reply,
      asking: result.asking,
      complete: result.complete,
      payload: result.complete ? buildPayload(session) : null,
    },
  });
}

/**
 * What the browser posts on to the backend. The same shape the written
 * form sends, so one endpoint serves both.
 */
function buildPayload(session: {
  vehicleId: string;
  wantsZeroDown: boolean;
  answers: Answers;
  documents: { kind: string; publicId: string; originalName?: string; bytes?: number; format?: string }[];
  messages: { role: string; content: string }[];
}) {
  const a = session.answers || {};
  return {
    vehicleId: session.vehicleId,
    wantsZeroDown: Boolean(session.wantsZeroDown) || Number(a.downAmount) === 0,
    name: a.name || '',
    phone: a.phone || '',
    consent: a.consent === true,
    employment: 'business',
    monthlyIncome: Number(a.monthlyIncome) || 0,
    monthlyDebt: Number(a.monthlyDebt) || 0,
    termMonths: Number(a.termMonths) || 0,
    creditScore: a.declaredScore ?? null,
    downAmount: Number(a.downAmount) || 0,
    sector: a.sector || '',
    activity: a.activity || '',
    declaredArrears: a.declaredArrears || '',
    source: 'chat',
    documents: (session.documents || []).map((d) => ({
      kind: d.kind,
      publicId: d.publicId,
      originalName: d.originalName || '',
      bytes: d.bytes || 0,
      format: d.format || '',
    })),
    transcript: (session.messages || []).map((m) => ({ role: m.role, content: m.content })),
  };
}
