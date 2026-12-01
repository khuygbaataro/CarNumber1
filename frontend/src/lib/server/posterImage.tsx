/**
 * The Facebook poster: the first photo of every auto-posted album.
 *
 * This is NOT the watermark. A watermarked photo is the car with the brand
 * stamped over it; this is a page of its own that the car's photo sits
 * inside, and the nine photos behind it go out clean. The two must not be
 * confused — `cloudinary.ts` builds the watermark, this builds the poster.
 *
 * Rendered with next/og (Satori + resvg), so the layout is plain CSS rather
 * than canvas drawing calls. Only the subset Satori implements: flexbox,
 * absolute positioning, no shorthand it cannot parse. Yoga treats `width`
 * and `height` as the border box, so the panel's padding eats into PANEL_H
 * rather than adding to it — the arithmetic below depends on that.
 *
 * Design: "B · Студи" from the mockup canvas — mid-grey ground, the photo
 * full-bleed across the middle, the details on a white panel. No price: the
 * price lives in the post's text, where it can be edited after the fact.
 */
import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { vehicleLabels, type VehicleLike } from './vehicleLabels';
import { withTransformation } from '@/lib/imageUrl';

export const POSTER_W = 1080;
export const POSTER_H = 1350;

/**
 * Facebook crops the first photo of an album toward a square to build the
 * collage, so everything that must survive sits inside the centre
 * 1080 × 1080. These are the two bands it may take.
 */
const CROP_BAND = (POSTER_H - POSTER_W) / 2; // 135

const GROUND = '#8D9095'; // the grey off the reference post
const PANEL = '#FFFFFF';
const INK = '#16161A';
const BRAND_INK = '#7A4204';
const GOLD = '#F5A11C';
const CHIP = '#F1EFEB';

/**
 * Everything sits between the two crop bands, and the bands are left as
 * bare ground. The white panel stops dead on y=1215 rather than running to
 * the bottom edge: the grey below it mirrors the grey above the logo, and
 * a collage that takes the square loses nothing but frame.
 */
const LOGO_TOP = 148;
const LOGO_H = 120;
const LOGO_W = Math.round((680 / 467) * LOGO_H); // logo.png is 680 × 467
const PHOTO_TOP = 288;
const PHOTO_H = 575;
const PANEL_TOP = PHOTO_TOP + PHOTO_H; // 863
const PANEL_H = POSTER_H - CROP_BAND - PANEL_TOP; // 352 — ends on the crop line

const PAD_X = 64;
const PAD_TOP = 34;
const PAD_BOTTOM = 30;
const FOOTER_H = 88;

/**
 * Every asset read through its own literal `new URL(..., import.meta.url)`.
 *
 * Three constraints meet here and only one shape satisfies all of them:
 *
 * - `new URL(<literal>, import.meta.url)` is what makes the bundler copy a
 *   file into the serverless function. A folder URL plus a variable
 *   resolves to nothing and the build fails.
 * - It has to be a literal *inside the fs call*. Hand `readFile` a URL it
 *   cannot follow and Turbopack gives up and traces the whole project into
 *   the function.
 * - It has to be `readFile`, not `fetch`. `fetch` works in dev, where the
 *   dev server hands these out over HTTP, and then fails in production
 *   with "not implemented... yet..." — Node's fetch has no file: support.
 *
 * /public is not an option either: on Vercel the CDN serves it and the
 * renderer's disk has never seen it.
 */
const ASSETS = {
  'Inter-Medium.ttf': () =>
    readFile(new URL('./poster-assets/Inter-Medium.ttf', import.meta.url)),
  'Inter-Bold.ttf': () => readFile(new URL('./poster-assets/Inter-Bold.ttf', import.meta.url)),
  'Inter-Black.ttf': () =>
    readFile(new URL('./poster-assets/Inter-Black.ttf', import.meta.url)),
  'logo.png': () => readFile(new URL('./poster-assets/logo.png', import.meta.url)),
} as const;

/** Satori wants the bytes, and the same three faces every time. */
let fontsPromise: Promise<
  { name: string; data: ArrayBuffer; weight: 500 | 700 | 900; style: 'normal' }[]
> | null = null;

function loadFonts() {
  if (!fontsPromise) {
    const faces: [keyof typeof ASSETS, 500 | 700 | 900][] = [
      ['Inter-Medium.ttf', 500],
      ['Inter-Bold.ttf', 700],
      ['Inter-Black.ttf', 900],
    ];
    fontsPromise = Promise.all(
      faces.map(async ([file, weight]) => ({
        name: 'Inter',
        data: await readAsset(file),
        weight,
        style: 'normal' as const,
      }))
    ).catch((e) => {
      fontsPromise = null; // a cold-start hiccup should not poison every later render
      throw e;
    });
  }
  return fontsPromise;
}

let logoPromise: Promise<string> | null = null;

function loadLogo() {
  if (!logoPromise) {
    logoPromise = readAsset('logo.png')
      .then((b) => `data:image/png;base64,${Buffer.from(b).toString('base64')}`)
      .catch((e) => {
        logoPromise = null;
        throw e;
      });
  }
  return logoPromise;
}

/** Reads one of the bundled assets. */
async function readAsset(file: keyof typeof ASSETS): Promise<ArrayBuffer> {
  const buf = await ASSETS[file]();
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

/**
 * The car photo, clean and cropped to the band it fills.
 *
 * The stored URL is the watermarked derivative; `originalImageUrl` winds it
 * back to the untouched upload, and this asks Cloudinary for exactly the
 * 1080 × 600 it needs. g_auto lets Cloudinary pick the crop — on a car it
 * lands on the body rather than the sky.
 */
export function posterPhotoUrl(storedUrl: string): string {
  return withTransformation(
    storedUrl,
    `c_fill,g_auto,w_${POSTER_W},h_${PHOTO_H},q_auto,f_jpg`
  );
}

export interface PosterInput {
  title: string;
  last4: string;
  chips: string[];
  phone: string;
  photoUrl: string | null;
  /** Repost of a car that has gone: a band across the photo says so. */
  sold?: boolean;
}

/** What the poster shows, out of a vehicle document plus the showroom phone. */
export function posterInput(
  v: VehicleLike & { engine?: unknown; transmission?: unknown; images?: unknown },
  phone: string
): PosterInput {
  const { title, last4, km, yearShort } = vehicleLabels(v);
  const images = Array.isArray(v.images) ? (v.images as string[]) : [];
  const chips = [
    yearShort,
    km ? `${km} км` : '',
    String(v.engine || '').trim(),
    String(v.transmission || '').trim(),
  ].filter(Boolean);
  return {
    title,
    last4,
    chips: fitChips(chips),
    phone: phone.trim(),
    photoUrl: images[0] ? posterPhotoUrl(images[0]) : null,
  };
}

/**
 * Chips stay on one line, so the least important ones go when the row runs
 * out of width. Transmission first, then engine — the year and the mileage
 * are what a buyer scans for. The width is estimated, not measured (Satori
 * lays out after this runs); Inter Bold at 24px averages a little under
 * 0.58em per character, and the estimate only has to be close enough to
 * catch the overlong case.
 */
const CHIP_ROW_W = POSTER_W - 2 * PAD_X; // 952
const CHIP_CHAR = 24 * 0.58;
const CHIP_FIXED = 40 + 10; // padding + the gap after it

function fitChips(chips: string[]): string[] {
  const out = chips.slice(0, 4);
  const width = (list: string[]) =>
    list.reduce((sum, c) => sum + c.length * CHIP_CHAR + CHIP_FIXED, 0);
  while (out.length > 2 && width(out) > CHIP_ROW_W) out.pop();
  return out;
}

/**
 * Title size by length rather than by measuring, for the same reason. Two
 * lines is the ceiling — the line clamp is there so an unusually long name
 * loses its tail instead of pushing the phone number out of the poster.
 */
function titleSize(title: string): number {
  if (title.length <= 24) return 58;
  if (title.length <= 34) return 48;
  return 42;
}

export async function renderPosterPng(input: PosterInput): Promise<Buffer> {
  const [fonts, logo] = await Promise.all([loadFonts(), loadLogo()]);
  const size = titleSize(input.title);

  const res = new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          display: 'flex',
          width: POSTER_W,
          height: POSTER_H,
          backgroundColor: GROUND,
          fontFamily: 'Inter',
        }}
      >
        <img
          src={logo}
          width={LOGO_W}
          height={LOGO_H}
          style={{ position: 'absolute', left: PAD_X, top: LOGO_TOP }}
        />

        {input.photoUrl ? (
          <img
            src={input.photoUrl}
            width={POSTER_W}
            height={PHOTO_H}
            style={{ position: 'absolute', left: 0, top: PHOTO_TOP, objectFit: 'cover' }}
          />
        ) : null}

        {input.sold ? (
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: PHOTO_TOP + PHOTO_H / 2 - 56,
              width: POSTER_W,
              height: 112,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(11,11,13,0.82)',
              fontSize: 60,
              fontWeight: 900,
              letterSpacing: 6,
              color: '#FFFFFF',
            }}
          >
            ЗАРАГДСАН
          </div>
        ) : null}

        <div
          style={{
            position: 'absolute',
            left: 0,
            top: PANEL_TOP,
            width: POSTER_W,
            height: PANEL_H,
            backgroundColor: PANEL,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden',
            paddingTop: PAD_TOP,
            paddingBottom: PAD_BOTTOM,
            paddingLeft: PAD_X,
            paddingRight: PAD_X,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {input.last4 ? (
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 900,
                  color: BRAND_INK,
                  letterSpacing: 3.4,
                  marginBottom: 8,
                }}
              >
                {`#${input.last4}`}
              </div>
            ) : null}
            <div
              style={{
                display: '-webkit-box',
                WebkitBoxOrient: 'vertical',
                WebkitLineClamp: 2,
                overflow: 'hidden',
                fontSize: size,
                fontWeight: 900,
                color: INK,
                letterSpacing: -0.8,
                lineHeight: 1.05,
              }}
            >
              {input.title}
            </div>
          </div>

          <div style={{ display: 'flex' }}>
            {input.chips.map((chip, i) => (
              <div
                key={chip}
                style={{
                  display: 'flex',
                  backgroundColor: i === 0 ? GOLD : CHIP,
                  color: INK,
                  fontSize: 24,
                  fontWeight: i === 0 ? 900 : 700,
                  borderRadius: 10,
                  paddingTop: 10,
                  paddingBottom: 10,
                  paddingLeft: 20,
                  paddingRight: 20,
                  marginRight: 10,
                }}
              >
                {chip}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              height: FOOTER_H,
            }}
          >
            {input.phone ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 420,
                  height: FOOTER_H,
                  borderRadius: 12,
                  backgroundColor: GOLD,
                  fontSize: 44,
                  fontWeight: 900,
                  color: INK,
                }}
              >
                {input.phone}
              </div>
            ) : (
              <div style={{ display: 'flex' }} />
            )}
            <div style={{ display: 'flex', fontSize: 34, fontWeight: 900, color: INK }}>
              victorycar.mn
            </div>
          </div>
        </div>
      </div>
    ),
    { width: POSTER_W, height: POSTER_H, fonts }
  );

  return Buffer.from(await res.arrayBuffer());
}
