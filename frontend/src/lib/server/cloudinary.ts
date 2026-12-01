import { v2 as cloudinary } from 'cloudinary';
import { Settings } from './models';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/**
 * IMPORTANT: this mirrors `buildImageTransformation` in
 * backend/src/controllers/upload.controller.js. The two run on different
 * deployments (this one on Vercel for the Messenger bot, the other on the
 * REST API for the admin panel), so they cannot share a module — but a photo
 * must look identical whichever door it comes through. Change both together.
 */

const POSITION_GRAVITY: Record<string, string> = {
  'bottom-right': 'south_east',
  'bottom-left': 'south_west',
  'top-right': 'north_east',
  'top-left': 'north_west',
  center: 'center',
};

const OPPOSITE_GRAVITY: Record<string, string> = {
  south_west: 'south_east',
  south_east: 'south_west',
  north_west: 'north_east',
  north_east: 'north_west',
  center: 'south_east',
};

const LOGO_WIDTH_RATIO = 0.3;
const CHIP_WIDTH_RATIO = 0.22;
const FRAME_PX = 12;

/** `.../upload/v123/dealership/images/abc.jpg` → `dealership:images:abc` */
function overlayIdFromUrl(url?: string): string {
  const afterUpload = String(url || '').split('/upload/')[1];
  if (!afterUpload) return '';
  return afterUpload
    .replace(/^v\d+\//, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/\//g, ':');
}

function hexColor(value: unknown, fallback: string): string {
  const clean = String(value || '').replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(clean) ? clean : fallback;
}

/**
 * The brand watermark set, from the design handoff. Mirrors BRAND_MARKS in
 * the backend controller — see the note at the top of this file.
 *
 * Sizes and offsets are given against a 1024 × 771 (4:3) design base with a
 * scale unit u = min(W, H·1024/771) / 1024, so a mark is sized off the
 * largest 4:3 box that fits the photo and never balloons on a wide crop.
 * Cloudinary reproduces that with a relative width and height under c_fit.
 * FIT_HEADROOM is measured: Cloudinary fits into a slightly taller box than
 * the aspect ratio predicts, and 1.06 lands 4:3, 16:9 and 3:4 photos within
 * 3% of the spec.
 */
const DESIGN_W = 1024;
const DESIGN_H = 771;
const FIT_HEADROOM = 1.06;
const BRAND_MARKS = [
  { key: 'websiteMark', w: 272.8, h: 47, gravity: 'north', x: 0, y: 22 },
  { key: 'logoMark', w: 180, h: 142.3, gravity: 'south_west', x: 30, y: 28 },
  { key: 'phoneMark', w: 258, h: 50, gravity: 'south_east', x: 44, y: 40 },
] as const;

const rel = (n: number) => Math.round(n * 10000) / 10000;

/**
 * Pushes the brand marks on. False when none is configured, so the caller
 * falls back to the classic watermark rather than publishing bare photos.
 *
 * The frame comes last in the handoff but first on the photo: it is drawn
 * under the pills and the logo. It is one stretched piece of artwork rather
 * than four drawn edges because Cloudinary rounds a relative layer offset to
 * two decimals, and the 8u inset the design asks for is 0.0078 of the width
 * — which collapses to zero.
 */
function pushBrandMarks(transformation: any[], wm: any): boolean {
  const frameId = overlayIdFromUrl(wm.frameMark);
  const marks = BRAND_MARKS.map((mark) => ({
    ...mark,
    id: overlayIdFromUrl(wm[mark.key]),
  })).filter((mark) => mark.id);
  if (!frameId && !marks.length) return false;

  if (frameId) {
    transformation.push(
      { overlay: frameId },
      // Strings, not numbers. The SDK serialises 1.0 as `w_1`, which
      // Cloudinary reads as one pixel, and the frame silently disappears.
      { width: '1.0', height: '1.0', crop: 'scale', flags: 'relative' },
      { flags: 'layer_apply', gravity: 'center' }
    );
  }
  for (const mark of marks) {
    transformation.push(
      { overlay: mark.id },
      {
        width: rel(mark.w / DESIGN_W),
        height: rel((mark.h * FIT_HEADROOM) / DESIGN_H),
        crop: 'fit',
        flags: 'relative',
      },
      {
        flags: 'layer_apply',
        gravity: mark.gravity,
        ...(mark.x ? { x: rel(mark.x / DESIGN_W) } : {}),
        y: rel(mark.y / DESIGN_H),
      }
    );
  }
  return true;
}

// Build the resize + compress + watermark transformation from site Settings.
async function buildTransformation(): Promise<any[]> {
  let settings: any = null;
  try {
    settings = await Settings.findOne().lean();
  } catch {
    settings = null;
  }

  const cfg = settings?.images || {};
  const maxWidth = Number(cfg.maxWidth) > 0 ? Number(cfg.maxWidth) : 1600;
  const transformation: any[] = [
    { width: maxWidth, crop: 'limit' },
    { quality: 'auto' },
  ];

  const wm = cfg.watermark || {};
  if (wm.enabled === false) return transformation;

  // The brand marks are the watermark. The classic composition below is
  // kept only as a floor: with no artwork configured it still puts the
  // company on a photo, rather than publishing it bare.
  if (pushBrandMarks(transformation, wm)) return transformation;

  const brand = hexColor(wm.color, 'b3121b');
  const gravity = POSITION_GRAVITY[wm.position] || 'south_west';
  const logoId = overlayIdFromUrl(settings?.logo);

  // Logo: trimmed out of its padding and with its flat background dropped,
  // so any logo the admin uploads drops in cleanly.
  if (logoId) {
    transformation.push(
      { overlay: logoId },
      { effect: 'trim' },
      { effect: 'make_transparent:30' },
      { width: LOGO_WIDTH_RATIO, crop: 'scale', flags: 'relative' },
      { effect: 'shadow:60', x: 4, y: 4 },
      { flags: 'layer_apply', gravity, x: 38, y: 34 }
    );
  }

  // Contact chip, rendered large then scaled to a share of the photo width.
  const chipText = String(wm.text || settings?.contact?.phone || '').trim();
  if (chipText) {
    transformation.push(
      {
        overlay: {
          font_family: wm.fontFamily || 'Montserrat',
          font_size: 100,
          font_weight: 'bold',
          text: ` ${chipText} `,
        },
        color: '#FFFFFF',
        background: `#${brand}`,
      },
      { width: CHIP_WIDTH_RATIO, crop: 'scale', flags: 'relative' },
      { flags: 'layer_apply', gravity: OPPOSITE_GRAVITY[gravity], x: 38, y: 40 }
    );
  }

  transformation.push({ border: `${FRAME_PX}px_solid_rgb:${brand}` });
  return transformation;
}

/**
 * Fetch a remote image (e.g. a Facebook attachment URL) into Cloudinary and
 * return the watermarked delivery URL. The untouched original is kept — an
 * incoming transformation would discard it, which is what previously made the
 * watermark impossible to change without re-uploading every car.
 */
/**
 * Cloudinary fetches the photo from Facebook's CDN, and that hop fails now
 * and then — a slow edge, a dropped connection. One failure used to mean one
 * photo quietly missing from the car, which is the kind of thing nobody
 * notices until the ad is already up.
 *
 * Two attempts, and a timeout well under the function's own, so a single
 * stuck photo cannot run the clock out and take the whole batch with it.
 */
const ATTEMPTS = 2;
const UPLOAD_TIMEOUT_MS = 15_000;

export async function uploadImageFromUrl(url: string): Promise<string> {
  const transformation = await buildTransformation();
  let lastError: unknown;
  let result: any;

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      result = await cloudinary.uploader.upload(url, {
        folder: 'dealership/images',
        resource_type: 'image',
        eager: [transformation],
        timeout: UPLOAD_TIMEOUT_MS,
      });
      break;
    } catch (error) {
      lastError = error;
      console.error(
        `[upload] attempt ${attempt}/${ATTEMPTS} failed:`,
        error instanceof Error ? error.message : error
      );
      if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, 600));
    }
  }
  if (!result) throw lastError;

  // Eager runs synchronously, but never hand back the un-watermarked original
  // if it is somehow missing — rebuild the same derived URL instead.
  return (
    result?.eager?.[0]?.secure_url ||
    cloudinary.url(result.public_id, {
      transformation,
      version: result.version,
      secure: true,
    })
  );
}

/**
 * Parks a rendered Facebook poster on the CDN and hands back a JPEG URL.
 *
 * Facebook fetches the photos it is given, so the poster needs somewhere
 * public to be fetched from. Cloudinary rather than a route of our own:
 * the upload either succeeds or throws, which means a broken poster is
 * caught here instead of becoming a blank first photo on a live post.
 *
 * The public id is the vehicle's, so reposting a car replaces its poster
 * rather than leaving a trail of orphans — `invalidate` clears the old one
 * off the CDN edges.
 */
export async function uploadPoster(png: Buffer, vehicleId: string): Promise<string> {
  const result: any = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: `dealership/posters/${vehicleId}`,
        resource_type: 'image',
        overwrite: true,
        invalidate: true,
        timeout: UPLOAD_TIMEOUT_MS,
        // Facebook re-encodes anyway; sending it a 1.5 MB PNG only makes
        // the fetch slower and more likely to time out.
        eager: [{ fetch_format: 'jpg', quality: 'auto:good' }],
      },
      (err, res) => (err ? reject(err) : resolve(res))
    );
    stream.end(png);
  });
  return (
    result?.eager?.[0]?.secure_url ||
    cloudinary.url(result.public_id, {
      transformation: [{ fetch_format: 'jpg', quality: 'auto:good' }],
      version: result.version,
      secure: true,
    })
  );
}
