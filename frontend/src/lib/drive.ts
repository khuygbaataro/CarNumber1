// Хөтлөгч — which wheels the car drives.
//
// Four options rather than two crossed axes: a Mongolian car ad names either
// the driven end ("Урдаа", "Хойноо") or the wheel count ("4WD", "2WD"), and
// the showroom says whichever is the useful thing about that car. The stored
// value is the short form, so "Хөтлөгч: Урдаа" reads as a sentence and the
// spec card on the website reads "Хөтлөгч / Урдаа".

export const DRIVES = ['Урдаа', 'Хойноо', '4WD', '2WD'] as const;

export type Drive = (typeof DRIVES)[number];

/**
 * One of the four, out of however the showroom happened to say it.
 *
 * The bot hands this whatever the model extracted from a chat message, which
 * is a paraphrase as often as not — "урдаа хөтлөдөг", "FWD", "4x4". An
 * unrecognised value comes back empty rather than guessed at, so the caller
 * falls through to what it knows about the model instead of publishing a
 * drivetrain nobody typed.
 */
export function normalizeDrive(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const exact = DRIVES.find((d) => d.toLowerCase() === raw.toLowerCase());
  if (exact) return exact;

  const s = raw.toLowerCase().replace(/[\s.-]/g, '');
  // Anchored, so "урдаа 2wd" is read as Урдаа — the more specific of the two.
  // The Cyrillic spellings are in there because that is how the showroom
  // types it ("4вд"), and в/д are not the w/d the Latin pattern matches.
  if (/^(4wd|awd|4x4|4вд)/.test(s)) return '4WD';
  if (/^(2wd|4x2|2вд)/.test(s)) return '2WD';
  if (s.includes('урд') || s.includes('fwd') || s.includes('фронт')) return 'Урдаа';
  if (s.includes('хойн') || s.includes('хойт') || s.includes('rwd')) return 'Хойноо';
  if (s.includes('4wd') || s.includes('awd') || s.includes('бүхдугуй')) return '4WD';
  if (s.includes('2wd')) return '2WD';
  return '';
}
