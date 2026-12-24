/**
 * Masking what the model has no business reading.
 *
 * The showroom's instruction is one line and it is not optional:
 *
 *   "AI руу илгээхээс өмнө нэр, дансны дугаар, утсыг далдал."
 *
 * The reasoning behind it is sound beyond privacy policy. An analysis of
 * somebody's bank statement does not get better for knowing whose it is,
 * and a model that knows the name can start reasoning about the person
 * instead of the figures. Masking is not a formality here; it keeps the
 * question to the one being asked.
 *
 * What this is not: a guarantee. It catches names it was told about,
 * digit runs that look like accounts, and Mongolian mobile numbers. It
 * cannot catch a name it was never given. So it sits alongside the rule
 * that raw documents are not sent at all, rather than in place of it.
 */

/** Mongolian mobile numbers: eight digits, often written with a break. */
const PHONE = /\b[5789]\d{3}[\s-]?\d{4}\b/g;

/**
 * Account numbers: a solid run of ten or more digits.
 *
 * Deliberately NOT "digits with spaces in": Mongolian writes money that
 * way, and 25 800 000 is a car's price, not an account. Masking the price
 * would quietly corrupt the very analysis this is protecting.
 */
const ACCOUNT = /\b\d{10,20}\b/g;

/** Card numbers, which do come in spaced groups of four. */
const CARD = /\b\d{4}[\s-]\d{4}[\s-]\d{4}(?:[\s-]\d{4})?\b/g;

const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;

/**
 * Register numbers, in case one arrives despite nobody asking for it.
 *
 * No leading \b: JavaScript's word boundary is ASCII-only, so there is no
 * boundary before a Cyrillic letter and the anchor would never match.
 */
const REGISTER = /[А-ЯӨҮа-яөү]{2}\d{8}(?!\d)/g;

/**
 * Escape a name for use inside a regex. Names arrive from the database,
 * so a stray bracket would otherwise throw rather than mask.
 */
const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Mask one piece of text.
 *
 * `names` are masked whole and in parts: a statement writes "БАТБАЯР",
 * the record says "Батбаяр Дорж", and only matching both ways catches it.
 */
const redact = (text, names = []) => {
  let out = String(text ?? '');

  for (const full of names) {
    const parts = String(full || '')
      .split(/\s+/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 3);
    // Longest first, so "Батбаяр Дорж" is replaced before "Батбаяр".
    const all = [String(full || '').trim(), ...parts]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
    for (const needle of all) {
      out = out.replace(new RegExp(escape(needle), 'gi'), '[НЭР]');
    }
  }

  // Order matters: a card number's groups of four would otherwise be read
  // as a phone number plus change, so the longer patterns run first.
  out = out.replace(EMAIL, '[И-МЭЙЛ]');
  out = out.replace(REGISTER, '[РД]');
  out = out.replace(CARD, '[КАРТ]');
  out = out.replace(ACCOUNT, '[ДАНС]');
  out = out.replace(PHONE, '[УТАС]');

  return out;
};

module.exports = { redact };
