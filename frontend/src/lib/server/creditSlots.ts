/**
 * What the assistant still has to find out, and in what order.
 *
 * The conversation is driven from here, not by the model. The code looks
 * at what is filled in, names the one thing missing, and the model's only
 * job is to ask for it in decent Mongolian and read the answer back. That
 * way a model that drifts, gets talked round, or is simply replaced by a
 * newer one cannot change which questions get asked, skip one, or decide
 * on its own that it has heard enough.
 *
 * No imports on purpose: the backend's test runner loads this file
 * directly, and a path alias would stop it.
 */

export type Slot =
  | 'consent'
  | 'name'
  | 'phone'
  | 'sector'
  | 'activity'
  | 'income'
  | 'debt'
  | 'term'
  | 'down'
  | 'score'
  | 'documents';

export interface Answers {
  consent?: boolean;
  name?: string;
  phone?: string;
  /** A code from the showroom's own sector list. */
  sector?: string;
  /** What they actually do, and where the money comes from, in their words. */
  activity?: string;
  monthlyIncome?: number | null;
  monthlyDebt?: number | null;
  termMonths?: number | null;
  /** What they can put down. 0 is an answer; undefined is not. */
  downAmount?: number | null;
  /**
   * The score as the buyer remembers it. One of the two criteria, so it
   * is worth asking — but it is their recollection, and nothing is
   * decided on it. The gate upstream reads the pulled figure only.
   */
  declaredScore?: number | null;
  /** Overdue debts they volunteered. Recorded for the economist, not acted on. */
  declaredArrears?: string;
  documents?: { kind: 'cib' | 'score' | 'statement' }[];
}

/** The order they get asked in. Consent first, always. */
export const SLOT_ORDER: Slot[] = [
  'consent',
  'name',
  'phone',
  'sector',
  'activity',
  'income',
  'debt',
  'term',
  'down',
  'score',
  'documents',
];

/** A number that was actually given — not null, not '', not a stray false. */
const given = (v: unknown): v is number =>
  v !== null && v !== undefined && v !== '' && typeof v !== 'boolean' && Number.isFinite(Number(v));

const text = (v: unknown, min: number): v is string =>
  typeof v === 'string' && v.trim().length >= min;

/**
 * The three the office actually reads. Named here rather than in the
 * model's prompt so a renamed document kind breaks a test, not a file.
 */
export const DOCUMENT_KINDS = ['cib', 'score', 'statement'] as const;

const isFilled = (slot: Slot, a: Answers): boolean => {
  switch (slot) {
    case 'consent':
      return a.consent === true;
    case 'name':
      return text(a.name, 2);
    case 'phone':
      // Eight digits is a Mongolian number. Spaces and dashes are the
      // customer's business, not ours.
      return typeof a.phone === 'string' && (a.phone.match(/\d/g) || []).length >= 8;
    case 'sector':
      return text(a.sector, 2);
    case 'activity': {
      // A sector code is a tick-box; this is the sentence behind it. One
      // word ("худалдаа") repeats the sector and tells the economist
      // nothing, so it wants a few words at least.
      if (!text(a.activity, 15)) return false;
      return a.activity!.trim().split(/\s+/).length >= 3;
    }
    case 'income':
      return given(a.monthlyIncome) && Number(a.monthlyIncome) > 0;
    case 'debt':
      // Nothing owed is an answer. Not having asked is not.
      return given(a.monthlyDebt) && Number(a.monthlyDebt) >= 0;
    case 'term':
      return given(a.termMonths) && Number(a.termMonths) > 0;
    case 'down':
      return given(a.downAmount) && Number(a.downAmount) >= 0;
    case 'score':
      // "I don't know" is a real answer here, so null counts as asked
      // once the field exists at all.
      return a.declaredScore !== undefined;
    case 'documents': {
      const kinds = new Set((a.documents || []).map((d) => d.kind));
      return DOCUMENT_KINDS.every((k) => kinds.has(k));
    }
    default:
      return false;
  }
};

export const missingSlots = (a: Answers): Slot[] =>
  SLOT_ORDER.filter((slot) => !isFilled(slot, a));

/** The one thing to ask about now, or null when the file is complete. */
export const nextSlot = (a: Answers): Slot | null => missingSlots(a)[0] ?? null;

export const isComplete = (a: Answers): boolean => missingSlots(a).length === 0;

/**
 * What to tell the model to ask for. Instructions about the question, not
 * the words of it — the model writes those, so the chat does not read like
 * a form being recited.
 */
export const SLOT_BRIEF: Record<Slot, string> = {
  consent:
    'Зээлийн судалгаа хийхийн тулд мэдээллийг нь ашиглах, зээлийн мэдээллийн ' +
    'сангаас лавлагаа авах зөвшөөрлийг нь асуу. Зөвшөөрөл өгөхөөс нааш өөр юу ч бүү асуу.',
  name: 'Нэрийг нь асуу.',
  phone:
    'Утасны дугаарыг нь асуу. Эдийн засагч энэ дугаар руу залгана гэдгийг нь хэл.',
  sector:
    'Ямар чиглэлийн үйл ажиллагаа эрхэлдэгийг нь асуу. Доорх жагсаалтаас ' +
    'хамгийн ойрыг нь сонгож, кодыг нь бич.',
  activity:
    'Яг юу хийдэг, мөнгө нь хаанаас ордогийг нь асуу. Цалин уу, борлуулалт уу, ' +
    'түрээс үү, хэдэн хүн ажилладаг вэ. Хоёр, гурван өгүүлбэр.',
  income: 'Сарын цэвэр орлогыг нь төгрөгөөр асуу.',
  debt:
    'Одоо төлж байгаа бүх зээлийн сарын нийт төлбөрийг асуу. Байхгүй бол 0 гэж тэмдэглэ.',
  term: 'Хэдэн сарын хугацаатай авахыг хүсэж байгааг асуу.',
  down:
    'Хэдэн төгрөгийн урьдчилгаа тавих боломжтойг асуу. Боломжгүй бол 0 гэж тэмдэглэ. ' +
    'Урьдчилгаагүй болох эсэхийг чи битгий хэл — эдийн засагч хэлнэ.',
  score:
    'Зээлжих зэрэглэлийн онооноос хэд болохыг нь асуу. Мэдэхгүй бол зүгээр, ' +
    'тэгвэл null гэж тэмдэглэ. Хугацаа хэтэрсэн, төлөгдөөгүй зээл байгаа эсэхийг ' +
    'бас асуу. Хариултаар нь юу ч бүү шийд — зөвхөн тэмдэглэ.',
  documents:
    'Гурван файлыг доорх товчоор хавсаргахыг хүс: зээлийн мэдээллийн сангийн ' +
    'лавлагаа, зээлжих зэрэглэлийн онооны лавлагаа, сүүлийн 6 сарын банкны хуулга. ' +
    'Файлыг чатад бичиж болохгүй, товчоор хавсаргана.',
};
