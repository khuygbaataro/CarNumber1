// The rules of the Sain Hybrid service billing, with no database, no network
// and no imports — so `node --test` can load this file directly.
//
// Money rule: every total anyone sees is added up here from the lines. The
// model reads handwriting and nothing else; it never does the arithmetic.

export type CustomerType = 'victory' | 'other';
export type InvoiceStatus = 'draft' | 'unpaid' | 'paid' | 'void';

export interface ServiceLine {
  name: string;
  qty: number;
  /** The whole line in ₮, not the unit price. null = could not be read. */
  amount: number | null;
}

export interface SlipFields {
  /** Handwritten: which car of that day this was. Not the invoice number. */
  dayNo: number | null;
  serviceDate: string; // YYYY-MM-DD
  customerType: CustomerType | null;
  chassis: string;
  last4: string;
  plate: string;
  customerName: string;
  customerPhone: string;
  carName: string;
  lines: ServiceLine[];
  writtenTotal: number | null;
}

export const MAX_LINES = 40;
export const MAX_AMOUNT = 100_000_000;

// --- Dates. Ulaanbaatar is UTC+8 all year; the server runs in UTC, and a slip
// confirmed at 7 in the morning must not be dated yesterday.
export function ubDate(at: Date = new Date()): string {
  return new Date(at.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * The slips have 2027 printed on them. One used in the last days of 2026 would
 * read as a year ahead, so a date like that is taken back to the year it was.
 */
export function pastYear(day: string, today: string): string {
  if (day <= today) return day;
  const back = `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;
  return isDay(back) && back <= today && back >= addDays(today, -60) ? back : day;
}

// --- Formatting
export const money = (n: number): string =>
  `${Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}₮`;
export const slipLabel = (n?: number | null): string =>
  n ? `№${String(n).padStart(6, '0')}` : '№—';
const shortDay = (day: string): string => `${day.slice(5, 7)}/${day.slice(8, 10)}`;

// --- Identifiers
const clean = (v: unknown, max = 120): string =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/** Full chassis numbers and bare last digits both come in; keep it tidy. */
export function normalizeChassis(v: unknown): string {
  return clean(v, 40).toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

/** The last four digits — how every car is named across the site ("#0938"). */
export function chassisLast4(v: unknown): string {
  const m = normalizeChassis(v).match(/(\d{3,})$/);
  return m ? m[1].slice(-4) : '';
}

const LATIN_TO_CYRILLIC: Record<string, string> = {
  A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У',
};
/** Digits, a space, Cyrillic letters: "1234 УБА". Latin look-alikes are swapped. */
export function normalizePlate(v: unknown): string {
  const s = clean(v, 20)
    .toUpperCase()
    .replace(/[^0-9A-ZА-ЯЁӨҮ]/g, '')
    .replace(/[A-Z]/g, (c) => LATIN_TO_CYRILLIC[c] || c);
  const m = s.match(/^(\d{4})([^\d]{2,3})$/);
  return m ? `${m[1]} ${m[2]}` : s;
}

const amountOf = (v: unknown): number | null => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const n = Math.round(v);
  return n >= 0 && n <= MAX_AMOUNT ? n : null;
};

export const sumLines = (lines: ServiceLine[]): number =>
  lines.reduce((s, l) => s + (l.amount || 0), 0);

/** What the model returned (or an edit asked for) → fields we will store. */
export function normalizeSlip(raw: any, today: string): SlipFields {
  const type: CustomerType | null =
    raw?.customer_type === 'victory' || raw?.customer_type === 'other'
      ? raw.customer_type
      : null;
  const chassis = normalizeChassis(raw?.chassis);
  const lines: ServiceLine[] = (Array.isArray(raw?.lines) ? raw.lines : [])
    .slice(0, MAX_LINES)
    .map((l: any) => ({
      name: clean(l?.name) || '(нэр уншигдсангүй)',
      qty:
        typeof l?.qty === 'number' && Number.isFinite(l.qty) && l.qty > 0 && l.qty < 10_000
          ? l.qty
          : 1,
      amount: amountOf(l?.amount),
    }));
  const no = raw?.day_no;
  return {
    dayNo: Number.isInteger(no) && no > 0 && no < 1000 ? no : null,
    serviceDate: isDay(raw?.date) ? raw.date : today,
    customerType: type,
    chassis,
    last4: chassisLast4(chassis),
    plate: normalizePlate(raw?.plate),
    customerName: clean(raw?.customer_name, 80),
    customerPhone: clean(raw?.customer_phone, 40),
    carName: clean(raw?.car, 80),
    lines,
    writtenTotal: amountOf(raw?.written_total),
  };
}

export interface SlipContext {
  today: string;
  /** Another live invoice has this number on the same day. */
  numberTaken?: boolean;
  /** Another live invoice has the same car, day and total. */
  looksDuplicate?: boolean;
  /** Cars on the Victory site ending in these digits. */
  vehicleMatches?: number;
  dateWasRead?: boolean;
}

/**
 * `blocking` must be fixed before the slip can become an invoice.
 * `warnings` are shown, and the person decides.
 */
export function checkSlip(f: SlipFields, ctx: SlipContext) {
  const blocking: string[] = [];
  const warnings: string[] = [];

  if (!f.customerType) blocking.push('Victory Car уу, бусад харилцагч уу гэдэг нь тодорхойгүй');
  if (f.customerType === 'victory' && !f.last4)
    blocking.push('Арлын дугаарын сүүлийн 4 орон уншигдсангүй');
  if (f.customerType === 'other' && !f.plate && !f.customerName)
    blocking.push('Улсын дугаар эсвэл захиалагчийн нэр алга');
  if (!f.lines.length) blocking.push('Хийсэн ажил уншигдсангүй');
  f.lines.forEach((l, i) => {
    if (l.amount === null) blocking.push(`${i + 1}-р мөр (${l.name})-ийн үнэ уншигдсангүй`);
  });
  const total = sumLines(f.lines);
  if (f.lines.length && total <= 0 && !blocking.length) blocking.push('Нийт дүн 0₮ байна');

  if (f.dayNo && ctx.numberTaken)
    blocking.push(
      `${f.serviceDate}-ний №${f.dayNo} падаан аль хэдийн бүртгэгдсэн — дугаар, огноогоо шалгана уу`
    );

  if (ctx.dateWasRead === false) warnings.push('Огноо уншигдаагүй тул өнөөдрөөр тавилаа');
  if (f.serviceDate > ctx.today) warnings.push('Огноо ирээдүйд байна');
  else if (f.serviceDate < addDays(ctx.today, -60)) warnings.push('Огноо 2 сараас хуучин байна');
  if (f.writtenTotal !== null && f.writtenTotal !== total)
    warnings.push(
      `Падаан дээрх нийт дүн ${money(f.writtenTotal)}, мөрүүдийн нийлбэр ${money(total)} — зөрж байна`
    );
  f.lines.forEach((l, i) => {
    if (l.amount !== null && l.amount > 0 && l.amount < 1000)
      warnings.push(`${i + 1}-р мөрийн үнэ ${money(l.amount)} — тэг дутуу байж магадгүй`);
  });
  if (ctx.looksDuplicate)
    warnings.push('Яг ийм машин, огноо, дүнтэй нэхэмжлэх аль хэдийн байна — давхар биш үү?');
  if (f.customerType === 'victory' && f.last4) {
    if (ctx.vehicleMatches === 0)
      warnings.push(`#${f.last4} дугаартай машин Victory Car-ын сайтад олдсонгүй`);
    else if ((ctx.vehicleMatches || 0) > 1)
      warnings.push(`#${f.last4} дугаартай ${ctx.vehicleMatches} машин байна`);
  }
  return { blocking, warnings, total };
}

// --- Texts sent to Messenger
export interface InvoiceLike {
  slipNo?: number | null;
  dayNo?: number | null;
  customerType?: CustomerType | null;
  last4?: string;
  chassis?: string;
  plate?: string;
  customerName?: string;
  customerPhone?: string;
  carName?: string;
  serviceDate: string;
  lines: ServiceLine[];
  total: number;
  status?: InvoiceStatus;
  paidDate?: string | null;
}

const dayLine = (v: { serviceDate: string; dayNo?: number | null }): string =>
  `📅 ${v.serviceDate}${v.dayNo ? ` · өдрийн №${v.dayNo}` : ''}`;

export function carLabel(v: InvoiceLike): string {
  if (v.customerType === 'victory')
    return [v.carName, v.last4 && `#${v.last4}`].filter(Boolean).join(' ') || 'Машин';
  return [v.plate, v.carName, v.customerName].filter(Boolean).join(' · ') || 'Машин';
}

export function linesText(lines: ServiceLine[]): string {
  return lines
    .map(
      (l, i) =>
        `${i + 1}. ${l.name}${l.qty !== 1 ? ` ×${l.qty}` : ''} — ${
          l.amount === null ? '❓' : money(l.amount)
        }`
    )
    .join('\n');
}

export function draftText(f: SlipFields, check: ReturnType<typeof checkSlip>): string {
  const who =
    f.customerType === 'victory'
      ? `🚗 Victory Car · ${carLabel({ ...f, total: 0 })}`
      : f.customerType === 'other'
        ? `🚗 Бусад · ${carLabel({ ...f, total: 0 })}${f.customerPhone ? ` · ${f.customerPhone}` : ''}`
        : '🚗 Харилцагч: ❓';
  return [
    '📝 Падаан',
    who,
    f.chassis && f.chassis !== f.last4 ? `Арал: ${f.chassis}` : '',
    dayLine(f),
    '',
    linesText(f.lines) || '(мөр алга)',
    '',
    `НИЙТ: ${money(check.total)}`,
    ...(check.blocking.length ? ['', '⛔ Засах шаардлагатай:', ...check.blocking.map((x) => `• ${x}`)] : []),
    ...(check.warnings.length ? ['', '⚠️ Анхаарна уу:', ...check.warnings.map((x) => `• ${x}`)] : []),
  ]
    .filter((x, i, a) => x !== '' || (i > 0 && a[i - 1] !== ''))
    .join('\n');
}

export function invoiceText(v: InvoiceLike): string {
  return [
    `🧾 НЭХЭМЖЛЭХ ${slipLabel(v.slipNo)}`,
    'Сайн Хайбрид сервис' + (v.customerType === 'victory' ? ' → Victory Car' : ''),
    `🚗 ${carLabel(v)}`,
    dayLine(v),
    '',
    linesText(v.lines),
    '',
    `НИЙТ: ${money(v.total)}`,
  ].join('\n');
}

/**
 * "Victory Car-ын төлсөн төлбөрийг харъя": what is still owed, and what was
 * paid over the last seven days, today included.
 */
export function reportText(
  invoices: InvoiceLike[],
  today: string,
  opts: { customerType: CustomerType; drafts?: number }
): string {
  const mine = invoices.filter((v) => v.customerType === opts.customerType);
  const unpaid = mine
    .filter((v) => v.status === 'unpaid')
    .sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));
  const from = addDays(today, -6);
  const paid = mine.filter(
    (v) => v.status === 'paid' && v.paidDate && v.paidDate >= from && v.paidDate <= today
  );
  const sum = (list: InvoiceLike[]) => list.reduce((s, v) => s + v.total, 0);
  const row = (v: InvoiceLike) => `${slipLabel(v.slipNo)} ${carLabel(v)} (${shortDay(v.serviceDate)}) — ${money(v.total)}`;

  const out = [
    opts.customerType === 'victory' ? '📋 VICTORY CAR-ЫН ТӨЛБӨР' : '📋 БУСАД ХАРИЛЦАГЧИЙН ТӨЛБӨР',
    today,
    '',
  ];
  if (unpaid.length) {
    out.push(`🔴 Төлөгдөөгүй: ${unpaid.length} нэхэмжлэх`);
    unpaid.forEach((v, i) => out.push(`${i + 1}. ${row(v)}`));
    out.push(`Нийт төлөх: ${money(sum(unpaid))}`);
  } else {
    out.push('🟢 Төлөгдөөгүй нэхэмжлэх алга.');
  }
  out.push('');
  if (paid.length) {
    out.push(`✅ Сүүлийн 7 хоногт төлсөн (${shortDay(from)}–${shortDay(today)}):`);
    const days = [...new Set(paid.map((v) => v.paidDate as string))].sort().reverse();
    for (const day of days) {
      const list = paid.filter((v) => v.paidDate === day);
      out.push(`${shortDay(day)} — ${money(sum(list))}`);
      list.forEach((v) => out.push(`   • ${row(v)}`));
    }
    out.push(`7 хоногт нийт: ${money(sum(paid))}`);
  } else {
    out.push('✅ Сүүлийн 7 хоногт төлсөн төлбөр алга.');
  }
  if (opts.drafts)
    out.push('', `⏳ Баталгаажуулаагүй ${opts.drafts} падаан байна — дээрх дүнд ороогүй.`);
  return out.join('\n');
}

/** Messenger caps a message at 2000 characters; break between lines. */
export function splitText(text: string, max = 1900): string[] {
  const parts: string[] = [];
  let cur = '';
  for (let line of text.split('\n')) {
    while (line.length > max) {
      if (cur) parts.push(cur);
      cur = '';
      parts.push(line.slice(0, max));
      line = line.slice(max);
    }
    if (cur && cur.length + 1 + line.length > max) {
      parts.push(cur);
      cur = line;
    } else cur = cur ? `${cur}\n${line}` : line;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

/** A bare "yes" — the whole message, never a word found inside a sentence. */
export function isYes(text: string): boolean {
  return /^(зөв|зөв байна|тийм|батал|баталъя|баталлаа|бүртгэ|болно|ок|ok|okay|yes|confirm|zuv|zov|zow|zuw|tiim|batal|burtge|bolno)[.!\s]*$/i.test(
    text.trim()
  );
}
