// Figures and small helpers behind the downloadable vehicle poster.
//
// The site shows leasing as a falling range ("669,760 → 288,120₮") because
// that is what an equal-principal schedule actually does. A poster has room
// for one number, so it carries the AVERAGE of the two ends instead.

import { LoanConfig, Settings, Vehicle } from '@/types';
import {
  DEFAULT_LOAN_CONFIG,
  calcAnnuity,
  calcLoanAmount,
  pickDisplayTerm,
  rateForDownPercent,
} from './loan';

/** Poster money is shown to the nearest 1,000₮ — nobody prints 743,182₮. */
export const POSTER_ROUND_TO = 1000;

export const roundPosterAmount = (value: number): number =>
  Math.round((value || 0) / POSTER_ROUND_TO) * POSTER_ROUND_TO;

export interface PosterFigures {
  /** Down payment % actually used (per-vehicle override → global → default). */
  downPercent: number;
  /** Term the monthly figure is based on, in months. */
  term: number;
  /** Monthly rate the down payment earns. Shown as context, not on the poster. */
  rate: number;
  price: number;
  downAmount: number;
  /** The equal monthly instalment, rounded. The poster's "Сарын төлбөр". */
  monthly: number;
  /** Interest over the whole term. Context for the admin, not the poster. */
  totalInterest: number;
}

/**
 * Everything the poster needs to quote. Same maths as the card and the
 * detail-page calculator, so a poster never contradicts the website.
 */
export function posterFigures(
  vehicle: Pick<Vehicle, 'price' | 'downPercent'>,
  loan?: LoanConfig | null,
  override: { term?: number; downPercent?: number } = {}
): PosterFigures {
  const cfg = loan ?? DEFAULT_LOAN_CONFIG;
  const downPercent = Math.min(
    100,
    Math.max(
      0,
      override.downPercent ??
        vehicle.downPercent ??
        cfg.minDownPercent ??
        DEFAULT_LOAN_CONFIG.minDownPercent
    )
  );
  const term = override.term ?? pickDisplayTerm(cfg.termOptions);
  // The down payment decides the rate, exactly as it does on the site.
  const rate = rateForDownPercent(downPercent);
  const price = Math.max(0, vehicle.price || 0);

  const schedule = calcAnnuity(calcLoanAmount(price, downPercent), rate, term);

  return {
    downPercent,
    term,
    rate,
    price,
    downAmount: roundPosterAmount((price * downPercent) / 100),
    monthly: roundPosterAmount(schedule.monthly),
    totalInterest: schedule.totalInterest,
  };
}

/**
 * Default for the poster's web-address line. Taken from the domain the
 * admin panel is being served from, so it is right in production without
 * another setting to fill in. Comes back empty on localhost — the modal
 * lets the admin type it in for that case.
 */
export function posterWebsite(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.replace(/^www\./i, '');
  if (!host || host === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return '';
  return `WWW.${host.toUpperCase()}`;
}

/**
 * A Cloudinary transformation segment: comma-joined `key_value` pairs, the
 * key one to three letters. Folder names and the public id are not shaped
 * like that, which is how the two are told apart in a delivery URL.
 */
const CLOUDINARY_TRANSFORM = /^[a-z]{1,3}_[^/]+$/;

/**
 * The same photo without the brand watermark burned over it.
 *
 * Uploaded car photos are stored as a delivery URL with the watermark in
 * the transformation rather than in the file — see the upload controller.
 * Out on the web that mark is the whole point. On a poster it is a second
 * logo and a second phone number printed across the first, which is what
 * the poster is already for, so here it comes off: everything between
 * /upload/ and the version is dropped and Cloudinary serves the original.
 *
 * Nothing is touched unless it is plainly a transformation, and the last
 * segment — the file itself — is never dropped, so a URL shaped some other
 * way comes back exactly as it went in.
 */
export function unwatermarkedUrl(url: string): string {
  const mark = '/upload/';
  const at = url.indexOf(mark);
  if (at < 0 || !url.includes('res.cloudinary.com/')) return url;

  const parts = url.slice(at + mark.length).split('/');
  let i = 0;
  while (i < parts.length - 1 && CLOUDINARY_TRANSFORM.test(parts[i])) i += 1;
  if (!i) return url;
  return url.slice(0, at + mark.length) + parts.slice(i).join('/');
}

/**
 * Ask Cloudinary for the photo already cropped to the poster's frame at
 * the resolution it will be drawn at — its resampling beats upscaling a
 * thumbnail on the canvas. `ratio` is the frame's height over its width,
 * which differs between the feed and reel layouts. Non-Cloudinary URLs are
 * returned untouched, and the caller falls back to the original if this
 * variant fails to load.
 */
export function posterPhotoUrl(url: string, width: number, ratio: number): string {
  const clean = unwatermarkedUrl(url);
  if (!clean.includes('res.cloudinary.com/') || !clean.includes('/upload/')) return clean;
  const height = Math.round(width * ratio);
  return clean.replace('/upload/', `/upload/w_${width},h_${height},c_fill,q_auto/`);
}

/** "toyota-aqua-2015-9x16.png" — the shape is in the name so the two
 *  downloads of one car never overwrite each other. */
export function posterFileName(
  vehicle: Pick<Vehicle, 'brand' | 'model' | 'year'>,
  suffix = ''
): string {
  const slug = `${vehicle.brand} ${vehicle.model} ${Math.trunc(vehicle.year) || ''} ${suffix}`
    .toLowerCase()
    .replace(/[^a-z0-9Ѐ-ӿ]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'poster'}.png`;
}

/**
 * Only what to print when Тохиргоо cannot be read — not a second copy of
 * the address to keep in step. The showroom moved once while a hard-coded
 * line went on going out unchanged, so the address now lives in exactly
 * one editable place and everything reads it from there.
 */
export const POSTER_ADDRESS_FALLBACK =
  '1-р хороолол, 32-р гүүрний хойно, Эрчим худалдааны төвөөс дээшээ 200 метр';

/** Address/phone/logo/company for the poster footer, with safe fallbacks. */
export function posterBranding(settings?: Settings | null) {
  return {
    companyName: settings?.companyName?.trim() || '',
    logo: settings?.logo || '',
    phone: settings?.contact?.phone?.trim() || '',
    address: settings?.contact?.address?.trim() || POSTER_ADDRESS_FALLBACK,
  };
}
