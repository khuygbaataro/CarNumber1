const { PDFParse } = require('pdf-parse');

/**
 * Text out of a PDF, so that it can be masked before a model ever sees it.
 *
 * The whole reason this file exists rather than handing the PDF straight to
 * the model is the showroom's own rule: names, registry numbers and account
 * numbers are masked before anything is sent. A PDF sent as a document
 * cannot be masked — the model reads the page as it was printed. Text can.
 *
 * The cost is that a photographed or scanned reference yields nothing here.
 * That is not a failure to paper over: a reference nobody can read must not
 * turn into a refusal. `readable: false` travels upward and the file goes to
 * the economist instead, which is what the showroom asked for when it said
 * "уншиж чадаагүй бол тоо зохиохгүй".
 */

/** A reference is a page or two. Past this it is not what we were handed. */
const MAX_BYTES = 8 * 1024 * 1024;

/** Below this many characters there is nothing to read — a scan, most likely. */
const MIN_USEFUL_CHARS = 80;

/** What we keep. Enough for a long reference, not enough to be a payload. */
const MAX_CHARS = 20000;

/** A PDF starts with these five bytes. Anything else is not one. */
const isPdf = (buf) =>
  Buffer.isBuffer(buf) && buf.length > 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-';

/**
 * Pull the text out of a PDF buffer.
 *
 * Never throws for a bad file: a caller deciding somebody's loan should get
 * a reason, not an exception. Returns `{ readable, text, pages, reason }`.
 */
const extractPdfText = async (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { readable: false, text: '', pages: 0, reason: 'empty' };
  }
  if (buf.length > MAX_BYTES) {
    return { readable: false, text: '', pages: 0, reason: 'too-big' };
  }
  if (!isPdf(buf)) {
    return { readable: false, text: '', pages: 0, reason: 'not-pdf' };
  }

  let parser = null;
  try {
    parser = new PDFParse({ data: buf });
    const result = await parser.getText();
    const text = String(result?.text || '')
      // The extractor marks page breaks with its own footer; it is noise to
      // a reader and noise to a model.
      .replace(/^-- \d+ of \d+ --$/gm, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, MAX_CHARS);

    if (text.length < MIN_USEFUL_CHARS) {
      return { readable: false, text, pages: result?.pages || 0, reason: 'no-text' };
    }
    return { readable: true, text, pages: result?.pages || 0, reason: '' };
  } catch (error) {
    // An encrypted or damaged file lands here. Still not a refusal.
    return {
      readable: false,
      text: '',
      pages: 0,
      reason: error?.name === 'PasswordException' ? 'password' : 'unreadable',
    };
  } finally {
    if (parser) {
      try {
        await parser.destroy();
      } catch {
        /* a parser that will not close is not worth failing a request over */
      }
    }
  }
};

module.exports = { extractPdfText, isPdf, MAX_BYTES };
