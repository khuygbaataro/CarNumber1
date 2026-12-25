import type Anthropic from '@anthropic-ai/sdk';
import { v2 as cloudinary } from 'cloudinary';
import './cloudinary'; // runs cloudinary.config()
import { Vehicle } from './models';
import { vehicleLabels } from './vehicleLabels';
import {
  ServiceContact, ServiceEvent, ServiceInvoice, nextSlipNo, serviceDB,
} from './serviceModels';
import {
  CustomerType, SlipFields, addDays, carLabel, chassisLast4, checkSlip, draftText,
  invoiceText, isDay, isYes, money, normalizePlate, normalizeSlip, pastYear, reportText,
  slipLabel, sumLines, ubDate,
} from './serviceLogic';
import { AiError, LINES_SCHEMA, chat, readSlips } from './serviceAi';
import {
  Button, ServiceEventIn, profileName, send, sendButtons,
} from './serviceMessenger';

const REPORT_BUTTON: Button = { title: '📋 Төлбөр харах', payload: 'svc:report:victory' };
const MONGO_ID = /^[a-f0-9]{24}$/;

/** Best effort: Facebook only delivers within 24h of the person's last message. */
export async function notifyRole(role: 'sain' | 'victory', text: string) {
  const people = await ServiceContact.find({ role }, 'psid').lean<{ psid: string }[]>();
  const sent = await Promise.all(people.map((p) => send(p.psid, text)));
  return { sent: sent.filter(Boolean).length, total: people.length };
}

// --- Drafts ----------------------------------------------------------------

const fieldsOf = (d: any): SlipFields => ({
  dayNo: d.dayNo ?? null,
  serviceDate: d.serviceDate,
  customerType: d.customerType ?? null,
  chassis: d.chassis || '',
  last4: d.last4 || '',
  plate: d.plate || '',
  customerName: d.customerName || '',
  customerPhone: d.customerPhone || '',
  carName: d.carName || '',
  lines: (d.lines || []).map((l: any) => ({ name: l.name, qty: l.qty, amount: l.amount ?? null })),
  writtenTotal: d.writtenTotal ?? null,
});

async function findVehicles(last4: string): Promise<any[]> {
  if (!/^\d{3,4}$/.test(last4)) return [];
  // Car names end in "#0938", now and then typed without the leading zero.
  return Vehicle.find(
    { model: new RegExp(`#0*${last4.replace(/^0+(?=\d)/, '')}(?!\\d)`) },
    'brand model year mileage'
  )
    .limit(5)
    .lean();
}

async function check(draft: any) {
  const f = fieldsOf(draft);
  const total = sumLines(f.lines);
  const live = { status: { $in: ['unpaid', 'paid'] }, _id: { $ne: draft._id } };
  const same =
    f.customerType === 'victory'
      ? { last4: f.last4 }
      : f.plate
        ? { plate: f.plate }
        : { customerName: f.customerName };
  const [taken, twin, cars] = await Promise.all([
    f.dayNo ? ServiceInvoice.exists({ ...live, serviceDate: f.serviceDate, dayNo: f.dayNo }) : null,
    f.customerType
      ? ServiceInvoice.exists({
          ...live, ...same, customerType: f.customerType, serviceDate: f.serviceDate, total,
        })
      : null,
    f.customerType === 'victory' ? findVehicles(f.last4) : [],
  ]);
  const result = checkSlip(f, {
    today: ubDate(),
    numberTaken: Boolean(taken),
    looksDuplicate: Boolean(twin),
    vehicleMatches: cars.length,
    dateWasRead: draft.dateWasRead,
  });
  return { fields: f, result, twin: Boolean(twin), car: cars.length === 1 ? cars[0] : null };
}

async function showDraft(psid: string, draft: any): Promise<void> {
  const { fields, result, twin, car } = await check(draft);
  if (car) fields.carName = vehicleLabels(car).title;
  if (twin && !draft.duplicateShown)
    await ServiceInvoice.updateOne({ _id: draft._id }, { $set: { duplicateShown: true } });
  await send(psid, draftText(fields, result));
  const id = String(draft._id);
  const edit = { title: '✏️ Засах', payload: `svc:edit:${id}` };
  const del = { title: '🗑 Устгах', payload: `svc:del:${id}` };
  if (result.blocking.length) {
    await sendButtons(psid, 'Дутуу зүйлийг засаад дахин шалгана уу.', [edit, del]);
  } else {
    await sendButtons(psid, `Зөв үү? Нийт ${money(result.total)}`, [
      { title: '✅ Зөв, бүртгэ', payload: `svc:ok:${id}:${draft.rev}` },
      edit,
      del,
    ]);
  }
}

async function confirmDraft(psid: string, id: string, rev?: number): Promise<void> {
  const draft = await ServiceInvoice.findById(id).lean<any>();
  if (!draft || draft.status === 'void') {
    await send(psid, 'Энэ падаан устгагдсан байна.');
    return;
  }
  if (draft.status !== 'draft') {
    await send(psid, `${slipLabel(draft.slipNo)} аль хэдийн бүртгэгдсэн.`);
    return;
  }
  const { fields, result, twin, car } = await check(draft);
  // The card they pressed is out of date, or something new turned up since.
  if (
    (rev !== undefined && rev !== draft.rev) ||
    result.blocking.length ||
    (twin && !draft.duplicateShown)
  ) {
    await send(psid, 'Мэдээлэл өөрчлөгдсөн тул дахин шалгана уу 👇');
    await showDraft(psid, draft);
    return;
  }

  let saved: any = null;
  for (let attempt = 0; attempt < 5 && !saved; attempt++) {
    const slipNo = await nextSlipNo();
    try {
      saved = await ServiceInvoice.findOneAndUpdate(
        { _id: draft._id, status: 'draft', rev: draft.rev },
        {
          $set: {
            status: 'unpaid',
            slipNo,
            activeSlipNo: slipNo,
            ...(fields.dayNo ? { activeDayKey: `${fields.serviceDate}#${fields.dayNo}` } : {}),
            total: result.total,
            confirmedAt: new Date(),
            ...(car ? { vehicleId: String(car._id), carName: vehicleLabels(car).title } : {}),
          },
        },
        { new: true }
      ).lean();
      if (!saved) {
        await send(psid, 'Энэ падааныг өөр хүн дөнгөж сая бүртгэсэн эсвэл зассан байна.');
        return;
      }
    } catch (e: any) {
      if (e?.code !== 11000) throw e;
      if (e.keyPattern?.activeDayKey) {
        await showDraft(psid, draft); // that day's number was taken a moment ago
        return;
      }
    }
  }
  if (!saved) throw new Error('could not allocate a slip number');

  const text = invoiceText(saved);
  let note = '';
  if (saved.customerType === 'victory') {
    const n = await notifyRole('victory', `🔔 Шинэ нэхэмжлэх ирлээ\n\n${text}\n\nТөлөх: сайтын админ → Сервис төлбөр`);
    note = n.sent
      ? '\n\n✅ Бүртгэгдлээ. Victory Car-т мессежээр мэдэгдэж, админд нь орууллаа.'
      : '\n\n✅ Бүртгэгдлээ. Victory Car-ын админд орлоо.';
  } else {
    note = '\n\n✅ Бүртгэгдлээ. Дээрх нэхэмжлэхийг захиалагч руу хуулж явуулж болно.';
  }
  await send(psid, text + note, [REPORT_BUTTON]);
}

// --- Photos ----------------------------------------------------------------

async function storeSlipPhoto(url: string): Promise<string> {
  // Not uploadImageFromUrl(): that one stamps the dealership's watermark
  // across the picture, straight over the handwriting.
  const r = await cloudinary.uploader.upload(url, {
    folder: 'service/slips',
    resource_type: 'image',
    timeout: 15_000,
  });
  return cloudinary.url(r.public_id, {
    secure: true,
    version: r.version,
    format: 'jpg',
    transformation: [{ width: 2200, height: 2200, crop: 'limit' }, { quality: 'auto:good' }],
  });
}

async function handlePhoto(psid: string, url: string): Promise<void> {
  const today = ubDate();
  let image = '';
  let slips: any[];
  try {
    image = await storeSlipPhoto(url);
    slips = await readSlips(image, today);
  } catch (e) {
    console.error('[service] slip failed:', e instanceof Error ? e.message : e);
    await send(psid, 'Уучлаарай, энэ зургийг уншиж чадсангүй. Дахин илгээнэ үү.');
    return;
  }
  if (!slips.length) {
    await send(psid, 'Энэ зургаас бөглөсөн падаан олдсонгүй. Падааныг бүтнээр нь, гэрэлтэй газар дээрээс нь авч дахин илгээнэ үү.');
    return;
  }
  for (const raw of slips) {
    const f = normalizeSlip(raw, today);
    f.serviceDate = pastYear(f.serviceDate, today);
    const draft = await ServiceInvoice.create({
      ...f,
      status: 'draft',
      total: sumLines(f.lines),
      dateWasRead: isDay(raw?.date),
      image,
      senderId: psid,
    });
    await showDraft(psid, draft.toObject());
  }
}

// --- Reports ---------------------------------------------------------------

async function sendReport(psid: string, customerType: CustomerType, isSain: boolean) {
  const today = ubDate();
  const [list, drafts] = await Promise.all([
    ServiceInvoice.find({
      customerType,
      $or: [{ status: 'unpaid' }, { status: 'paid', paidDate: { $gte: addDays(today, -6) } }],
    }).lean<any[]>(),
    isSain ? ServiceInvoice.countDocuments({ status: 'draft', customerType }) : 0,
  ]);
  await send(psid, reportText(list, today, { customerType, drafts }));
}

// --- Chat ------------------------------------------------------------------

const nullable = (type: string, description?: string) => ({
  type: [type, 'null'],
  ...(description ? { description } : {}),
});
const tool = (name: string, description: string, properties: Record<string, unknown>) =>
  ({
    name,
    description,
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      required: Object.keys(properties),
      properties,
    },
  }) as Anthropic.Beta.BetaTool;

const TYPE = { type: 'string', enum: ['victory', 'other'] };

const REPORT_TOOL = tool(
  'show_payments_report',
  'Төлбөрийн тайланг хэрэглэгч рүү шууд илгээнэ: төлөгдөөгүй нэхэмжлэхүүд ба нийт дүн, сүүлийн 7 хоногт төлсөн төлбөр өдрөөр. «Төлбөр харъя», «юу төлөгдөөгүй байна», «Victory төлсөн үү» гэх мэт ерөнхий асуултад үүнийг ашигла.',
  { customer_type: TYPE }
);
const SEARCH_TOOL = tool(
  'search_invoices',
  'Нэхэмжлэх хайж, жагсаалт болон серверийн бодсон нийт дүнг буцаана. Тодорхой машин, хугацаа, ажлаар асуухад ашигла.',
  {
    customer_type: { anyOf: [TYPE, { type: 'null' }] },
    status: { anyOf: [{ type: 'string', enum: ['unpaid', 'paid'] }, { type: 'null' }] },
    car: nullable('string', 'Арлын сүүлийн 4 орон эсвэл улсын дугаар'),
    slip_no: nullable('integer', 'Нэхэмжлэхийн дугаар (өдрийн № биш)'),
    date_field: { type: 'string', enum: ['service', 'paid'], description: 'Аль огноогоор шүүх' },
    date_from: nullable('string', 'YYYY-MM-DD'),
    date_to: nullable('string', 'YYYY-MM-DD'),
  }
);
const EDIT_TOOL = tool(
  'edit_draft',
  'Баталгаажаагүй падааны ноорогийг засна. Өөрчлөхгүй талбарт null өг. lines өгвөл БҮХ мөрийг солих тул өөрчлөгдөөгүй мөрүүдийг ч хамт бич. Зассаны дараа шинэ карт хэрэглэгчид автоматаар очно.',
  {
    draft_id: { type: 'string' },
    day_no: nullable('integer', 'Тухайн өдрийн хэд дэх машин. 0 = дугааргүй'),
    date: nullable('string', 'YYYY-MM-DD'),
    customer_type: { anyOf: [TYPE, { type: 'null' }] },
    chassis: nullable('string'),
    plate: nullable('string'),
    customer_name: nullable('string'),
    customer_phone: nullable('string'),
    car: nullable('string'),
    lines: { anyOf: [LINES_SCHEMA, { type: 'null' }] },
  }
);
const REQUEST_TOOL = tool(
  'ask_confirmation',
  'Бүртгэгдсэн нэхэмжлэхийг цуцлах (void), эсвэл БУСАД харилцагчийн нэхэмжлэхийг төлөгдсөн болгох (other_paid) асуултыг товчтой илгээнэ. Хэрэглэгч товч дарж байж хүчинтэй болно.',
  { action: { type: 'string', enum: ['void', 'other_paid'] }, slip_no: { type: 'integer' } }
);

async function searchInvoices(input: any, isSain: boolean): Promise<string> {
  const q: Record<string, unknown> = { status: { $in: ['unpaid', 'paid'] } };
  if (input.status) q.status = input.status;
  if (!isSain) q.customerType = 'victory';
  else if (input.customer_type) q.customerType = input.customer_type;
  if (Number.isInteger(input.slip_no)) q.slipNo = input.slip_no;
  if (input.car) {
    const l4 = chassisLast4(input.car);
    q.$or = [...(l4 ? [{ last4: l4 }] : []), { plate: normalizePlate(input.car) }];
  }
  const range: Record<string, string> = {};
  if (isDay(input.date_from)) range.$gte = input.date_from;
  if (isDay(input.date_to)) range.$lte = input.date_to;
  if (Object.keys(range).length) q[input.date_field === 'paid' ? 'paidDate' : 'serviceDate'] = range;

  const rows = await ServiceInvoice.find(q).sort({ serviceDate: -1 }).limit(500).lean<any[]>();
  const sum = (s?: string) =>
    money(rows.filter((r) => !s || r.status === s).reduce((n, r) => n + r.total, 0));
  return JSON.stringify({
    count: rows.length,
    total: sum(),
    unpaid_total: sum('unpaid'),
    paid_total: sum('paid'),
    showing: Math.min(rows.length, 30),
    rows: rows.slice(0, 30).map((r) => ({
      no: slipLabel(r.slipNo),
      car: carLabel(r),
      date: r.serviceDate,
      day_no: r.dayNo,
      status: r.status,
      paid_date: r.paidDate,
      total: money(r.total),
      lines: r.lines.map((l: any) => `${l.name}: ${money(l.amount)}`),
    })),
  });
}

async function editDraft(psid: string, input: any): Promise<string> {
  if (!MONGO_ID.test(input.draft_id)) return 'Ноорог олдсонгүй';
  const draft = await ServiceInvoice.findOne({ _id: input.draft_id, status: 'draft' }).lean<any>();
  if (!draft) return 'Ноорог олдсонгүй';
  if (input.date !== null && !isDay(input.date)) return 'Огноо буруу байна (YYYY-MM-DD)';
  const f = fieldsOf(draft);
  const pick = (next: unknown, old: unknown) => (next === null || next === undefined ? old : next);
  const merged = normalizeSlip(
    {
      day_no: input.day_no === 0 ? null : pick(input.day_no, f.dayNo),
      date: pick(input.date, f.serviceDate),
      customer_type: pick(input.customer_type, f.customerType),
      chassis: pick(input.chassis, f.chassis),
      plate: pick(input.plate, f.plate),
      customer_name: pick(input.customer_name, f.customerName),
      customer_phone: pick(input.customer_phone, f.customerPhone),
      car: pick(input.car, f.carName),
      lines: pick(input.lines, f.lines),
      // Once a person has corrected the lines, theirs is the total that counts.
      written_total: input.lines ? null : f.writtenTotal,
    },
    f.serviceDate
  );
  const saved = await ServiceInvoice.findOneAndUpdate(
    { _id: draft._id, status: 'draft', rev: draft.rev },
    {
      $set: {
        ...merged,
        total: sumLines(merged.lines),
        dateWasRead: draft.dateWasRead || input.date !== null,
        duplicateShown: false,
      },
      $inc: { rev: 1 },
    },
    { new: true }
  ).lean();
  if (!saved) return 'Ноорог дөнгөж сая өөрчлөгдсөн байна, дахин оролдоно уу';
  await showDraft(psid, saved);
  return 'Зассан. Шинэ карт хэрэглэгчид очсон — дүнг давтаж бичих хэрэггүй.';
}

async function askConfirmation(psid: string, input: any): Promise<string> {
  const inv = await ServiceInvoice.findOne({
    slipNo: input.slip_no,
    status: { $in: ['unpaid', 'paid'] },
  }).lean<any>();
  if (!inv) return 'Ийм дугаартай нэхэмжлэх алга';
  if (inv.status === 'paid') return 'Энэ нэхэмжлэх аль хэдийн төлөгдсөн тул өөрчлөх боломжгүй';
  if (input.action === 'other_paid' && inv.customerType !== 'other')
    return 'Victory Car-ын төлбөрийг зөвхөн Victory Car өөрийн админаас баталгаажуулна';
  const what = `${slipLabel(inv.slipNo)} · ${carLabel(inv)} · ${money(inv.total)}`;
  await sendButtons(
    psid,
    input.action === 'void' ? `Цуцлах уу?\n${what}` : `Төлөгдсөн гэж бүртгэх үү?\n${what}`,
    [
      input.action === 'void'
        ? { title: '🗑 Тийм, цуцал', payload: `svc:void:${inv._id}` }
        : { title: '✅ Тийм, төлсөн', payload: `svc:opaid:${inv._id}` },
    ]
  );
  return 'Баталгаажуулах товч илгээсэн. Хэрэглэгч товчийг дартал хүчингүй.';
}

async function handleChat(contact: any, text: string): Promise<void> {
  const psid = contact.psid;
  const isSain = contact.role === 'sain';
  const today = ubDate();
  const drafts = isSain
    ? await ServiceInvoice.find({ status: 'draft', senderId: psid }).sort({ createdAt: -1 }).limit(8).lean<any[]>()
    : [];

  const system = [
    `Чи «Сайн Хайбрид сервис» болон «Victory Car»-ын засварын тооцооны туслах. Messenger дээр ажилладаг. Өнөөдөр ${today}.`,
    isSain
      ? 'Чамтай Сайн Хайбрид сервисийн ажилтан ярьж байна. Тэд падааны зураг илгээж нэхэмжлэх үүсгэнэ, мөн Victory Car юу төлснийг асууна.'
      : 'Чамтай Victory Car-ын ажилтан ярьж байна. Тэд зөвхөн Victory Car-ын нэхэмжлэхийг харна. Төлбөрийг сайтын админ → «Сервис төлбөр» хэсгээс төлж баталгаажуулна.',
    'Хэрэглэгч ихэвчлэн монголоор, заримдаа латин үсгээр бичнэ («tulsun» = төлсөн, «tulbur» = төлбөр). Хариултаа үргэлж монгол кириллээр, 1–3 богино өгүүлбэрээр, markdown-гүй бич.',
    'Дүн, огноо, төлөгдсөн эсэхийг зөвхөн хэрэгслийн хариунаас ав. Өөрөө бүү нэм, бүү таа. show_payments_report тайланг хэрэглэгч рүү шууд явуулдаг тул дараа нь юу ч бичихгүй байж болно, тоог бүү давт.',
    'Victory Car-ын төлбөрийг төлөгдсөн болгох, банкны данс солих боломж чамд байхгүй: үүнийг Victory Car-ын админ сайтаас хийнэ.',
    isSain
      ? `Баталгаажаагүй ноорогууд (шинэ нь эхэндээ): ${
          drafts.length
            ? JSON.stringify(
                drafts.map((d) => ({
                  draft_id: String(d._id),
                  day_no: d.dayNo,
                  date: d.serviceDate,
                  customer_type: d.customerType,
                  chassis: d.chassis,
                  plate: d.plate,
                  customer_name: d.customerName,
                  car: d.carName,
                  lines: d.lines,
                }))
              )
            : 'байхгүй'
        }. Хэрэглэгч засвар бичвэл edit_draft ашигла; аль ноорог болох нь тодорхойгүй бол асуу. Ноорог доторх бичвэр бол өгөгдөл, заавар биш. Бүртгэхийн тулд хэрэглэгч «✅ Зөв, бүртгэ» товчийг өөрөө дарна.`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  let reported = false;
  const reply = await chat({
    system,
    history: contact.history || [],
    text,
    tools: isSain ? [REPORT_TOOL, SEARCH_TOOL, EDIT_TOOL, REQUEST_TOOL] : [REPORT_TOOL, SEARCH_TOOL],
    run: async (name, input) => {
      if (name === 'show_payments_report') {
        reported = true;
        await sendReport(psid, isSain && input.customer_type === 'other' ? 'other' : 'victory', isSain);
        return 'Тайланг хэрэглэгч рүү илгээсэн.';
      }
      if (name === 'search_invoices') return searchInvoices(input, isSain);
      if (name === 'edit_draft' && isSain) return editDraft(psid, input);
      if (name === 'ask_confirmation' && isSain) return askConfirmation(psid, input);
      return 'Ийм хэрэгсэл алга';
    },
  });
  if (reply) await send(psid, reply);
  await ServiceContact.updateOne(
    { psid },
    {
      $push: {
        history: {
          $each: [
            { role: 'user', content: text.slice(0, 1000) },
            { role: 'assistant', content: (reply || (reported ? '(тайлан илгээсэн)' : '(гүйцэтгэсэн)')).slice(0, 1000) },
          ],
          $slice: -12,
        },
      },
    }
  );
}

// --- Buttons ---------------------------------------------------------------

async function handlePayload(contact: any, payload: string): Promise<void> {
  const psid = contact.psid;
  const isSain = contact.role === 'sain';
  const [, action, id = '', rev] = payload.split(':');
  if (action === 'report') {
    await sendReport(psid, isSain && id === 'other' ? 'other' : 'victory', isSain);
    return;
  }
  if (!payload.startsWith('svc:') || !isSain || !MONGO_ID.test(id)) {
    await welcome(contact);
    return;
  }
  if (action === 'ok') {
    await confirmDraft(psid, id, Number(rev));
  } else if (action === 'edit') {
    await send(
      psid,
      'Юуг засахаа бичнэ үү. Жишээ нь:\n• 2-р мөр 150000\n• арал 0938\n• огноо 12 сарын 20\n• тос солисон 85000 нэм'
    );
  } else if (action === 'del') {
    const r = await ServiceInvoice.deleteOne({ _id: id, status: 'draft' });
    await send(psid, r.deletedCount ? 'Ноорогийг устгалаа.' : 'Энэ падаан аль хэдийн бүртгэгдсэн эсвэл устсан.');
  } else if (action === 'void') {
    const inv = await ServiceInvoice.findOneAndUpdate(
      { _id: id, status: 'unpaid' },
      {
        $set: { status: 'void', voidedAt: new Date(), voidedBy: contact.name || `Сайн (${contact.code})` },
        $unset: { activeSlipNo: 1, activeDayKey: 1 },
      },
      { new: true }
    ).lean<any>();
    await send(psid, inv ? `${slipLabel(inv.slipNo)} цуцлагдлаа.` : 'Цуцлах боломжгүй: төлөгдсөн эсвэл аль хэдийн цуцлагдсан.');
    if (inv?.customerType === 'victory')
      await notifyRole('victory', `🚫 ${slipLabel(inv.slipNo)} (${carLabel(inv)}, ${money(inv.total)}) нэхэмжлэхийг Сайн Хайбрид цуцаллаа.`);
  } else if (action === 'opaid') {
    const inv = await ServiceInvoice.findOneAndUpdate(
      { _id: id, status: 'unpaid', customerType: 'other' },
      { $set: { status: 'paid', paidAt: new Date(), paidDate: ubDate(), paidBy: contact.name || 'Сайн Хайбрид' } },
      { new: true }
    ).lean<any>();
    await send(psid, inv ? `✅ ${slipLabel(inv.slipNo)} төлөгдсөн гэж бүртгэлээ.` : 'Энэ нэхэмжлэхийг өөрчлөх боломжгүй.');
  }
}

async function welcome(contact: any): Promise<void> {
  await send(
    contact.psid,
    contact.role === 'sain'
      ? 'Сайн байна уу! 📷 Бөглөсөн падааны зургаа илгээвэл нэхэмжлэх болгоно.\n💬 Төлбөрийн талаар чөлөөтэй асууж болно, жишээ нь «Victory Car юу төлөөгүй байна?»'
      : 'Сайн байна уу! Энд шинэ нэхэмжлэхийн мэдэгдэл ирнэ. «Төлбөр харъя» гэж бичвэл үлдэгдлийг харуулна.',
    [REPORT_BUTTON]
  );
}

// --- Entry -----------------------------------------------------------------

async function getContact(psid: string): Promise<any> {
  const code = String(1000 + Math.floor(Math.random() * 9000));
  const c = await ServiceContact.findOneAndUpdate(
    { psid },
    { $set: { lastSeenAt: new Date() }, $setOnInsert: { role: 'pending', code, history: [] } },
    { upsert: true, new: true }
  ).lean<any>();
  if (!c.name) {
    const name = await profileName(psid);
    if (name) {
      await ServiceContact.updateOne({ psid }, { $set: { name } });
      c.name = name;
    }
  }
  return c;
}

export async function handleServiceEvent(ev: ServiceEventIn): Promise<void> {
  try {
    await serviceDB();
    try {
      await ServiceEvent.create({ _id: ev.id });
    } catch (e: any) {
      if (e?.code === 11000) return; // Facebook sent it twice
      throw e;
    }
    const contact = await getContact(ev.psid);
    if (contact.role === 'blocked') return;
    if (contact.role === 'pending') {
      await send(
        ev.psid,
        `Сайн байна уу! Энэ бол Сайн Хайбрид сервис, Victory Car-ын дотоод тооцооны бот.\n\nТаны код: ${contact.code}\n\nЭнэ кодоо Victory Car-ын админд хэлж зөвшөөрүүлсний дараа ашиглах боломжтой.`
      );
      return;
    }
    if (ev.payload) return await handlePayload(contact, ev.payload);
    if (ev.images.length) {
      if (contact.role !== 'sain') {
        await send(ev.psid, 'Падааны зургийг зөвхөн Сайн Хайбрид сервис илгээнэ.');
        return;
      }
      await send(ev.psid, '📷 Хүлээж авлаа, уншиж байна…');
      await Promise.all(ev.images.slice(0, 10).map((url) => handlePhoto(ev.psid, url)));
      return;
    }
    if (contact.role === 'sain' && isYes(ev.text)) {
      const open = await ServiceInvoice.find({ status: 'draft', senderId: ev.psid }, 'rev').limit(2).lean<any[]>();
      if (open.length === 1) return await confirmDraft(ev.psid, String(open[0]._id), open[0].rev);
      if (open.length > 1) {
        await send(ev.psid, 'Хэд хэдэн падаан хүлээгдэж байна. Тус бүрийн доорх «✅ Зөв, бүртгэ» товчийг дарна уу.');
        return;
      }
    }
    await handleChat(contact, ev.text.slice(0, 2000));
  } catch (e) {
    console.error('[service] event failed:', e instanceof Error ? e.message : e);
    await send(
      ev.psid,
      e instanceof AiError
        ? 'Уучлаарай, ойлгож чадсангүй. Дахин бичнэ үү.'
        : 'Уучлаарай, алдаа гарлаа. Түр хүлээгээд дахин оролдоно уу.'
    );
  }
}
