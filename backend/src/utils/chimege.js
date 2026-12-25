/**
 * Mongolian speech to text, through Chimege.
 *
 * Nobody at the showroom wants to type a paragraph about their business on
 * a phone, and the people who most need this loan are the least likely to.
 * So the hardest question on the form — what do you do, and how does the
 * money come in — can be spoken instead.
 *
 * The endpoint and headers are as Chimege's own manual gives them
 * (https://docs.api.chimege.com/v1.2/en/): raw audio bytes as the body,
 * the token in a `Token` header, the transcript back as plain text in
 * lowercase Cyrillic. Nothing here is guessed.
 *
 * Billing is by the quarter-minute, so the caller caps the clip rather
 * than trusting the browser to.
 */

const ENDPOINT = process.env.CHIMEGE_STT_URL || 'https://api.chimege.com/v1.2/transcribe';

/** A minute of 16 kHz mono PCM is about 1.9 MB. Two is room to spare. */
const MAX_BYTES = 2 * 1024 * 1024;

/** Chimege rejects very small files; below this there is no speech anyway. */
const MIN_BYTES = 6 * 1024;

const TIMEOUT_MS = 30000;

/**
 * Transcribe one short clip.
 *
 * Never throws. A failure here must not cost the buyer their place in the
 * form — they can always type instead — so every outcome comes back as a
 * reason the caller can show.
 */
const transcribe = async (buf) => {
  const token = process.env.CHIMEGE_TOKEN;
  if (!token) return { ok: false, reason: 'not-configured' };
  if (!Buffer.isBuffer(buf) || buf.length < MIN_BYTES) return { ok: false, reason: 'too-short' };
  if (buf.length > MAX_BYTES) return { ok: false, reason: 'too-big' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        Punctuate: 'true',
        Token: token,
      },
      body: buf,
      signal: controller.signal,
    });

    const text = (await res.text()).trim();

    if (res.status === 403) return { ok: false, reason: 'token' };
    if (res.status === 503) return { ok: false, reason: 'busy' };
    if (!res.ok) return { ok: false, reason: 'rejected' };
    if (!text) return { ok: false, reason: 'no-speech' };

    return { ok: true, text };
  } catch (err) {
    return { ok: false, reason: err?.name === 'AbortError' ? 'timeout' : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
};

/** What to tell the buyer. Never a stack trace, never a provider's name. */
const SAY = {
  'not-configured': 'Дуу хөрвүүлэх үйлчилгээ одоогоор идэвхгүй байна. Гараараа бичнэ үү.',
  'too-short': 'Бичлэг хэт богино байна. Дахин оролдоно уу.',
  'too-big': 'Бичлэг хэт урт байна. Нэг минутаас богино ярина уу.',
  token: 'Дуу хөрвүүлэх үйлчилгээнд холбогдож чадсангүй. Гараараа бичнэ үү.',
  busy: 'Үйлчилгээ ачаалалтай байна. Хэсэг хүлээгээд дахин оролдоно уу.',
  rejected: 'Бичлэгийг уншиж чадсангүй. Дахин оролдоно уу.',
  'no-speech': 'Яриа сонсогдсонгүй. Дахин оролдоно уу.',
  timeout: 'Хөрвүүлэлт удаан байна. Дахин оролдоно уу.',
  unreachable: 'Дуу хөрвүүлэх үйлчилгээнд холбогдож чадсангүй. Гараараа бичнэ үү.',
};

module.exports = { transcribe, SAY, MAX_BYTES, MIN_BYTES };
