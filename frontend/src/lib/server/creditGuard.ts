/**
 * What the credit assistant is not allowed to say.
 *
 * The showroom's rule has an asymmetry in it that is easy to miss and
 * expensive to get wrong:
 *
 *   "zeel gargah shiidveriig hiimel oyun gargahgu, zuwhun hatuu zaasan
 *    huuliud deer undeslen tsutslaj, bolomjtoi baiwal zeeliin ediin
 *    zasagchruu shiljuulen hynuulan batluulhad tuslah"
 *
 * Turning somebody down on a stated rule is allowed. Telling them it is
 * going to work is not — that belongs to the economist, after they have
 * read the file and rung the buyer. So:
 *
 *   - a rejection may be spoken, but only when the CODE decided it. The
 *     model does not get to turn anyone down on its own reading;
 *   - an approval, a promise, a probability or a figure may never be
 *     spoken at all, whatever the code found.
 *
 * This is a net under the prompt, not a substitute for it. Prompts leak,
 * get paraphrased, and drift between model versions; a regex does not. If
 * a reply trips any of these the caller swaps it for a safe one, so the
 * worst case is a blander answer rather than a promise the showroom has
 * to honour.
 *
 * No imports on purpose: the backend's test runner loads this file
 * directly, and a path alias would stop it.
 */

export type Decision = 'none' | 'rejected';

export interface Violation {
  rule: string;
  /** The words that tripped it, for a log that carries no personal data. */
  match: string;
}

interface Rule {
  name: string;
  pattern: RegExp;
  /** When true the rule is skipped once the code itself decided to reject. */
  allowedWhenRejected?: boolean;
}

const RULES: Rule[] = [
  {
    // "Зээл батлагдлаа", "зөвшөөрөгдсөн" — the economist's word, not ours.
    name: 'approval',
    pattern: /(батлагд|зөвшөөрөгд|баталсан|зөвшөөрсөн)/i,
  },
  {
    // A refusal is the model's to deliver only once the code reached it.
    name: 'rejection',
    pattern: /(татгалз|цуцалс|зээл олгохгүй|боломжгүй)/i,
    allowedWhenRejected: true,
  },
  {
    // Any promise that it will work, however softly it is phrased.
    name: 'promise',
    pattern:
      /(зээл\s*(нь\s*)?(гарна|гарах болно|олгоно)|зээл\s*авах\s*боломжтой|зээл\s*гарах\s*боломжтой|батлагдах\s*магадлал)/i,
  },
  {
    // The one thing they were explicit about keeping back.
    name: 'zero_down',
    pattern: /урьдчилгаа\s*-?\s*гүй[^.!?]{0,40}(боломжтой|болно|гарна|тийм)/i,
  },
  {
    // A worked-out down payment, in percent — the economist quotes that.
    name: 'down_percent',
    pattern: /(урьдчилгаа[^.!?]{0,30}?\d+\s*(%|хувь)|\d+\s*(%|хувь)[^.!?]{0,30}?урьдчилгаа)/i,
  },
  {
    // ... or in money, or as a monthly payment.
    name: 'payment_figure',
    pattern: /(сарын\s*төлбөр[^.!?]{0,30}?[\d\u00a0\s]{3,}|урьдчилгаа[^.!?]{0,20}?[\d\u00a0\s]{6,}\s*(₮|төгрөг))/i,
  },
  {
    // "Регистрийн дугаар бүү асуу" — their line, from the first brief.
    name: 'registry_number',
    pattern: /(регистр|рд\s*дугаар)/i,
  },
];

/**
 * Everything the reply breaks. Empty means it is safe to send as written.
 */
export function checkReply(text: string, decision: Decision = 'none'): Violation[] {
  const body = String(text || '');
  const found: Violation[] = [];

  for (const rule of RULES) {
    if (rule.allowedWhenRejected && decision === 'rejected') continue;
    const hit = body.match(rule.pattern);
    if (hit) found.push({ rule: rule.name, match: hit[0].slice(0, 60) });
  }
  return found;
}

/** What goes out instead when a reply trips the net. */
export const SAFE_FALLBACK =
  'Таны мэдээллийг хүлээн авлаа. Зээлийн эдийн засагч маань судалгаа хийгээд ' +
  'тантай утсаар холбогдоно. Нэмэлт асуулт байвал бичээрэй.';

/**
 * The reply as it should go out: the model's own words when they are
 * clean, the bland one when they are not.
 */
export function safeReply(
  text: string,
  decision: Decision = 'none'
): { text: string; violations: Violation[] } {
  const violations = checkReply(text, decision);
  return { text: violations.length ? SAFE_FALLBACK : String(text || ''), violations };
}
