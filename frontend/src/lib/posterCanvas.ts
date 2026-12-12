// Draws the downloadable vehicle poster onto a canvas.
//
// The layout is written against a fixed coordinate space and then drawn
// through a scale transform, so one set of numbers produces both the small
// preview in the modal and the full-resolution PNG.
//
// Two shapes are built from the same code: the 4:5 feed post and the 9:16
// reel/story. They are hand-tuned rather than derived from one another — a
// reel is not a stretched post. It gets a taller photo, roomier gaps and
// type a fifth larger, because it is watched full-screen on a phone rather
// than scrolled past in a feed.

import { t } from './labels';

export type PosterFormat = 'feed' | 'reel';

export interface PosterLayout {
  format: PosterFormat;
  W: number;
  H: number;
  /** Type scale. Every font size and padding is multiplied by this. */
  k: number;
  /** Photo height as a share of the content width. */
  photoRatio: number;
  M: number;
  CW: number;
  headerY: number;
  logoH: number;
  photoY: number;
  photoH: number;
  /** Title baseline; the year/mileage chips sit on the same line. */
  rowBase: number;
  tilesY: number;
  tileH: number;
  /** Baseline of the one-line footnote under the tiles. */
  noteBase: number;
  /** Offer layout only: the full-width price band above the tiles. */
  bandY?: number;
  bandH?: number;
  barY: number;
  barH: number;
}

const M = 56;
const CW = 1080 - M * 2; // 968 — both formats are 1080 wide

export const POSTER_LAYOUTS: Record<PosterFormat, PosterLayout> = {
  // 4:5 — the tallest shape Facebook and Instagram show in a feed.
  feed: {
    format: 'feed',
    W: 1080,
    H: 1350,
    k: 1,
    photoRatio: 0.75, // 4:3
    M,
    CW,
    headerY: 28,
    logoH: 88,
    photoY: 136,
    photoH: Math.round(CW * 0.75), // 726
    rowBase: 978,
    tilesY: 1006,
    tileH: 136,
    noteBase: 1176,
    barY: 1202,
    barH: 148,
  },
  // 9:16 — reels and stories. Only W, H and photoRatio are read for this
  // shape: the modal sizes the canvas from the first two and crops the
  // photo to the third, and drawReel lays out everything else itself.
  // The reel photo runs full width from under the name down to the price,
  // so the ratio is of 1080, not of the 968 column, and it comes out near
  // four fifths of that. drawReel gives the band whatever the type leaves
  // — this is the shape to ask Cloudinary for, not the height drawn.
  reel: {
    format: 'reel',
    W: 1080,
    H: 1920,
    k: 1.2,
    photoRatio: 0.74,
    M,
    CW,
    headerY: 70,
    logoH: 118,
    photoY: 296,
    photoH: Math.round(CW * 0.9), // 871
    rowBase: 1330,
    tilesY: 1390,
    tileH: 176,
    noteBase: 1624,
    barY: 1684,
    barH: 236,
  },
};

export type PosterVariant = 'standard' | 'offer';

// The no-down-payment poster. It carries three numbers instead of five, so
// the photo gives up height and the price takes a band of its own, at a
// size meant to be read at arm's length while a reel scrolls past. The band
// sits ABOVE the tiles on purpose: below them it would butt against the red
// contact bar, and two red blocks touching read as one.
export const POSTER_OFFER_LAYOUTS: Record<PosterFormat, PosterLayout> = {
  feed: {
    ...POSTER_LAYOUTS.feed,
    photoRatio: 0.6,
    photoH: Math.round(CW * 0.6), // 581
    rowBase: 833,
    bandY: 867,
    bandH: 170,
    tilesY: 1059,
    tileH: 118,
  },
  reel: {
    ...POSTER_LAYOUTS.reel,
    photoRatio: 0.76,
    photoH: Math.round(CW * 0.76), // 736
    rowBase: 1182,
    bandY: 1222,
    bandH: 250,
    tilesY: 1496,
    tileH: 150,
  },
};

export function posterLayout(
  format: PosterFormat,
  variant: PosterVariant = 'standard'
): PosterLayout {
  const table = variant === 'offer' ? POSTER_OFFER_LAYOUTS : POSTER_LAYOUTS;
  return table[format] ?? table.feed;
}

/** Export multiplier — 2 gives a 2160 × 2700 (or × 3840) PNG. */
export const POSTER_SCALE = 2;

// Poster palette: the showroom's gold on a warm near-black.
//
// It was a pure red (#e11b22) on a pure black, from before the gold
// rebrand — the logo, the website and the photo watermark had all moved
// and the poster had not. Red also put five filled blocks on one poster
// (badge, photo frame, corner tag, price tile, contact bar) with nothing
// quiet between them, and #e11b22 against #070707 is about as much
// contrast as two colours can carry: at the size a reel is watched, that
// pairing shimmers rather than sits still.
//
// So: one accent, spent on the price, and a white that is warm rather
// than pure — #ffffff on black vibrates at poster sizes the way the red
// did.
const GOLD = '#f5a11c'; // --brand, the same gold as the site
const ON_GOLD = '#1a1407'; // wording ON the gold; gold is a light colour
const BLACK = '#0d0c0a';
const TILE_BG = '#17150f';
const TILE_LINE = '#2d2719';
const WHITE = '#f7f3ea';
const MUTED = '#9a9387';

export interface PosterChip {
  label: string;
  value: string;
}

export interface PosterTile {
  label: string;
  value: string;
  /** The one tile in brand red. Usually the price. */
  accent?: boolean;
  /** Small right-aligned qualifier on the label row, e.g. "48 САР". */
  note?: string;
  /**
   * Reel only: set it in the header pill beside the badge instead of in
   * the row of figures. The year, in practice. The feed poster ignores
   * this and draws the tile where it always was.
   */
  pill?: boolean;
}

export interface PosterContent {
  title: string; // "TOYOTA AQUA"
  /** Pills beside the title. Empty when the figures carry it instead. */
  chips: PosterChip[];
  /** The row of figures. Three reads best; two or four still fit. */
  tiles: PosterTile[];
  /** Small print under the tiles. Offer posters leave it empty. */
  note: string;
  /** The line inside the offer poster's price band — "УРЬДЧИЛГААГҮЙ…". */
  banner: string;
  /** 'offer' lifts the price out of the tiles and into its own band. */
  variant?: PosterVariant;
  phone: string;
  website: string;
  address: string;
  badge: string; // "ЛИЗИНГЭЭР"
  companyName: string; // corner tag + logo fallback
  photo: HTMLImageElement | null;
  logo: HTMLImageElement | null;
  fontStack: string;
}

type Ctx = CanvasRenderingContext2D;

const font = (weight: number, size: number, stack: string) =>
  `${weight} ${size}px ${stack}`;

/** Rounded-rect path. `r` is one radius, or [tl, tr, br, bl]. */
function roundRectPath(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r;
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.arcTo(x + w, y, x + w, y + h, tr);
  ctx.arcTo(x + w, y + h, x, y + h, br);
  ctx.arcTo(x, y + h, x, y, bl);
  ctx.arcTo(x, y, x + w, y, tl);
  ctx.closePath();
}

// Letter-spacing drawn by hand: ctx.letterSpacing is still missing in
// enough browsers that the uppercase labels would come out cramped.
function measureTracked(ctx: Ctx, text: string, spacing: number): number {
  const chars = [...text];
  if (!chars.length) return 0;
  let w = 0;
  for (const ch of chars) w += ctx.measureText(ch).width + spacing;
  return w - spacing;
}

function fillTracked(ctx: Ctx, text: string, x: number, y: number, spacing: number) {
  if (!spacing) {
    ctx.fillText(text, x, y);
    return;
  }
  let cx = x;
  for (const ch of [...text]) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

/** Largest size in [min, start] at which `text` still fits `maxWidth`. */
function fitSize(
  ctx: Ctx,
  text: string,
  weight: number,
  stack: string,
  maxWidth: number,
  start: number,
  min: number,
  spacing = 0
): number {
  let size = start;
  while (size > min) {
    ctx.font = font(weight, size, stack);
    if (measureTracked(ctx, text, spacing) <= maxWidth) break;
    size -= 1;
  }
  ctx.font = font(weight, size, stack);
  return size;
}

// Oswald carries no ₮, so it comes from whichever fallback face has one —
// and that sign has no left side bearing. Flush against a digit it reads
// as a collision rather than a currency mark, which at poster sizes looks
// like a bug. These two hold it a hair clear.
const AMOUNT_GAP = 0.05;
const splitAmount = (text: string) => text.match(/^(.+?)\s*(₮)$/);

/** Draws an amount at the current font. Returns the width drawn. */
function fillAmount(ctx: Ctx, text: string, x: number, y: number, size: number): number {
  const split = splitAmount(text);
  if (!split) {
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  }
  const numW = ctx.measureText(split[1]).width;
  ctx.fillText(split[1], x, y);
  ctx.fillText(split[2], x + numW + size * AMOUNT_GAP, y);
  return numW + size * AMOUNT_GAP + ctx.measureText(split[2]).width;
}

/** What fillAmount will occupy, for centring it. */
function amountWidth(ctx: Ctx, text: string, size: number): number {
  const split = splitAmount(text);
  if (!split) return ctx.measureText(text).width;
  return (
    ctx.measureText(split[1]).width +
    size * AMOUNT_GAP +
    ctx.measureText(split[2]).width
  );
}

/** Trims with an ellipsis when even the smallest size overflows. */
function ellipsize(ctx: Ctx, text: string, maxWidth: number, spacing: number): string {
  if (measureTracked(ctx, text, spacing) <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 1) {
    chars.pop();
    const candidate = `${chars.join('').trimEnd()}…`;
    if (measureTracked(ctx, candidate, spacing) <= maxWidth) return candidate;
  }
  return '…';
}

/** object-fit: cover. */
function drawCover(
  ctx: Ctx,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** object-fit: contain, pinned left and vertically centred. */
function drawContainLeft(
  ctx: Ctx,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(w / iw, h / ih);
  ctx.drawImage(img, x, y + (h - ih * scale) / 2, iw * scale, ih * scale);
}

function drawHeader(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  const fs = (n: number) => Math.round(n * L.k);
  const sp = (n: number) => n * L.k;

  // The badge is measured first; the logo takes whatever width is left.
  const badgeText = c.badge.trim().toUpperCase();
  const badgeH = Math.round(66 * L.k);
  const badgeY = L.headerY + (L.logoH - badgeH) / 2;
  let badgeW = 0;

  if (badgeText) {
    ctx.font = font(700, fs(30), c.fontStack);
    badgeW = measureTracked(ctx, badgeText, sp(5)) + sp(56);
    const bx = L.W - L.M - badgeW;
    ctx.fillStyle = GOLD;
    roundRectPath(ctx, bx, badgeY, badgeW, badgeH, sp(6));
    ctx.fill();
    ctx.fillStyle = ON_GOLD;
    fillTracked(ctx, badgeText, bx + sp(28), badgeY + badgeH / 2 + sp(11), sp(5));
  }

  const logoW = Math.min(sp(330), Math.max(sp(160), L.CW - badgeW - sp(40)));
  if (c.logo) {
    drawContainLeft(ctx, c.logo, L.M, L.headerY, logoW, L.logoH);
  } else if (c.companyName) {
    const name = c.companyName.toUpperCase();
    const size = fitSize(ctx, name, 700, c.fontStack, logoW, fs(46), fs(24), sp(2));
    ctx.fillStyle = WHITE;
    fillTracked(ctx, name, L.M, L.headerY + L.logoH / 2 + size * 0.35, sp(2));
  }
}

function drawPhoto(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  const fs = (n: number) => Math.round(n * L.k);
  const sp = (n: number) => n * L.k;
  const radius = sp(16);

  ctx.save();
  roundRectPath(ctx, L.M, L.photoY, L.CW, L.photoH, radius);
  ctx.clip();

  if (c.photo) {
    drawCover(ctx, c.photo, L.M, L.photoY, L.CW, L.photoH);
  } else {
    ctx.fillStyle = TILE_BG;
    ctx.fillRect(L.M, L.photoY, L.CW, L.photoH);
    ctx.fillStyle = MUTED;
    ctx.font = font(500, fs(32), c.fontStack);
    ctx.textAlign = 'center';
    ctx.fillText(t.common.noImage, L.W / 2, L.photoY + L.photoH / 2);
    ctx.textAlign = 'left';
  }

  // Corner tag — drawn inside the clip so it follows the rounded corner.
  // Its type does NOT take the format's scale: both posters are 1080 wide,
  // so scaling here would only shove a long company name into an ellipsis.
  const tag = c.companyName.trim().toUpperCase();
  if (tag) {
    ctx.font = font(700, 26, c.fontStack);
    const tagW = Math.min(L.CW * 0.68, measureTracked(ctx, tag, 5) + 64);
    const tagH = 58;
    const tx = L.M + L.CW - tagW;
    const ty = L.photoY + L.photoH - tagH;
    ctx.fillStyle = GOLD;
    roundRectPath(ctx, tx, ty, tagW, tagH, [radius, 0, 0, 0]);
    ctx.fill();
    ctx.fillStyle = ON_GOLD;
    fillTracked(ctx, ellipsize(ctx, tag, tagW - 64, 5), tx + 32, ty + tagH / 2 + 9, 5);
  }
  ctx.restore();

  // Frame last, so it stays crisp on top of the photo.
  // A hairline, not a stripe: the frame is there to separate the photo
  // from the page, which takes far less colour than it was using.
  const line = sp(2);
  ctx.strokeStyle = 'rgba(245, 161, 28, 0.38)';
  ctx.lineWidth = line;
  roundRectPath(
    ctx,
    L.M + line / 2,
    L.photoY + line / 2,
    L.CW - line,
    L.photoH - line,
    radius - 1
  );
  ctx.stroke();
}

/**
 * Title on the left, year/mileage chips on the right of the same row.
 *
 * A short name ("TOYOTA AQUA") sits on one big line exactly as the design
 * intends. A long one ("TOYOTA LAND CRUISER PRADO TX-L") would have to
 * shrink to nothing to share that line, so it wraps to two instead: the
 * chips stay level with the first line and the second line runs the full
 * width of the poster. The chips also come down a size when it wraps, so
 * they never end up shouting louder than the model name.
 */
function drawTitleRow(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  const sp = (n: number) => n * L.k;
  // Chip sizes do NOT take the format's scale. Both posters are 1080 wide,
  // so every pixel a bigger chip takes is one the model name loses — and
  // the name is the thing that should be big on a reel, not the mileage.
  const chipFull = 56;
  const chipWrapped = 46;
  const gap = 14;

  const chips = c.chips.filter((chip) => chip.value);

  // Measured at full size first: the title is laid out against the width
  // that leaves, and shrinking the chips afterwards only ever gives it more.
  const full = measureChips(ctx, chips, chipFull, c.fontStack, gap);
  const beside = Math.max(220, L.CW - full.total - 28);

  const title = c.title.trim().toUpperCase();
  const layout = layoutTitle(ctx, title, c.fontStack, beside, L);

  const chipH = layout.lines.length > 1 ? chipWrapped : chipFull;
  const metrics = chipH === chipFull ? full : measureChips(ctx, chips, chipH, c.fontStack, gap);
  // Chips centre on the first line's optical middle, whatever size it took.
  const chipY = layout.firstBaseline - layout.size * 0.36 - chipH / 2;

  let cx = L.W - L.M - metrics.total;
  const labelSize = Math.round(chipH * 0.46);
  const valueSize = Math.round(chipH * 0.5);

  chips.forEach((chip, i) => {
    const w = metrics.widths[i];
    roundRectPath(ctx, cx, chipY, w, chipH, chipH / 2);
    ctx.fillStyle = TILE_BG;
    ctx.fill();
    ctx.strokeStyle = TILE_LINE;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pad = chipH * 0.46;
    ctx.font = font(500, labelSize, c.fontStack);
    ctx.fillStyle = MUTED;
    ctx.fillText(`${chip.label} `, cx + pad, chipY + chipH / 2 + labelSize * 0.35);
    const labelW = ctx.measureText(`${chip.label} `).width;
    ctx.font = font(700, valueSize, c.fontStack);
    ctx.fillStyle = WHITE;
    ctx.fillText(chip.value, cx + pad + labelW, chipY + chipH / 2 + valueSize * 0.35);

    cx += w + gap;
  });

  if (!title) return;
  ctx.font = font(700, layout.size, c.fontStack);
  ctx.fillStyle = WHITE;
  layout.lines.forEach((line, i) => {
    fillTracked(ctx, line, L.M, layout.firstBaseline + i * (layout.size + sp(14)), 1);
  });
}

function measureChips(
  ctx: Ctx,
  chips: { label: string; value: string }[],
  chipH: number,
  stack: string,
  gap: number
): { widths: number[]; total: number } {
  const labelSize = Math.round(chipH * 0.46);
  const valueSize = Math.round(chipH * 0.5);
  const widths = chips.map((chip) => {
    ctx.font = font(500, labelSize, stack);
    const labelW = ctx.measureText(`${chip.label} `).width;
    ctx.font = font(700, valueSize, stack);
    return labelW + ctx.measureText(chip.value).width + chipH * 0.92;
  });
  return {
    widths,
    total: widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, chips.length - 1),
  };
}

interface TitleLayout {
  lines: string[];
  size: number;
  /** Baseline of the first line. The last line always lands on rowBase. */
  firstBaseline: number;
}

function layoutTitle(
  ctx: Ctx,
  title: string,
  stack: string,
  beside: number,
  L: PosterLayout
): TitleLayout {
  const fs = (n: number) => Math.round(n * L.k);
  if (!title) return { lines: [], size: fs(78), firstBaseline: L.rowBase };

  // One line, as large as it can be next to the chips.
  const size = fitSize(ctx, title, 700, stack, beside, fs(78), fs(48), 1);
  if (measureTracked(ctx, title, 1) <= beside) {
    return { lines: [title], size, firstBaseline: L.rowBase };
  }

  // Two lines: first beside the chips, the rest across the full width.
  const words = title.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    for (let s = fs(50); s >= fs(34); s -= 1) {
      ctx.font = font(700, s, stack);
      let split = 0;
      for (let i = 1; i < words.length - 1; i++) {
        if (measureTracked(ctx, words.slice(0, i + 1).join(' '), 1) > beside) break;
        split = i;
      }
      const first = words.slice(0, split + 1).join(' ');
      const second = words.slice(split + 1).join(' ');
      if (
        measureTracked(ctx, first, 1) <= beside &&
        measureTracked(ctx, second, 1) <= L.CW
      ) {
        return { lines: [first, second], size: s, firstBaseline: L.rowBase - s - 14 * L.k };
      }
    }
  }

  // One unbreakable word — one line, trimmed.
  const small = fitSize(ctx, title, 700, stack, beside, fs(78), fs(34), 1);
  return {
    lines: [ellipsize(ctx, title, beside, 1)],
    size: small,
    firstBaseline: L.rowBase,
  };
}

const LABEL_TRACK = 0.17; // tracking as a share of the label size
const NOTE_RATIO = 0.85; // note size as a share of the label size

function drawTiles(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  const fs = (n: number) => Math.round(n * L.k);
  const sp = (n: number) => n * L.k;

  // The offer poster draws its price in the band instead.
  const tiles = c.variant === 'offer' ? c.tiles.filter((tile) => !tile.accent) : c.tiles;
  if (!tiles.length) return;
  const gap = sp(16);
  const w = (L.CW - gap * (tiles.length - 1)) / tiles.length;
  const pad = sp(22);
  const inner = w - pad * 2;
  // Inner baselines follow the tile height, so both formats sit the same.
  const labelBase = L.tilesY + L.tileH * 0.331;
  const valueBase = L.tilesY + L.tileH * 0.779;

  // One label size across all three tiles, set by whichever needs the most
  // room — a single shrunken label beside two full-size ones reads as a
  // mistake, and only the monthly tile carries a note.
  let labelSize = fs(23);
  const minLabel = fs(15);
  while (
    labelSize > minLabel &&
    tiles.some((tile) => tileLabelWidth(ctx, tile, labelSize, c.fontStack, sp(12)) > inner)
  ) {
    labelSize -= 1;
  }
  const noteSize = Math.round(labelSize * NOTE_RATIO);
  const tracking = labelSize * LABEL_TRACK;

  tiles.forEach((tile, i) => {
    const x = L.M + i * (w + gap);
    roundRectPath(ctx, x, L.tilesY, w, L.tileH, sp(16));
    ctx.fillStyle = tile.accent ? GOLD : TILE_BG;
    ctx.fill();
    if (!tile.accent) {
      ctx.strokeStyle = TILE_LINE;
      ctx.lineWidth = sp(1.5);
      ctx.stroke();
    }

    let labelRoom = inner;
    if (tile.note) {
      const note = tile.note.toUpperCase();
      ctx.font = font(600, noteSize, c.fontStack);
      const noteW = measureTracked(ctx, note, tracking * 0.8);
      ctx.fillStyle = tile.accent ? 'rgba(26,20,7,0.62)' : '#6f6758';
      fillTracked(ctx, note, x + w - pad - noteW, labelBase, tracking * 0.8);
      labelRoom -= noteW + sp(12);
    }

    ctx.font = font(600, labelSize, c.fontStack);
    ctx.fillStyle = tile.accent ? 'rgba(26,20,7,0.74)' : MUTED;
    fillTracked(
      ctx,
      ellipsize(ctx, tile.label.toUpperCase(), labelRoom, tracking),
      x + pad,
      labelBase,
      tracking
    );

    const valueSize = fitSize(ctx, tile.value, 700, c.fontStack, inner - fs(4), fs(50), fs(24));
    ctx.fillStyle = tile.accent ? ON_GOLD : WHITE;
    fillAmount(ctx, tile.value, x + pad, valueBase, valueSize);
  });
}

/** Label plus its note, at `size`, as the label row would draw them. */
function tileLabelWidth(
  ctx: Ctx,
  tile: PosterTile,
  size: number,
  stack: string,
  noteGap: number
): number {
  const tracking = size * LABEL_TRACK;
  ctx.font = font(600, size, stack);
  let width = measureTracked(ctx, tile.label.toUpperCase(), tracking);
  if (tile.note) {
    ctx.font = font(600, Math.round(size * NOTE_RATIO), stack);
    width += noteGap + measureTracked(ctx, tile.note.toUpperCase(), tracking * 0.8);
  }
  return width;
}

/**
 * The offer poster's price, in a red band of its own with the announcement
 * that belongs beside it.
 *
 * It is here rather than in the tile row because a third of the width caps
 * how big the number can be, and the number is the whole point: someone
 * scrolling a reel should read the price before they decide to stop.
 */
function drawPriceBand(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  if (c.variant !== 'offer' || L.bandY === undefined || L.bandH === undefined) return;
  const price = c.tiles.find((tile) => tile.accent);
  if (!price?.value) return;

  const fs = (n: number) => Math.round(n * L.k);
  const room = L.CW - fs(56);
  roundRectPath(ctx, L.M, L.bandY, L.CW, L.bandH, fs(18));
  ctx.fillStyle = GOLD;
  ctx.fill();

  const centre = (text: string, spacing: number) =>
    L.W / 2 - measureTracked(ctx, text, spacing) / 2;

  // Without the announcement the price sits centred; with it, both move up
  // to share the band rather than the price drifting below its middle.
  const banner = c.banner.trim().toUpperCase();
  if (banner) {
    const track = fs(3);
    fitSize(ctx, banner, 600, c.fontStack, room, fs(30), fs(15), track);
    ctx.fillStyle = 'rgba(26,20,7,0.78)';
    fillTracked(ctx, banner, centre(banner, track), L.bandY + L.bandH * 0.31, track);
  }

  const size = fitSize(
    ctx,
    price.value,
    700,
    c.fontStack,
    room - fs(8),
    Math.round(L.bandH * 0.52),
    fs(40)
  );
  ctx.fillStyle = ON_GOLD;
  fillAmount(
    ctx,
    price.value,
    L.W / 2 - amountWidth(ctx, price.value, size) / 2,
    L.bandY + L.bandH * (banner ? 0.83 : 0.69),
    size
  );
}

/** The one-line footnote under a leasing poster's tiles. */
function drawNote(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  const fs = (n: number) => Math.round(n * L.k);
  if (!c.note) return;
  fitSize(ctx, c.note, 500, c.fontStack, L.CW, fs(23), fs(16));
  ctx.fillStyle = '#7a7467';
  ctx.fillText(ellipsize(ctx, c.note, L.CW, 0), L.M, L.noteBase);
}

/**
 * Contact bar: phone on the left and the web address on the right of one
 * line, then a hairline, then the address centred beneath it. The rule
 * and the centring are what stop the address reading as an afterthought
 * squeezed into the bottom edge.
 *
 * It used to be a block of solid red a seventh of the poster tall, which
 * made the bottom of every poster compete with the car for attention. A
 * single gold rule does the separating; the bar itself stays part of the
 * page.
 */
function drawFooter(ctx: Ctx, c: PosterContent, L: PosterLayout) {
  const fs = (n: number) => Math.round(n * L.k);
  const sp = (n: number) => n * L.k;

  ctx.fillStyle = TILE_BG;
  ctx.fillRect(0, L.barY, L.W, L.H - L.barY);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, L.barY, L.W, sp(4));

  // The two lines are laid out as one block and centred in the bar, rather
  // than pinned at percentages of its height — the reel's bar is taller
  // than the feed's by more than its type is bigger, and percentages would
  // leave a pool of empty red above the phone number.
  const blockTop = L.barY + (L.barH - sp(112)) / 2;
  const base = c.address ? blockTop + sp(56) : L.barY + L.barH / 2 + sp(22);

  if (c.website) {
    const size = fitSize(ctx, c.website, 700, c.fontStack, sp(380), fs(38), fs(22), sp(2));
    ctx.fillStyle = GOLD;
    fillTracked(
      ctx,
      c.website,
      L.W - L.M - measureTracked(ctx, c.website, sp(2)),
      base - Math.round(size * 0.15),
      sp(2)
    );
  }

  if (c.phone) {
    let x = L.M;
    const label = t.contact.phone.toUpperCase();
    ctx.font = font(500, fs(28), c.fontStack);
    ctx.fillStyle = MUTED;
    fillTracked(ctx, label, x, base, sp(4));
    x += measureTracked(ctx, label, sp(4)) + sp(22);

    // Leave room for the web address on the right of the same line.
    fitSize(ctx, c.phone, 700, c.fontStack, L.W - L.M - sp(420) - x, fs(66), fs(34));
    ctx.fillStyle = WHITE;
    ctx.fillText(c.phone, x, base);
  }

  if (!c.address) return;

  ctx.fillStyle = TILE_LINE;
  ctx.fillRect(L.M, blockTop + sp(70), L.CW, sp(1.5));

  fitSize(ctx, c.address, 500, c.fontStack, L.CW, fs(25), fs(17));
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'center';
  ctx.fillText(ellipsize(ctx, c.address, L.CW, 0), L.W / 2, blockTop + sp(110));
  ctx.textAlign = 'left';
}

/* --------------------------------------------------------------- the reel */

/**
 * The 9:16 poster is drawn on its own rather than as a taller feed post.
 *
 * It is watched full screen at arm's length while a thumb hovers over it,
 * so it carries four facts and stops: what the car is, what it costs,
 * what it takes to start, and how old it is and how far it has run. The
 * monthly instalment came off because it cannot be shown honestly without
 * the term and the rate beside it, and a figure that needs its small
 * print read is a figure for the website. So did the phone number, the
 * web address and the showroom's address: a reel is answered by tapping
 * the profile, not by reading a line off a frame that is already moving.
 *
 * The shape of it follows the reels the showroom already posts — a header
 * row of pills, the name under it, the car in a rounded panel, then the
 * price and two figures. What this adds is the house gold, which those
 * reels spend on the price alone.
 *
 * The player draws its own furniture over the frame. Instagram's header
 * covers roughly the first 250px of a 1920-tall poster; the caption, the
 * audio line and the action rail cover the last 300. So everything lives
 * between those two marks, and the panel takes whatever the type leaves.
 */
const REEL = {
  W: 1080,
  H: 1920,
  /** Side margin. Wider than the feed's — this is held in one hand. */
  M: 76,
  /** Nothing is drawn above this line. */
  safeTop: 262,
  /** Nothing is drawn below this line. */
  safeBottom: 1624,
  /**
   * And nothing is drawn flush against either line. Where the player's
   * furniture actually starts is an estimate off a handful of phones, and
   * a line touching that estimate looks crowded even on the ones it clears.
   */
  clear: 40,
  /** Pills row to name. */
  gapHead: 28,
  /** Name to panel, and panel to price. */
  gapPanel: 36,
  /** Price to the figures. */
  gapFoot: 26,
  /**
   * How much of each end of the photo dissolves into the panel behind it,
   * as a share of its height. The panel's corners say where the picture
   * stops, so the edge no longer has to; this is only to keep the two
   * from meeting on a ruled line.
   */
  fade: 0.14,
  /**
   * The panel takes the room the type leaves, up to here. The cap stops a
   * short name and a bare offer poster from turning it into a billboard
   * with a caption; in practice the type asks for more than this leaves.
   */
  maxPhotoH: 1010,
  /** Below this there is no photo worth showing, so no panel is drawn. */
  minPhotoH: 200,
  /** The panel's corner, and half of it on the smaller pills and tiles. */
  radius: 40,
  /** Height of the header pills, and of the figure tiles. */
  pillH: 62,
  tileH: 152,
};

/** Title leading, as a share of the type size. */
const REEL_LEAD = 1.04;

/**
 * The reel's ground: the slate the showroom's own reels are cut on, not
 * the feed poster's near-black.
 *
 * On a 4:5 post the black is a thin surround and it is right. On a 9:16
 * it is most of what is on screen, and at that size a near-black stops
 * being a colour — the poster reads as a gap between two posts rather
 * than as a card. A slate holds the gold better than black does, too:
 * on black the gold is the only thing with any light in it and it glares;
 * on this it is the warm thing in a cool frame, which is the whole point
 * of having a house colour.
 *
 * RGB is kept beside each because the photo dissolves into the panel and
 * a canvas gradient needs the channels. The pairs must not drift apart.
 */
const REEL_BG = '#151c2b';

/** The photo's frame, and the fill of a figure tile. */
const REEL_PANEL = '#1f2738';
const REEL_PANEL_RGB = '31, 39, 56';

/** Labels on the slate. Cooler than MUTED, which is mixed for the black. */
const REEL_MUTED = '#8b94a8';

/**
 * The slate tile's edge. The tile is only a shade off the ground, which
 * is enough when the gold one is beside it and not enough when it stands
 * alone, as it does on an offer poster.
 */
const REEL_EDGE = 'rgba(247, 243, 234, 0.09)';

/** Wording on the gold tile, and the dimmer grade for its label. */
const ON_GOLD_SOFT = 'rgba(26, 20, 7, 0.68)';

/**
 * The largest size in [min, max] at which `text` wraps into at most
 * `maxLines` lines of `maxWidth`. Falls back to one trimmed line at `min`.
 */
function wrapLines(
  ctx: Ctx,
  text: string,
  stack: string,
  weight: number,
  maxWidth: number,
  max: number,
  min: number,
  maxLines: number
): { lines: string[]; size: number } {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return { lines: [], size: max };

  for (let size = max; size >= min; size -= 2) {
    ctx.font = font(weight, size, stack);
    const lines: string[] = [];
    let line = '';
    let fits = true;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (measureTracked(ctx, next, 1) <= maxWidth) {
        line = next;
        continue;
      }
      if (!line) {
        fits = false; // one word wider than the whole column
        break;
      }
      lines.push(line);
      line = word;
    }
    if (line) lines.push(line);
    if (fits && lines.length <= maxLines) {
      ctx.font = font(weight, size, stack);
      return { lines, size };
    }
  }

  ctx.font = font(weight, min, stack);
  return { lines: [ellipsize(ctx, text, maxWidth, 1)], size: min };
}

/** A header pill: filled, outlined, or both. Returns its width. */
function drawReelPill(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  stack: string,
  fill: string | null,
  stroke: string | null,
  ink: string
): number {
  const h = REEL.pillH;
  const track = 5;
  ctx.font = font(600, 27, stack);
  const w = measureTracked(ctx, text, track) + 54;
  roundRectPath(ctx, x, y, w, h, h / 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  fillTracked(ctx, text, x + 27, y + h / 2 + 9, track);
  return w;
}

/** Draws the whole 9:16 poster, background included. */
function drawReel(ctx: Ctx, c: PosterContent) {
  const { W, H, M, safeTop, safeBottom } = REEL;
  const CW = W - M * 2;

  ctx.fillStyle = REEL_BG;
  ctx.fillRect(0, 0, W, H);

  // ------------------------------------------------------------- the head
  // Two pills and a name, in the order a reader wants them: what kind of
  // offer this is, how old the car is, then which car.
  let head = safeTop + REEL.clear;

  const badge = c.badge.trim().toUpperCase();
  // The year is lifted out of the figures and set beside the badge. It is
  // the one number a buyer checks before the price, and up here it is read
  // in the same glance as the name instead of three inches below it.
  const pill = c.tiles.find((tile) => tile.pill && tile.value);
  const year = pill?.value.trim().toUpperCase() ?? '';

  if (badge || year) {
    // The badge is outlined: the gold on this poster is spent on the price
    // and on the one tile under it, and a third block would flatten both.
    if (badge) drawReelPill(ctx, badge, M, head, c.fontStack, null, GOLD, GOLD);
    if (year) {
      ctx.font = font(600, 27, c.fontStack);
      const w = measureTracked(ctx, year, 5) + 54;
      drawReelPill(ctx, year, W - M - w, head, c.fontStack, WHITE, null, REEL_BG);
    }
    head += REEL.pillH + REEL.gapHead;
  }

  const title = c.title.trim().toUpperCase();
  const tl = wrapLines(ctx, title, c.fontStack, 700, CW, 92, 52, 2);
  if (tl.lines.length) {
    const lead = Math.round(tl.size * REEL_LEAD);
    ctx.font = font(700, tl.size, c.fontStack);
    ctx.fillStyle = WHITE;
    tl.lines.forEach((line, i) => {
      fillTracked(ctx, line, M, head + Math.round(tl.size * 0.78) + i * lead, 1);
    });
    head += tl.lines.length * lead;
  }

  // ------------------------------------------------------ the foot, measured
  // Measured before the panel is drawn, because the panel gets what is
  // left over. A two-line name then costs an inch of car, which the photo
  // can spare, instead of pushing the price down under the caption.
  const banner = c.banner.trim().toUpperCase();
  const price = c.tiles.find((tile) => tile.accent);
  const figures = c.tiles
    .filter((tile) => !tile.accent && !tile.pill && tile.value)
    .slice(0, 3);

  const priceLabel = price ? price.label.toUpperCase() : '';
  ctx.font = font(600, 28, c.fontStack);
  const priceLabelW = priceLabel ? measureTracked(ctx, priceLabel, 5) + 26 : 0;
  const priceSize = price?.value
    ? fitSize(ctx, price.value, 700, c.fontStack, CW - priceLabelW, 126, 64)
    : 0;

  const bannerH = banner ? 58 : 0;
  const priceH = priceSize ? priceSize + 26 : 0;
  const figuresH = figures.length ? REEL.gapFoot + REEL.tileH : 0;
  let y = safeBottom - REEL.clear - (bannerH + priceH + figuresH);

  // -------------------------------------------------------------- the panel
  // The car sits in a rounded panel a shade off the ground, the way the
  // showroom's own reels frame it, and dissolves into that panel at the
  // top and bottom rather than stopping on a line.
  const panelY = head + REEL.gapPanel;
  const panelH = Math.min(REEL.maxPhotoH, y - REEL.gapPanel - panelY);

  if (panelH >= REEL.minPhotoH) {
    roundRectPath(ctx, M, panelY, CW, panelH, REEL.radius);
    ctx.fillStyle = REEL_PANEL;
    ctx.fill();

    if (c.photo) {
      // drawCover paints the whole image at cover scale and lets it hang
      // outside the box, so the panel has to be a clip as well as a frame.
      ctx.save();
      roundRectPath(ctx, M, panelY, CW, panelH, REEL.radius);
      ctx.clip();
      drawCover(ctx, c.photo, M, panelY, CW, panelH);

      const fade = Math.round(panelH * REEL.fade);
      const intoTop = ctx.createLinearGradient(0, panelY, 0, panelY + fade);
      intoTop.addColorStop(0, REEL_PANEL);
      intoTop.addColorStop(1, `rgba(${REEL_PANEL_RGB}, 0)`);
      ctx.fillStyle = intoTop;
      ctx.fillRect(M, panelY, CW, fade);

      const intoFoot = ctx.createLinearGradient(
        0,
        panelY + panelH - fade,
        0,
        panelY + panelH
      );
      intoFoot.addColorStop(0, `rgba(${REEL_PANEL_RGB}, 0)`);
      intoFoot.addColorStop(1, REEL_PANEL);
      ctx.fillStyle = intoFoot;
      ctx.fillRect(M, panelY + panelH - fade, CW, fade);
      ctx.restore();
    } else {
      ctx.fillStyle = REEL_MUTED;
      ctx.font = font(500, 38, c.fontStack);
      ctx.textAlign = 'center';
      ctx.fillText(t.common.noImage, W / 2, panelY + panelH / 2);
      ctx.textAlign = 'left';
    }
  }

  // --------------------------------------------------------------- the foot
  if (banner) {
    ctx.font = font(600, 27, c.fontStack);
    ctx.fillStyle = WHITE;
    fillTracked(ctx, ellipsize(ctx, banner, CW, 5), M, y + 28, 5);
    y += bannerH;
  }

  // The label sits on the number's own baseline rather than over it: the
  // price is the one line here that should read as a price and not as
  // another labelled figure, and two inches of it on one line does that.
  if (price?.value) {
    const base = y + Math.round(priceSize * 0.8);
    ctx.font = font(600, 28, c.fontStack);
    ctx.fillStyle = REEL_MUTED;
    fillTracked(ctx, priceLabel, M, base, 5);
    // fillAmount draws at whatever font is current; the label just moved it.
    ctx.font = font(700, priceSize, c.fontStack);
    ctx.fillStyle = GOLD;
    fillAmount(ctx, price.value, M + priceLabelW, base, priceSize);
    y += priceH;
  }

  // Two tiles, the first of them gold. Something on this poster has to be
  // the house colour in a block rather than in a line of type, and the
  // down payment is the figure that decides whether anyone calls. With
  // only one figure left there is nothing to lead, so it stays slate.
  if (figures.length) {
    y += REEL.gapFoot;
    const cols = Math.max(figures.length, 2);
    const gap = 20;
    const colW = (CW - gap * (cols - 1)) / cols;
    const lead = figures.length > 1;

    figures.forEach((tile, i) => {
      const x = M + i * (colW + gap);
      const gold = lead && i === 0;
      roundRectPath(ctx, x, y, colW, REEL.tileH, REEL.radius / 2);
      ctx.fillStyle = gold ? GOLD : REEL_PANEL;
      ctx.fill();
      if (!gold) {
        ctx.strokeStyle = REEL_EDGE;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const room = colW - 60;
      ctx.font = font(600, 24, c.fontStack);
      ctx.fillStyle = gold ? ON_GOLD_SOFT : REEL_MUTED;
      fillTracked(ctx, ellipsize(ctx, tile.label.toUpperCase(), room, 4), x + 30, y + 56, 4);

      const size = fitSize(ctx, tile.value, 700, c.fontStack, room, 52, 28);
      ctx.fillStyle = gold ? ON_GOLD : WHITE;
      fillAmount(ctx, tile.value, x + 30, y + 114, size);
    });
  }
}

/** Repaints `canvas` with the poster. Sizes the bitmap itself. */
export function drawPoster(
  canvas: HTMLCanvasElement,
  content: PosterContent,
  format: PosterFormat = 'feed',
  scale: number = POSTER_SCALE
) {
  const L = posterLayout(format, content.variant ?? 'standard');
  canvas.width = Math.round(L.W * scale);
  canvas.height = Math.round(L.H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // The reel is a drawing of its own, not these functions with taller
  // numbers. See drawReel for what the two shapes stopped having in common.
  if (format === 'reel') {
    drawReel(ctx, content);
    ctx.restore();
    return;
  }

  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, L.W, L.H);

  drawHeader(ctx, content, L);
  drawPhoto(ctx, content, L);
  drawTitleRow(ctx, content, L);
  drawPriceBand(ctx, content, L);
  drawTiles(ctx, content, L);
  drawNote(ctx, content, L);
  drawFooter(ctx, content, L);
  ctx.restore();
}
