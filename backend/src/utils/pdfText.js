const fs = require('fs');
const path = require('path');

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
 *
 * pdfjs is used directly rather than through a wrapper. The obvious wrapper
 * pulls in a native canvas binary for rendering pages to images — thirty-odd
 * megabytes of compiled code, inside a serverless function, for a feature
 * this file never touches. Text extraction needs none of it.
 */

/** A reference is a page or two. Past this it is not what we were handed. */
const MAX_BYTES = 8 * 1024 * 1024;

/** Below this many characters there is nothing to read — a scan, most likely. */
const MIN_USEFUL_CHARS = 80;

/** What we keep. Enough for a long reference, not enough to be a payload. */
const MAX_CHARS = 20000;

/** A reference nobody could print this long is not a reference. */
const MAX_PAGES = 30;

/** A PDF starts with these five bytes. Anything else is not one. */
const isPdf = (buf) =>
  Buffer.isBuffer(buf) && buf.length > 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-';

/**
 * pdfjs ships as ESM, so it is loaded once, lazily, by dynamic import.
 *
 * Lazily because a serverless function that imports it at module load pays
 * for it on every cold start, including the requests that never touch a
 * PDF — which is most of them.
 */
let pdfjsPromise = null;

/**
 * pdfjs needs one browser type to exist before it will load at all.
 *
 * Its module body runs `new DOMMatrix()` to build a constant the
 * renderer uses. Node has no DOMMatrix, so pdfjs reaches for a native
 * canvas binary to borrow one, and where that binary is not there the
 * import throws before a single document is opened — which is what
 * production was doing while this machine, which happened to have the
 * binary lying around from a library we tried and dropped, read every
 * file put in front of it.
 *
 * Nothing here renders. The constant is never read on the path that
 * pulls text out, and a statement extracted against this stub comes out
 * byte for byte the same as one extracted with the real thing — checked
 * on an eighteen-page statement, 126,128 characters either way. So the
 * type is supplied here rather than carrying thirty-seven megabytes of
 * compiled drawing code into a function that draws nothing, and the
 * reading no longer depends on which machine it runs on.
 */
const ensureDomMatrix = () => {
  if (typeof globalThis.DOMMatrix !== 'undefined') return;
  globalThis.DOMMatrix = class DOMMatrix {
    constructor(init) {
      const m = Array.isArray(init) && init.length === 6 ? init : [1, 0, 0, 1, 0, 0];
      [this.a, this.b, this.c, this.d, this.e, this.f] = m;
    }
  };
};

const loadPdfjs = () => {
  if (!pdfjsPromise) {
    ensureDomMatrix();
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return pdfjsPromise;
};

/**
 * Where pdfjs finds its font metrics and its character maps.
 *
 * Without the fonts, a reference typeset in one of the fourteen standard
 * faces comes back empty or garbled, which would read here as "scanned" and
 * send a perfectly legible document to the economist for no reason. The
 * cmaps matter more in Mongolia than they would elsewhere: a Cyrillic PDF
 * often encodes its glyphs through a CID map, and without these the text
 * extracts as mojibake.
 *
 * Both are given as plain paths with a trailing slash, not as file:// URLs.
 * pdfjs fetches them, and Node's fetch does not serve the file scheme —
 * a URL here loads nothing and warns on every single document.
 */
const assetDir = (name) => {
  try {
    const dir = path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), name);
    // Checked, because these are read off disk and a serverless bundle is
    // built by tracing what the code requires. Nothing requires a cmap —
    // the path is computed — so the tracer has no reason to pack the
    // directory, and pdfjs throws on a file that is not there. A document
    // read without the maps is worth more than one that fails outright.
    if (!fs.existsSync(dir)) return null;
    // Forward slashes on Windows too; pdfjs parses this as a URL path.
    return `${dir.replace(/\\/g, '/')}/`;
  } catch {
    return null;
  }
};
const standardFontDataUrl = assetDir('standard_fonts');
const cMapUrl = assetDir('cmaps');

/**
 * Pull the text out of a PDF buffer.
 *
 * Never throws for a bad file: a caller deciding somebody's loan should get
 * a reason, not an exception. Returns `{ readable, text, pages, reason }`.
 */
/**
 * `limits` raises the two caps for one call.
 *
 * The defaults suit a reference: a page or two, read to decide something.
 * A bank statement is a different animal — the six months an economist asks
 * for runs to eighteen pages and 150,000 characters, and a statement cut off
 * at twenty thousand reports an income that is simply wrong, with nothing on
 * screen to say it was cut. The caller that knows it is holding a statement
 * says so and gets the whole thing.
 */
const extractPdfText = async (buf, limits = {}) => {
  const maxPages = Math.min(Number(limits.maxPages) || MAX_PAGES, 200);
  const maxChars = Math.min(Number(limits.maxChars) || MAX_CHARS, 1000000);
  const maxBytes = Math.min(Number(limits.maxBytes) || MAX_BYTES, 40 * 1024 * 1024);
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { readable: false, text: '', pages: 0, reason: 'empty' };
  }
  if (buf.length > maxBytes) {
    return { readable: false, text: '', pages: 0, reason: 'too-big' };
  }
  if (!isPdf(buf)) {
    return { readable: false, text: '', pages: 0, reason: 'not-pdf' };
  }

  /** One attempt, with or without the font metrics and character maps. */
  const open = (pdfjs, withAssets) => {
    const options = {
      data: new Uint8Array(buf),
      // Nothing in a document a stranger uploaded gets to run or to fetch.
      isEvalSupported: false,
      useSystemFonts: false,
    };
    if (withAssets && standardFontDataUrl) options.standardFontDataUrl = standardFontDataUrl;
    if (withAssets && cMapUrl) {
      options.cMapUrl = cMapUrl;
      options.cMapPacked = true;
    }
    return pdfjs.getDocument(options).promise;
  };

  let doc = null;
  let fallback = '';
  try {
    const pdfjs = await loadPdfjs();
    try {
      doc = await open(pdfjs, true);
    } catch (withAssets) {
      // A map this document asks for is missing rather than the document
      // being broken. Read it without them: the text may come out whole,
      // and if it comes out garbled that is still visible on screen,
      // which a thrown error was not.
      fallback = String(withAssets?.message || '').slice(0, 120);
      doc = await open(pdfjs, false);
    }

    const pages = Math.min(doc.numPages, maxPages);
    let text = '';
    for (let i = 1; i <= pages && text.length < maxChars; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      text += `${content.items
        .map((item) => (item.str || '') + (item.hasEOL ? '\n' : ''))
        .join('')}\n`;
      page.cleanup();
    }

    text = text
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, maxChars);

    if (text.length < MIN_USEFUL_CHARS) {
      return { readable: false, text, pages: doc.numPages, reason: 'no-text', detail: fallback };
    }
    return { readable: true, text, pages: doc.numPages, reason: '', detail: fallback };
  } catch (error) {
    // An encrypted or damaged file lands here. Still not a refusal.
    //
    // The message is carried out with it. "Unreadable" on its own sent us
    // guessing at which of a dozen things had gone wrong in a place we
    // cannot attach a debugger to; pdfjs says which, and the economist's
    // screen is the only place that answer can surface.
    const name = error?.name || '';
    return {
      readable: false,
      text: '',
      pages: 0,
      reason: name === 'PasswordException' ? 'password' : 'unreadable',
      detail: String(error?.message || name).slice(0, 160),
    };
  } finally {
    if (doc) {
      try {
        await doc.destroy();
      } catch {
        /* a document that will not close is not worth failing a request over */
      }
    }
  }
};

module.exports = { extractPdfText, isPdf, MAX_BYTES };
