/**
 * OpenAI, for the one job the showroom asked a model to do on a statement.
 *
 * The arithmetic is not sent out to be done. The office's own rule is that
 * the code computes the sums, the ratios and the down payment, and nothing
 * here changes that: the figures are already final before a model sees
 * them. What a model is good for is the part the code cannot do — reading
 * "ХУРМААС ОРСОН" or a counterparty's trading name and saying what kind of
 * money that is, and looking over a finished reading for the thing a rule
 * would not have caught.
 *
 * Everything sent has been through redact() first, like every other model
 * call in this codebase.
 */

const ENDPOINT = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';

/**
 * The model, by name, from the environment.
 *
 * Named in a variable because it was given to us as a name and not as
 * something we could check from here: if it is spelt differently in the
 * account that holds the key, it is one setting to change and not a
 * deployment.
 */
const MODEL = process.env.OPENAI_MODEL || 'gpt-6-luna';

const TIMEOUT_MS = Number(process.env.OPENAI_TIMEOUT_MS) || 60000;

const configured = () => Boolean(process.env.OPENAI_API_KEY);

/**
 * One request. Returns the text, or null — never throws, because a model
 * being unreachable must not take a loan application down with it.
 */
const ask = async ({ system, user, maxTokens = 1200 }) => {
  if (!configured()) return { ok: false, reason: 'not-configured' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ENDPOINT}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_completion_tokens: maxTokens,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });

    if (!res.ok) {
      // The body carries the real complaint — an unknown model, a key
      // without access to it — and the economist should see which.
      let detail = String(res.status);
      try {
        const body = await res.json();
        const said = body?.error?.message;
        if (said) detail = `${res.status}: ${String(said).slice(0, 200)}`;
      } catch {
        /* a failure with no body is still a failure */
      }
      return { ok: false, reason: 'refused', detail };
    }

    const body = await res.json();
    const text = body?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'empty' };
    return { ok: true, text };
  } catch (error) {
    return { ok: false, reason: error?.name === 'AbortError' ? 'timeout' : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
};

/** The first JSON object in a reply, or null. Models like to explain. */
const firstJson = (text) => {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
};

module.exports = { ask, firstJson, configured, MODEL };
