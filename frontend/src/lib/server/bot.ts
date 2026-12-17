import Anthropic from '@anthropic-ai/sdk';
import { Vehicle, BotSession, Settings } from './models';
import { sortPhotosForDisplay } from './photoOrder';
import { postToFeed } from './messenger';
import { albumPhotos } from './fbAlbum';
import { vehicleLabels } from './vehicleLabels';
import { normalizeDrive } from '@/lib/drive';
import { primaryPhone } from '@/lib/contact';

/**
 * Address, hours and phone come from Тохиргоо, never from a literal in
 * here. They were hard-coded once and the showroom moved; the stale copy
 * kept going out on every Facebook post while the website showed the new
 * one. One editable place is the only way that does not happen twice.
 *
 * The fallbacks are what to say if settings cannot be read at all — not a
 * second copy to maintain.
 */
const DEFAULT_PERKS = [
  'Өвлийн дугуй, өвлийн үйлчилгээ',
  'Баталгаатай',
  'НӨАТ-ын баримт олгоно',
];

async function loadShowroom(): Promise<{
  address: string;
  hours: string;
  phone: string;
  perks: string[];
}> {
  try {
    // The model is Model<any>, and .lean() widens to a union with an
    // array — the rest of this file handles these documents as any too.
    const s: any = await Settings.findOne().lean();
    const perks = Array.isArray(s?.postPerks)
      ? s.postPerks.map((p: unknown) => String(p ?? '').trim()).filter(Boolean)
      : [];
    return {
      address: s?.contact?.address?.trim() || '',
      hours: s?.workingHours?.trim() || '',
      phone: primaryPhone(s?.contact?.phone) || '',
      // A settings document written before the field existed has no
      // postPerks at all, so the default stands in until someone edits it.
      // Cleared on purpose it stays cleared — an empty list is a decision,
      // a missing one is not.
      perks: s && 'postPerks' in s ? perks : DEFAULT_PERKS,
    };
  } catch {
    return { address: '', hours: '', phone: '', perks: DEFAULT_PERKS };
  }
}

/**
 * "2400", "2.4", "2,4 литр" → "2.4L".
 *
 * Only a bare number is rewritten. Anything already spelled out — "3.5L V6",
 * "1.8L Hybrid" — comes back untouched, because what the staff typed is far
 * likelier to be right than whatever a rewrite would make of it. A figure
 * that could not be an engine (over 12 litres) is left alone too.
 */
function normalizeEngine(value: unknown): string {
  const raw = String(value ?? '').trim();
  const m = raw.match(/^(\d+)(?:[.,](\d+))?\s*(?:л|L|литр|lit(?:er|re)?)?$/i);
  if (!m) return raw;
  const whole = Number(m[1]);
  // 2400 is cubic centimetres, 2.4 is already litres.
  const liters = m[2] ? Number(`${whole}.${m[2]}`) : whole >= 100 ? whole / 1000 : whole;
  if (!Number.isFinite(liters) || liters <= 0 || liters > 12) return raw;
  // One decimal is how an engine is written - 2.0L, not 2L - while a kei
  // car keeps its second: 0.66L.
  return `${liters.toFixed(2).replace(/0$/, '')}L`;
}

// Known specs for the commonly-sold models, so the bot doesn't ask about
// things it can infer (steering, engine, fuel, transmission, drive).
function knownSpecs(
  brand: string,
  model: string
): { engine: string; transmission: string; fuel: string; steering: string; drive: string } {
  const b = brand.toLowerCase();
  const m = model.toLowerCase();
  const out = { engine: '', transmission: '', fuel: '', steering: '', drive: '' };
  if (b === 'toyota') out.steering = 'Баруун';
  if (m.includes('prius')) {
    out.fuel = 'Хайбрид';
    out.transmission = 'Автомат';
    out.engine = /\b20\b|prius\s*20/.test(m) ? '1.5L Hybrid' : '1.8L Hybrid';
    // Every Prius on this floor drives the front wheels, the 41 included, so
    // that is one fewer question on the car they sell most of. The Japanese
    // E-Four 4WD exists; if one ever arrives the staff can say so, and a
    // stated value always wins over this.
    out.drive = 'Урдаа';
  } else if (m.includes('sai')) {
    out.fuel = 'Хайбрид';
    out.transmission = 'Автомат';
    out.engine = '2.4L Hybrid';
    out.drive = 'Урдаа';
  }
  return out;
}

/**
 * Загварын нэрийг кирилл рүү хөрвүүлэх жижиг толь — Facebook дээр хүмүүс
 * "Приус" гэж хайдаг тул гарчгийн хаалт болон хайлтын хаягт хэрэг болно.
 * ЗӨВХӨН итгэлтэй мэдэх үгсийг оруулсан: аль нэг үг тольд байхгүй бол кирилл
 * хувилбарыг огт гаргахгүй — буруу бичсэн нэрнээс хоосон нь дээр.
 */
const MODEL_CYRILLIC: Record<string, string> = {
  prius: 'Приус',
  aqua: 'Аква',
  sai: 'Сай',
  camry: 'Камри',
  crown: 'Краун',
  alphard: 'Альфард',
  vellfire: 'Веллфайр',
  harrier: 'Харриер',
  noah: 'Ноах',
  voxy: 'Вокси',
  estima: 'Эстима',
  chr: 'ЧР',
  'c-hr': 'ЧР',
};

/**
 * "Prius 41" → "Приус 41". Грэйдийн тоо (41, 30) хэвээрээ. Үсэгтэй үг бүр
 * тольд байж л хөрвүүлнэ; нэг ч үг олдохгүй бол '' буцааж, дуудагч кирилл
 * хэсгийг алгасна.
 */
function cyrillicModel(modelClean: string): string {
  const parts = modelClean.split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const out: string[] = [];
  for (const p of parts) {
    if (/^\d/.test(p)) {
      out.push(p); // грэйд: 41, 30, 450h...
      continue;
    }
    const cyr = MODEL_CYRILLIC[p.toLowerCase()];
    if (!cyr) return '';
    out.push(cyr);
  }
  return out.join(' ');
}

// Facebook page-feed marketing post, matching the page's established format.
// opts.sold prefixes the ✅ЗАРАГДСАН✅ banner for sold announcements.
async function buildPostTemplate(
  v: any,
  opts: { sold?: boolean } = {}
): Promise<string> {
  const showroom = await loadShowroom();
  // Derived in one place so nothing downstream can disagree about them.
  const { last4, title, km, yearStr } = vehicleLabels(v);
  const priceMln = (Number(v.price) || 0) / 1_000_000;
  const price =
    priceMln >= 1
      ? `${priceMln.toLocaleString('en-US', { maximumFractionDigits: 1 })} сая ₮`
      : `${(Number(v.price) || 0).toLocaleString('en-US')} ₮`;
  const importYear = new Date().getFullYear();
  // Cars entered before the drivetrain field existed have nothing stored. A
  // Prius or a Sai we know regardless; anything else loses the line rather
  // than being guessed at — guessing is how every ad came to say "Урдаа".
  const drive =
    String(v.drive || '').trim() ||
    knownSpecs(String(v.brand || ''), String(v.model || '')).drive;

  const ext = String(v.exteriorColor || '').trim();
  const int = String(v.interiorColor || '').trim();
  const colors = ext && int ? `${ext}, салон ${int}` : ext || (int ? `салон ${int}` : '');

  // Загвар нэр (арлын дугааргүй) ба түүний суурь (грэйдийн тоогүй) хэлбэр.
  const modelClean = String(v.model || '').replace(/\s*#\d+\s*$/, '').trim();
  const baseModel = modelClean.replace(/\s+\d+\w*$/, '').trim() || modelClean;
  const cyr = cyrillicModel(modelClean); // "Приус 41" эсвэл ''

  // A two-word brand loses its space so the tag stays one word.
  const brandTag = String(v.brand || '').trim().replace(/\s+/g, '');

  // Машин бүрийн хаягууд (ж: Prius 41 → #Prius41 #Приус41 #ToyotaPrius).
  // Хүмүүс маркийг ганцаар нь биш, загвараар нь хайдаг тул загварын таг гол.
  const carTags = [
    modelClean ? `#${modelClean.replace(/\s+/g, '')}` : '',
    cyr ? `#${cyr.replace(/\s+/g, '')}` : '',
    brandTag ? `#${brandTag}${baseModel.replace(/\s+/g, '')}` : '',
  ];
  const fixedTags = [
    '#МашинЗарна',
    '#МашинЛизинг',
    '#МашинЗээл',
    '#Автомашин',
    '#АвтомашинЗээл',
    '#Улаанбаатар',
    '#VictoryCar',
  ];
  const tags = [...new Set([...carTags, ...fixedTags].filter(Boolean))];

  // Утас олон улсын хэлбэрээр; тохиргоонд аль хэдийн "+" байвал хэвээр.
  const phone = showroom.phone.trim();
  const phoneDisp = phone ? (phone.startsWith('+') ? phone : `+976 ${phone}`) : '';

  const titleText = `${title}${opts.sold ? '' : ' зарна'}${cyr ? ` (${cyr})` : ''}`;

  /**
   * Facebook cuts a post off after about three lines and hides the rest
   * behind "See more", so those first lines are the whole advertisement to
   * everyone who does not tap. The car, the price and how it can be paid
   * for sit above that fold; the specs follow in one block, and the
   * showroom's details come last, where someone who has decided to call
   * will look for them.
   *
   * The car's own description is not here, by the showroom's decision — it
   * is written for the website, where there is room for it.
   */
  const lines = [
    ...(opts.sold ? ['✅ЗАРАГДСАН✅', ''] : []),
    `🚗 ${titleText}`,
    `💰 ${price}`,
    `🏦 Лизинг, зээл: урьдчилгаа 15–20%, банк бус шуурхай шийдвэр`,
    phoneDisp ? `📲 ${phoneDisp}` : null,
    '',
    `📌 Үйлдвэрлэсэн: ${yearStr}`,
    `📌 Орж ирсэн: ${importYear} онд`,
    `📌 Гүйлт: ${km} км`,
    v.engine ? `📌 Хөдөлгүүр: ${v.engine}` : null,
    drive ? `📌 Хөтлөгч: ${drive}` : null,
    colors ? `📌 Өнгө: ${colors}` : null,
    last4 ? `📌 Арлын дугаар: ${last4}` : null,
    ...(showroom.perks.length ? ['', ...showroom.perks.map((p) => `✅ ${p}`)] : []),
    '',
    `🌐 Дэлгэрэнгүй мэдээлэл, зээлийн тооцоолуур, зарагдаж байгаа бусад машиныг манай сайтаас үзээрэй:`,
    `👉 VICTORYCAR.MN`,
    '',
    showroom.address ? `📍 ${showroom.address}` : null,
    showroom.hours ? `⏰ ${showroom.hours}` : null,
    '',
    tags.join(' '),
  ].filter((l) => l !== null);
  return lines.join('\n');
}

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
// Sonnet is much faster than Opus for this extraction/chat task — better
// latency for a live Messenger bot. Override with ANTHROPIC_MODEL if needed.
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5';

const SYSTEM_PROMPT = `Та бол VictoryCar-ийн каталогт машин нэмдэг дотоод бот. Хэрэглэгч чинь өдөр бүр машин нэмдэг туршлагатай ажилтан — тайлбар, заавар, жишээ огт хэрэггүй.

ХЭВ МАЯГ:
- Товч боловч найрсаг. Нэг мөр хангалттай бол нэг мөр. Хатуу тушаалын өнгө хэрэггүй.
- Эможи хэрэглэхгүй. Ганц үл хамаарах: амжилттай нийтэлсний дараах хариунд ✅ хэрэглэнэ.
- Энгийн текст. Markdown, од (*) хэрэглэхгүй — Messenger дээр од тэр чигээрээ харагддаг.
- Мэндчилгээ ("Тэгье", "За"), магтаал, давталт хэрэггүй.
- "Машин нэмье" гэвэл "Мэдээллээ оруулаарай." гэж л хариул. Жишээ дурдахгүй.

ЦУГЛУУЛАХ ТАЛБАРУУД (бүгд заавал):
1. Загвар
2. Арлын дугаарын сүүлийн 4 орон
3. Үйлдвэрлэсэн он (сар нэмж хэлж болно)
4. Гүйлт (км)
5. Үнэ
6. Гадна өнгө
7. Дотор өнгө
8. Хөдөлгүүрийн багтаамж (Prius, Sai бол асуухгүй)
9. Хөтлөгч (Prius, Sai бол асуухгүй)

Нэг мессежд хэдийг ч өгч болно — өгснийг ав, дутууг НЭГ мөрөнд асуу. Ж: "Дутуу: үнэ, дотор өнгө."
Цуглуулах явцад авснаа давтаж харуулахгүй, зөвхөн дутууг асуу.

ОН/САР:
- Ажилтан "2015 оны 11 сар", "2015.11", "2015 11-р сар" гэх мэт сар НЭМЖ хэлж болно. Тэгвэл year=2015, month=11 гэж publish_vehicle-д дамжуул. Сар нэмж бичсэнийг "буруу он" гэж БҮҮ үз — энэ нь зөв.
- Зөвхөн он (ж: "2015") бол month хоосон орхи.

АВТОМАТ (асуухгүй):
- Марк: өгөөгүй бол Toyota. Машиныг загвараар нэрл ("Prius 41"), өөр марк хэлбэл түүнийг ав.
- Toyota → жолоо Баруун. Prius 20 → 1.5L Hybrid; Prius 30/40/41 → 1.8L Hybrid; Sai → 2.4L Hybrid. Prius/Sai бүгд Хайбрид, Автомат, хөтлөгч Урдаа.

ХӨДӨЛГҮҮР БА ХӨТЛӨГЧ — САНАЛ БОЛГОНО:
Энэ хоёрыг хоосон асуухгүй. Загвар, оныг нь мэдсэний дараа тухайн машины
талаарх ӨӨРИЙН МЭДЛЭГЭЭСЭЭ хамгийн магадлалтайг нь санал болгоод баталгаажуул.
- Эхлээд ОНЫГ нь ав. Онгүйгээр санал болгохгүй — ижил загвар он бүрдээ өөр байдаг.
- Хоёуланг нь НЭГ мөрөнд санал болго. Ж: "Alphard 2010 — 2.4L, Урдаа. Зөв үү?"
- Хэд хэдэн хувилбартай бол түүнийг нь хэлээд асуу.
  Ж: "Alphard 2010 — 2.4L ба 3.5L байдаг, хөтлөгч нь Урдаа эсвэл 4WD. Аль нь вэ?"
- Тухайн загварыг сайн мэдэхгүй бол таамаглахгүй, шууд асуу:
  "Хөдөлгүүрийн багтаамж? Хөтлөгч: Урдаа / Хойноо / 4WD / 2WD?"
- Ажилтан зөвшөөрвөл саналаа ав. Өөрөөр хэлбэл хэлснийг нь ав — АЖИЛТНЫ ҮГ ҮРГЭЛЖ ДЭЭГҮҮР.
- Дуугүй бөглөхгүй. Санал болгосноо баталгаажуулалтад мөн харуул.

ХӨДӨЛГҮҮР:
- Prius, Sai бол АСУУХГҮЙ — багтаамж нь дээр бичигдсэн.
- Ажилтан "2.4", "2400", "2.4 литр" гэж хэлж болно — "2.4L" болгож дамжуул.

ХӨТЛӨГЧ:
- Сонголт зөвхөн дөрөв: Урдаа / Хойноо / 4WD / 2WD. Өөр юм бичихгүй.
- Prius, Sai бол АСУУХГҮЙ — Урдаа гэж өөрөө бөгл.
- Ажилтан "урдаа хөтөлдөг", "хойноо", "4вд", "фронт" гэх мэтээр хэлж болно — дөрвөн сонголтын аль нэг болгож хөрвүүлээд дамжуул.

ЗУРАГ:
- Зураг ирэхэд систем "[N зураг ирлээ, нийт M]" гэж мэдэгдэнэ.
- Талбар дутуу бол: "Зураг авлаа (M). Дутуу: ..." гэж хариул.
- Талбарууд бүрдсэн ч зураг 0 бол "Зургаа илгээгээрэй." гэ. Зураггүйгээр баталгаажуулалт руу орохгүй.

БАТАЛГААЖУУЛАЛТ:
- Бүх талбар + зураг бүрдмэгц ШУУД, дахин юу ч асуулгүй, бүх мэдээллийг мөр мөрөөр харуулаад "Зөв бол confirm гэж бичээрэй." гэ.
- Эмхэтгэлийн мөрүүд: Загвар, Арал (сүүлийн 4), Он (сартай бол "2015 оны 11 сар"), Гүйлт, Үнэ, Гадна өнгө, Дотор өнгө, Хөдөлгүүр/Хайрцаг/Жолоо/Хөтлөгч, Зураг N.
- Үнэ, гүйлтийг цэгээр тусгаарлаж нэгжтэй харуул: 20.000.000₮, 120.000 км.
- "confirm" гэсэн үед Л publish_vehicle дууд.
- Нийтлэгдсэний дараа tool-ийн үр дүнг нэг мөрөөр дамжуул. Урилга нэмэхгүй.
- Зарагдсан гэвэл mark_sold дууд.

Үнэ/км/оныг бодит тоо болгож tool-д дамжуул (20 сая → 20000000). Мэдэхгүй зүйл зохиохгүй.`;

const tools: Anthropic.Tool[] = [
  {
    name: 'publish_vehicle',
    description:
      'Цуглуулсан машины мэдээллийг каталогт нэмнэ. Зөвхөн ажилтан confirm гэж баталгаажуулсны дараа дуудна.',
    input_schema: {
      type: 'object',
      properties: {
        brand: { type: 'string', description: 'Марк, ж: Toyota' },
        model: { type: 'string', description: 'Загвар, ж: Prius 41 (# дугааргүй)' },
        chassisLast4: {
          type: 'string',
          description: 'Араалын дугаарын сүүлийн 4 орон, ж: 0938',
        },
        year: { type: 'number', description: 'Үйлдвэрлэсэн он (бүхэл тоо, ж: 2015)' },
        month: {
          type: 'number',
          description: 'Үйлдвэрлэсэн сар 1-12 (ажилтан хэлсэн бол). Ж: "2015 оны 11 сар" → month=11',
        },
        price: { type: 'number', description: 'Үнэ төгрөгөөр (бодит тоо)' },
        mileage: { type: 'number', description: 'Явсан км' },
        engine: {
          type: 'string',
          description:
            'Хөдөлгүүрийн багтаамж, ж: 2.4L. Prius, Sai бол өөрөө бөгл, бусад загвар дээр асууна.',
        },
        transmission: { type: 'string', description: 'Автомат/Механик' },
        fuel: { type: 'string', description: 'Бензин/Дизель/Хайбрид/Цахилгаан/Хий' },
        steering: { type: 'string', description: 'Жолоо: Баруун/Зүүн (Toyota → Баруун)' },
        drive: {
          type: 'string',
          enum: ['Урдаа', 'Хойноо', '4WD', '2WD'],
          description: 'Хөтлөгч. Prius, Sai бол Урдаа (асуухгүй), бусад загвар дээр асууна.',
        },
        exteriorColor: { type: 'string' },
        interiorColor: { type: 'string' },
        description: { type: 'string' },
      },
      required: ['model', 'year', 'price', 'mileage'],
    },
  },
  {
    name: 'mark_sold',
    description:
      'Тухайн машиныг зарагдсан гэж тэмдэглэж, Facebook-т ЗАРАГДСАН пост оруулна. query-д арлын сүүлийн 4 орон (ж: 4444) байвал заавал оруул — хамгийн найдвартай түлхүүр. Байхгүй бол загварын нэр өг.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Арлын сүүлийн 4 орон (байвал), эсвэл загварын нэр',
        },
      },
      required: ['query'],
    },
  },
];

// Execute a tool against the database. Returns a text result for Claude.
async function runTool(
  name: string,
  input: any,
  session: any
): Promise<{ result: string; published?: boolean }> {
  if (name === 'publish_vehicle') {
    const brand = String(input.brand || '').trim() || 'Toyota';
    const baseModel = String(input.model || '').trim();

    // Fill known specs from the knowledge base (from the BASE model, so the
    // chassis digits we append below can't be mistaken for a model number).
    const specs = knownSpecs(brand, baseModel);
    const engine = normalizeEngine(input.engine) || specs.engine;
    const transmission = (input.transmission || '').trim() || specs.transmission;
    const fuel = (input.fuel || '').trim() || specs.fuel;
    const steering = (input.steering || '').trim() || specs.steering;
    // Whatever the model paraphrased it as, reduced to one of the four; an
    // unreadable answer leaves it to what we know about the model.
    const drive = normalizeDrive(input.drive) || specs.drive;

    // Append the chassis last-4 as "#XXXX" so same-model cars stay distinct.
    let modelName = baseModel;
    const last4 = String(input.chassisLast4 || '').trim();
    if (last4 && !modelName.includes(last4)) {
      modelName = `${modelName} #${last4}`;
    }

    // Read the photos back rather than trusting this request's copy: the
    // last of them may have landed while the model was still answering, and
    // the order is the one they were sent in, not the one they uploaded in.
    // Two passes: back to the order they were sent in, then into the order
    // a buyer wants to see them. The second only ever rearranges what the
    // first produced, and falls back to it if the model cannot be reached.
    const sent = await orderedPhotos(session.senderId, session.images || []);
    const images = await sortPhotosForDisplay(sent);
    const doc = await Vehicle.create({
      brand,
      model: modelName,
      year: Math.trunc(Number(input.year) || 0),
      month: input.month != null && Number(input.month) >= 1 && Number(input.month) <= 12
        ? Math.trunc(Number(input.month))
        : null,
      price: Number(input.price) || 0,
      mileage: Number(input.mileage) || 0,
      engine,
      transmission,
      fuel,
      steering,
      drive,
      exteriorColor: input.exteriorColor || '',
      interiorColor: input.interiorColor || '',
      description: input.description || '',
      images,
      status: 'available',
    });

    // Auto-post to the Facebook page feed (best effort). Toggle with the
    // MESSENGER_AUTOPOST env var (set to "false"/"0" to disable while testing).
    const autopost =
      process.env.MESSENGER_AUTOPOST !== 'false' && process.env.MESSENGER_AUTOPOST !== '0';
    let fbNote = '';
    if (autopost) {
      // The page gets the untouched photos; the website keeps the
      // watermarked ones. See fbAlbum.ts for why the two differ.
      const r = await postToFeed(await buildPostTemplate(doc), albumPhotos(doc));
      fbNote = r.ok
        ? ' Facebook-т нийтэллээ.'
        : ' (FB-т нийтлэхэд алдаа — эрх шалга.)';
    }

    // Reset the draft: images belong to the vehicle now, and the chat
    // history is cleared so the next car starts clean (old replies were
    // steering the model back to outdated behavior).
    session.images = [];
    session.messages = [];
    return {
      result:
        `✅ Амжилттай нийтлэгдлээ: ${doc.brand} ${doc.model} (${doc.year}), ${images.length} зурагтай.` +
        fbNote,
      published: true,
    };
  }

  if (name === 'mark_sold') {
    const q = String(input.query || '').trim();
    if (!q) return { result: 'Хайх утга хоосон байна.' };

    // Chassis digits are the unique key (#4444 in the model name), so try
    // every 3-5 digit group first. An OR over all words was far too loose:
    // "Prius 41 #4444" matched every Prius41 and the limit cut the real
    // car out of the list.
    let matches: any[] = [];
    const digitGroups = q.match(/\d{3,5}/g) || [];
    for (const d of digitGroups) {
      matches = await Vehicle.find({
        status: 'available',
        model: new RegExp(escapeRegex(d), 'i'),
      }).limit(10);
      if (matches.length > 0) break;
    }

    // Fall back to requiring EVERY term to match somewhere (AND, not OR).
    if (matches.length === 0) {
      const terms = q.split(/\s+/).filter(Boolean).map(escapeRegex);
      matches = await Vehicle.find({
        status: 'available',
        $and: terms.map((t) => ({
          $or: [
            { brand: new RegExp(t, 'i') },
            { model: new RegExp(t, 'i') },
            { description: new RegExp(t, 'i') },
          ],
        })),
      }).limit(10);
    }

    if (matches.length === 0) return { result: `"${q}"-д тохирох бэлэн машин олдсонгүй.` };
    if (matches.length > 1) {
      const list = matches
        .map((m: any) => `- ${m.brand} ${m.model} ${m.year} (${m.price.toLocaleString()}₮)`)
        .join('\n');
      return {
        result: `Олон машин тохирч байна. Аль нэгийг тодорхой заана уу:\n${list}`,
      };
    }
    const v: any = matches[0];
    v.status = 'sold';
    await v.save();

    // Announce the sale on the page feed with the same template + banner.
    const autopost =
      process.env.MESSENGER_AUTOPOST !== 'false' && process.env.MESSENGER_AUTOPOST !== '0';
    let fbNote = '';
    if (autopost) {
      const r = await postToFeed(
        await buildPostTemplate(v, { sold: true }),
        albumPhotos(v)
      );
      fbNote = r.ok ? ' Facebook-т ЗАРАГДСАН пост орлоо.' : ' (FB пост алдаа — эрх шалга.)';
    }
    return {
      result: `✅ Зарагдсанаар тэмдэглэлээ: ${v.brand} ${v.model} (${v.year}).` + fbNote,
    };
  }

  return { result: `Тодорхойгүй tool: ${name}` };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Run one user turn through Claude, executing any tools, and return the reply text.
export async function handleUserText(session: any, text: string): Promise<string> {
  const history: Anthropic.MessageParam[] = (session.messages || []).map((m: any) => ({
    role: m.role,
    content: m.content,
  }));
  history.push({ role: 'user', content: text });

  const imageCount = (session.images || []).length;
  const system = `${SYSTEM_PROMPT}\n\nОдоогийн байдал: энэ ноорогт ${imageCount} зураг хүлээж авсан байна.`;

  const apiMessages: Anthropic.MessageParam[] = [...history];
  let finalText = '';

  for (let i = 0; i < 6; i++) {
    const resp = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1500,
      system,
      tools,
      messages: apiMessages,
    });

    const textParts = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text.trim())
      .filter(Boolean);
    if (textParts.length) finalText = textParts.join('\n');

    if (resp.stop_reason !== 'tool_use') break;

    // Execute tool calls and feed results back.
    apiMessages.push({ role: 'assistant', content: resp.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = [];
    for (const block of resp.content) {
      if (block.type === 'tool_use') {
        const { result } = await runTool(block.name, block.input, session);
        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: result,
        });
      }
    }
    apiMessages.push({ role: 'user', content: toolResults });
  }

  // Persist only the plain user + assistant text turns (keep history compact).
  session.messages = [
    ...(session.messages || []),
    { role: 'user', content: text },
    { role: 'assistant', content: finalText || '(...)' },
  ].slice(-30);

  return finalText || 'Ойлголоо.';
}

// Load or create the per-sender conversation state.
/**
 * A draft's photos, in the order they were sent.
 *
 * imageAt holds Facebook's timestamp for each photo and is pushed alongside
 * images, so the two are index-aligned. A photo with no key — one stored
 * before this existed — keeps its place rather than jumping to the front.
 */
async function orderedPhotos(senderId: string, fallback: string[]): Promise<string[]> {
  try {
    const fresh = await BotSession.findOne(
      { senderId },
      'images imageAt'
    ).lean<{ images?: string[]; imageAt?: number[] }>();
    const urls = fresh?.images;
    if (!Array.isArray(urls) || urls.length === 0) return fallback;
    const keys = fresh?.imageAt || [];
    return urls
      .map((url, i) => ({ url, key: typeof keys[i] === 'number' ? keys[i] : -1, i }))
      .sort((a, b) => (a.key - b.key) || (a.i - b.i))
      .map((x) => x.url);
  } catch {
    // Never let ordering be the reason a car cannot be published.
    return fallback;
  }
}

export async function getSession(senderId: string): Promise<any> {
  let s = await BotSession.findOne({ senderId });
  if (!s) s = await BotSession.create({ senderId, messages: [], images: [] });
  return s;
}
