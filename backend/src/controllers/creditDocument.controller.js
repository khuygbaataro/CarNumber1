const crypto = require('crypto');
const cloudinary = require('../config/cloudinary');
const ApiError = require('../utils/ApiError');

/**
 * Bank statements and credit-score reports, kept out of everything else.
 *
 * Two things shape this file. The first is that these documents must not be
 * readable by anyone holding a URL, so they are uploaded as Cloudinary
 * `authenticated` resources in a folder of their own and never given a
 * plain delivery URL — the economist gets a link that is signed and expires.
 *
 * The second is that the API runs as a serverless function, and a request
 * body there is capped at about 4.5 MB. Six months of statements is often
 * more than that, so the bytes cannot come through here at all. The browser
 * uploads straight to Cloudinary instead, with a signature this file mints:
 * short-lived, and for one public_id that the server picks. That the server
 * picks it is the point — a client that chose its own could write over
 * somebody else's document.
 */

/** Everything lives under here, and nothing else does. */
const FOLDER = 'victorycar/credit-docs';

/** Raw for every kind. These are files to hand over, not images to serve. */
const RESOURCE_TYPE = 'raw';

/** A signature is good for this long. Long enough to pick a file, no more. */
const SIGNATURE_TTL_SECONDS = 10 * 60;

/** How long an economist's download link lives. */
const DOWNLOAD_TTL_SECONDS = 10 * 60;

/** Per file. Checked here after the upload, against what Cloudinary stored. */
const MAX_BYTES = 15 * 1024 * 1024;

/** What a statement or a score report may be. */
const ALLOWED_FORMATS = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic']);

const KINDS = new Set(['cib', 'statement', 'score']);

/**
 * A public_id nobody can guess and nobody else can collide with.
 *
 * The month in the path is for the retention sweep and for a human reading
 * the Cloudinary console; it is not a secret and is not relied on for one.
 * The 24 random bytes are what make the id unguessable.
 */
const mintPublicId = (kind, ext = '') => {
  const now = new Date();
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  return `${FOLDER}/${month}/${kind}-${crypto.randomBytes(24).toString('hex')}${ext}`;
};

/** True when an id is one this file could have minted. */
const inOurFolder = (publicId) =>
  typeof publicId === 'string' &&
  publicId.startsWith(`${FOLDER}/`) &&
  !publicId.includes('..');

/**
 * POST /api/credit/upload-signature   (public, rate-limited)
 *
 * Hands back everything the browser needs to upload one file directly, and
 * nothing it could use for anything else: the signature covers exactly this
 * public_id, as an authenticated resource, for the next ten minutes.
 */
const createUploadSignature = async (req, res, next) => {
  try {
    const kind = String(req.body?.kind || '');
    if (!KINDS.has(kind)) throw new ApiError(400, 'Баримтын төрөл буруу байна');

    const secret = process.env.CLOUDINARY_API_SECRET;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    if (!secret || !apiKey || !cloudName) {
      throw new ApiError(503, 'Файл хүлээн авах тохиргоо дутуу байна');
    }

    /**
     * The extension goes into the public_id, and it matters twice over.
     *
     * A raw Cloudinary resource has no `format` of its own — the extension
     * in the id IS the format. Without one, the confirm step below read an
     * empty format, decided the file was of a type we do not accept, and
     * deleted it: every bank statement uploaded this way was destroyed on
     * arrival, which is why no statement ever reached an economist.
     *
     * It also decides what the browser does with the file. No extension
     * means octet-stream, which downloads as a nameless blob nothing will
     * open. With one, the PDF opens in the viewer.
     *
     * Only a whitelisted extension is accepted, and the unguessable part is
     * still the server's: the client picks the suffix, never the name.
     */
    const asked = String(req.body?.format || '')
      .toLowerCase()
      .replace(/^\./, '')
      .replace(/[^a-z0-9]/g, '');
    if (!ALLOWED_FORMATS.has(asked)) {
      throw new ApiError(400, 'PDF эсвэл зураг хавсаргана уу.');
    }

    const timestamp = Math.round(Date.now() / 1000);
    const publicId = mintPublicId(kind, `.${asked}`);

    // Only these three are signed, so only these three may be sent. Adding
    // a parameter at the browser would break the signature, which is what
    // we want: the upload is this upload or it is nothing.
    const params = { public_id: publicId, timestamp, type: 'authenticated' };
    const signature = cloudinary.utils.api_sign_request(params, secret);

    res.json({
      success: true,
      data: {
        cloudName,
        apiKey,
        resourceType: RESOURCE_TYPE,
        publicId,
        timestamp,
        type: 'authenticated',
        signature,
        expiresIn: SIGNATURE_TTL_SECONDS,
        maxBytes: MAX_BYTES,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Confirms a document the browser says it uploaded, and reports what is
 * actually in Cloudinary rather than what the client claimed.
 *
 * Returns null when there is nothing there, the id is outside our folder,
 * the format is not one we accept, or the file is over the cap — and in the
 * last two cases deletes it on the way out, because a file we will not use
 * is a file we should not be holding.
 */
const confirmDocument = async ({ publicId, kind, bank, originalName }) => {
  if (!inOurFolder(publicId) || !KINDS.has(kind)) return null;

  let resource;
  try {
    resource = await cloudinary.api.resource(publicId, {
      resource_type: RESOURCE_TYPE,
      type: 'authenticated',
    });
  } catch {
    return null; // never uploaded, or already gone
  }

  /**
   * A raw resource reports no format, so the extension in the id is the
   * only thing to go on. Cloudinary's own value is still preferred where
   * it exists, for the image types that do report one.
   */
  const fromId = (publicId.match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  const format = String(resource.format || fromId)
    .toLowerCase()
    .replace(/^\./, '');
  const bytes = Number(resource.bytes) || 0;

  if (!ALLOWED_FORMATS.has(format) || bytes <= 0 || bytes > MAX_BYTES) {
    await destroyDocument(publicId);
    return null;
  }

  return {
    kind,
    bank: String(bank || '').slice(0, 40),
    publicId,
    resourceType: RESOURCE_TYPE,
    format,
    bytes,
    // Kept for the economist, who needs to know which file is which, and
    // trimmed because a file name is user input like any other.
    originalName: String(originalName || '')
      .replace(/[\r\n]/g, ' ')
      .slice(0, 120),
    uploadedAt: new Date(),
  };
};

/**
 * A link to one document that stops working shortly. Minted per view, never
 * stored: a link that lives in the database is a link that outlives the
 * reason somebody was given it.
 */
const downloadUrl = (doc) => {
  const expiresAt = Math.round(Date.now() / 1000) + DOWNLOAD_TTL_SECONDS;
  /**
   * A raw asset carries its extension in its own id, so the format must
   * not be sent as well — the download endpoint joins the two and looks
   * for a file under a name it does not have. Documents stored before
   * the ids carried an extension still need it supplied.
   */
  const inId = /\.[a-z0-9]+$/i.test(doc.publicId);
  return cloudinary.utils.private_download_url(doc.publicId, inId ? '' : doc.format, {
    resource_type: doc.resourceType || RESOURCE_TYPE,
    type: 'authenticated',
    expires_at: expiresAt,
  });
};

/** What the browser should call a file of this format when it shows it. */
const CONTENT_TYPES = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
};

/**
 * Fetches one document's bytes from Cloudinary.
 *
 * The file is private, so the showroom's own server does the fetching and
 * hands the result to the economist's browser. Cloudinary's download
 * endpoint sends everything as an attachment, which is how a reference
 * ended up on disk as a nameless blob instead of on screen.
 */
/**
 * The same bytes by signed delivery rather than through the download
 * API. Kept as a second way in: the two endpoints disagree about how a
 * raw asset's name and its format go together, and a document the
 * economist is waiting on is worth asking for twice.
 */
const deliveryUrl = (doc) =>
  cloudinary.url(doc.publicId, {
    resource_type: doc.resourceType || RESOURCE_TYPE,
    type: 'authenticated',
    sign_url: true,
    secure: true,
  });

/**
 * Fetches a document, and when it cannot, says why.
 *
 * The reason matters more than it looks. "Could not read the statement"
 * tells the economist nothing they can act on; a 404 against a 401 is
 * the difference between a file that is gone and one we are asking for
 * wrongly.
 */
const fetchDocument = async (doc, timeoutMs = 20000) => {
  const tried = [];
  for (const url of [downloadUrl(doc), deliveryUrl(doc)]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      tried.push(String(res.status));
    } catch {
      tried.push('тасарлаа');
    } finally {
      clearTimeout(timer);
    }
  }
  fetchDocument.lastReason = tried.join(' / ');
  return null;
};

/** Removes one document. Used by the retention sweep and by confirm above. */
const destroyDocument = async (publicId) => {
  if (!inOurFolder(publicId)) return false;
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: RESOURCE_TYPE,
      type: 'authenticated',
      invalidate: true,
    });
    return true;
  } catch {
    return false;
  }
};

/**
 * Puts a gate document into the same private folder, from the server.
 *
 * The signed direct upload above exists because six months of statements do
 * not fit through a serverless request. A bureau reference is a page or two
 * and does fit, and the server has to hold the bytes anyway to read them —
 * so for those two files the round trip through the browser buys nothing,
 * and this stores them directly instead.
 */
const storeScreeningFile = (buffer, kind) =>
  new Promise((resolve, reject) => {
    if (!KINDS.has(kind)) return reject(new ApiError(400, 'Баримтын төрөл буруу.'));
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: mintPublicId(kind),
        resource_type: RESOURCE_TYPE,
        type: 'authenticated',
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) return reject(error || new Error('upload failed'));
        resolve({ publicId: result.public_id, bytes: result.bytes, format: result.format || '' });
      }
    );
    stream.end(buffer);
  });

module.exports = {
  deliveryUrl,
  fetchDocument,
  CONTENT_TYPES,
  createUploadSignature,
  storeScreeningFile,
  confirmDocument,
  downloadUrl,
  destroyDocument,
  FOLDER,
  MAX_BYTES,
  ALLOWED_FORMATS,
  DOWNLOAD_TTL_SECONDS,
};
