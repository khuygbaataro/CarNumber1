'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from '@/lib/adminApi';
import { Settings, Vehicle } from '@/types';
import { t } from '@/lib/labels';
import { DEFAULT_LOAN_CONFIG } from '@/lib/loan';
import { formatMileage, formatPrice, formatYearShort } from '@/lib/format';
import { primaryPhone } from '@/lib/contact';
import { splitStockCode } from '@/lib/vehicle';
import {
  POSTER_ADDRESS_FALLBACK,
  posterBranding,
  posterFigures,
  posterFileName,
  posterPhotoUrl,
  posterWebsite,
} from '@/lib/poster';
import {
  POSTER_LAYOUTS,
  POSTER_SCALE,
  PosterFormat,
  drawPoster,
} from '@/lib/posterCanvas';
import { POSTER_FONT_STACK, ensurePosterFont, posterFont } from '@/lib/posterFont';

// Settings barely change and the modal is opened over and over while the
// admin works through the list, so the fetch is shared across openings.
let settingsCache: Settings | null = null;

// Contact lines the admin retyped for a poster. Kept for as long as the
// panel stays open so a correction only has to be made once for a whole
// batch, but never written back — the lasting fix is Тохиргоо.
const contactOverrides: { phone?: string; address?: string; website?: string } = {};

/**
 * Loads an image ready for canvas export. `crossOrigin` is what keeps the
 * canvas exportable — without it a remote photo taints it and toBlob throws.
 * Cloudinary serves CORS headers; if a URL does not, the load simply fails
 * and the poster comes out without a photo rather than un-downloadable.
 */
function loadImage(url: string, fallbackUrl?: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (fallbackUrl && fallbackUrl !== url) {
        loadImage(fallbackUrl).then(resolve);
        return;
      }
      resolve(null);
    };
    img.src = url;
  });
}

export default function PosterModal({
  vehicle,
  onClose,
}: {
  vehicle: Vehicle;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [settings, setSettings] = useState<Settings | null>(settingsCache);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [fontReady, setFontReady] = useState(false);
  const [phone, setPhone] = useState(contactOverrides.phone ?? '');
  const [address, setAddress] = useState(
    contactOverrides.address ?? POSTER_ADDRESS_FALLBACK
  );
  const [website, setWebsite] = useState(
    () => contactOverrides.website ?? posterWebsite()
  );
  const [term, setTerm] = useState<number | null>(null);
  const [downPercent, setDownPercent] = useState<number | null>(null);
  const [format, setFormat] = useState<PosterFormat>('feed');
  const [template, setTemplate] = useState<'leasing' | 'offer'>('leasing');
  const [banner, setBanner] = useState(t.admin.poster.bannerDefault);
  const [error, setError] = useState('');

  const layout = POSTER_LAYOUTS[format];
  const photos = vehicle.images ?? [];
  const photoSrc = photos[photoIndex] || '';
  const loan = settings?.loan ?? DEFAULT_LOAN_CONFIG;
  const terms = loan.termOptions?.length ? loan.termOptions : DEFAULT_LOAN_CONFIG.termOptions;
  const figures = posterFigures(vehicle, loan, {
    term: term ?? undefined,
    downPercent: downPercent ?? undefined,
  });
  const branding = posterBranding(settings);

  // Esc closes; the page behind must not scroll while the modal is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  useEffect(() => {
    ensurePosterFont().then(() => setFontReady(true));
  }, []);

  // Phone and address come from Тохиргоо once it arrives, unless the admin
  // already retyped them for an earlier poster in this sitting. One place
  // to edit, so a move cannot leave a stale line printing forever.
  useEffect(() => {
    if (!settings) return;
    const branding = posterBranding(settings);
    if (contactOverrides.phone === undefined) setPhone(primaryPhone(branding.phone));
    if (contactOverrides.address === undefined) setAddress(branding.address);
  }, [settings]);

  const editContact =
    (key: 'phone' | 'address' | 'website', set: (v: string) => void) => (value: string) => {
      contactOverrides[key] = value;
      set(value);
    };

  useEffect(() => {
    if (settingsCache) return;
    let alive = true;
    adminApi
      .getSettings()
      .then((data) => {
        settingsCache = data;
        if (alive) setSettings(data);
      })
      .catch(() => {
        /* poster still renders with the defaults */
      });
    return () => {
      alive = false;
    };
  }, []);

  // Vehicle photo — asked for at the resolution and crop it will be drawn
  // at, which differs between the two formats.
  useEffect(() => {
    if (!photoSrc) {
      setPhoto(null);
      setPhotoFailed(false);
      return;
    }
    let alive = true;
    const width = layout.W * POSTER_SCALE;
    loadImage(posterPhotoUrl(photoSrc, width, layout.photoRatio), photoSrc).then((img) => {
      if (!alive) return;
      setPhoto(img);
      setPhotoFailed(!img);
    });
    return () => {
      alive = false;
    };
  }, [photoSrc, layout.W, layout.photoRatio]);

  useEffect(() => {
    if (!branding.logo) {
      setLogo(null);
      return;
    }
    let alive = true;
    loadImage(branding.logo).then((img) => {
      if (alive) setLogo(img);
    });
    return () => {
      alive = false;
    };
  }, [branding.logo]);

  // Repaint whenever anything the poster shows changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !fontReady) return;
    const year = formatYearShort(vehicle.year, vehicle.month);
    const mileage = vehicle.mileage ? formatMileage(vehicle.mileage) : '';
    const price = formatPrice(figures.price);

    // The leasing poster leads with the schedule and keeps the car's age
    // and mileage as pills beside the title. The offer poster has no
    // schedule to show, so those two become figures in their own right —
    // which is all a passer-by needs before deciding to come and look.
    const offer = template === 'offer';
    const reel = format === 'reel';

    // The reel carries four figures and stops: price, down payment, year,
    // mileage. The monthly instalment goes with a footnote about the term
    // and the rate, and a figure that needs its small print read is a
    // figure for the website, not for something scrolling past.
    const priceTile = { label: t.admin.poster.priceLabel, value: price, accent: true };
    // pill: on the reel the year goes up beside the badge, not into the
    // row of figures. The 4:5 poster ignores it and keeps the tile.
    const yearTile = { label: t.admin.poster.yearLabel, value: year, pill: true };
    const mileageTile = { label: t.admin.poster.mileageLabel, value: mileage };
    const downTile = {
      label: t.admin.poster.downLabel,
      value: formatPrice(figures.downAmount),
    };

    drawPoster(canvas, {
      variant: offer ? 'offer' : 'standard',
      // Without the stock code: "#7638" is how the showroom finds the car
      // on its own lot, and it means nothing to anyone reading the poster.
      title: `${vehicle.brand} ${splitStockCode(vehicle.model).name || vehicle.model}`,
      chips:
        offer || reel
          ? []
          : [
              { label: t.admin.poster.yearChip, value: year },
              { label: t.admin.poster.mileageChip, value: mileage },
            ],
      tiles: offer
        ? [priceTile, yearTile, mileageTile].filter((tile) => tile.value)
        : reel
          ? [priceTile, downTile, yearTile, mileageTile].filter((tile) => tile.value)
          : [
              priceTile,
              downTile,
              {
                label: t.admin.poster.monthlyLabel,
                value: formatPrice(figures.monthly),
                note: `${figures.term} ${t.common.months}`,
              },
            ],
      note: offer || reel ? '' : t.admin.poster.termNote(figures.term, figures.rate),
      banner: offer ? banner.trim() : '',
      phone: phone.trim(),
      website: website.trim().toUpperCase(),
      address: address.trim(),
      badge: offer ? t.admin.poster.badgeOffer : t.admin.poster.badge,
      companyName: branding.companyName,
      photo,
      logo,
      fontStack: POSTER_FONT_STACK,
    }, format);
  }, [
    format,
    template,
    banner,
    fontReady,
    photo,
    logo,
    phone,
    address,
    website,
    vehicle.brand,
    vehicle.model,
    vehicle.year,
    vehicle.month,
    vehicle.mileage,
    figures.price,
    figures.downAmount,
    figures.monthly,
    figures.rate,
    figures.term,
    branding.companyName,
  ]);

  const download = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setError('');
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          setError(t.admin.poster.error);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = posterFileName(vehicle, format === 'reel' ? '9x16' : '4x5');
        link.click();
        // Give the browser a tick to start the download before revoking.
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, 'image/png');
    } catch {
      setError(t.admin.poster.error);
    }
  }, [vehicle, format]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-gray-900/70 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      {/* Forces the webfont to load even before the canvas asks for it. */}
      <span aria-hidden className={`${posterFont.className} absolute opacity-0`}>
        ҮНЭ
      </span>

      <div
        className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">{t.admin.poster.title}</h2>
            <p className="mt-0.5 text-xs text-gray-500">{t.admin.poster.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label={t.admin.poster.close}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,300px)_1fr]">
          {/* Preview — the very canvas that gets exported, just scaled down.
              Capped by height as well as width so the tall 9:16 poster does
              not push the controls off the screen. */}
          <div className="mx-auto w-full max-w-[300px]">
            <canvas
              ref={canvasRef}
              width={layout.W * POSTER_SCALE}
              height={layout.H * POSTER_SCALE}
              className="mx-auto block max-h-[52vh] w-auto max-w-full rounded-xl bg-black shadow-md ring-1 ring-gray-200"
            />
            <p className="mt-2 text-center text-[11px] text-gray-400">
              {layout.W * POSTER_SCALE} × {layout.H * POSTER_SCALE} px
            </p>
          </div>

          <div className="space-y-4">
            {/* Feed post or reel — the layout changes, not just the canvas. */}
            <div>
              <span className="label">{t.admin.poster.format}</span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      key: 'feed' as const,
                      label: t.admin.poster.formatFeed,
                      hint: t.admin.poster.formatFeedHint,
                    },
                    {
                      key: 'reel' as const,
                      label: t.admin.poster.formatReel,
                      hint: t.admin.poster.formatReelHint,
                    },
                  ]
                ).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setFormat(option.key)}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      format === option.key
                        ? 'border-brand bg-brand/5 ring-2 ring-brand'
                        : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-gray-900">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">
                      {option.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {photos.length > 1 && (
              <div>
                <span className="label">{t.admin.poster.photo}</span>
                <div className="flex flex-wrap gap-2">
                  {photos.map((src, i) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setPhotoIndex(i)}
                      className={`h-14 w-20 overflow-hidden rounded-lg ring-2 transition ${
                        i === photoIndex ? 'ring-brand' : 'ring-transparent hover:ring-gray-300'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* What the poster is selling: a payment schedule, or an offer. */}
            <div>
              <span className="label">{t.admin.poster.template}</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  {
                    key: 'leasing' as const,
                    label: t.admin.poster.templateLeasing,
                    hint: t.admin.poster.templateLeasingHint,
                  },
                  {
                    key: 'offer' as const,
                    label: t.admin.poster.templateOffer,
                    hint: t.admin.poster.templateOfferHint,
                  },
                ].map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setTemplate(option.key)}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      template === option.key
                        ? 'border-brand bg-brand/5 ring-2 ring-brand'
                        : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-gray-900">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">
                      {option.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {template === 'offer' && (
              <div>
                <label className="label" htmlFor="poster-banner">
                  {t.admin.poster.bannerLabel}
                </label>
                <input
                  id="poster-banner"
                  type="text"
                  className="input"
                  value={banner}
                  placeholder={t.admin.poster.bannerDefault}
                  onChange={(e) => setBanner(e.target.value)}
                />
                <p className="mt-1 text-xs text-gray-400">{t.admin.poster.bannerHint}</p>
              </div>
            )}

            <div
              className={`grid gap-4 sm:grid-cols-2 ${
                template === 'offer' ? 'hidden' : ''
              }`}
            >
              <div>
                <label className="label" htmlFor="poster-term">
                  {t.admin.poster.term}
                </label>
                <select
                  id="poster-term"
                  className="input"
                  value={figures.term}
                  onChange={(e) => setTerm(Number(e.target.value))}
                >
                  {[...new Set([...terms, figures.term])]
                    .sort((a, b) => a - b)
                    .map((months) => (
                      <option key={months} value={months}>
                        {months} {t.common.months}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="label" htmlFor="poster-down">
                  {t.admin.poster.downPercent}
                </label>
                <input
                  id="poster-down"
                  type="number"
                  min={0}
                  max={100}
                  className="input"
                  value={figures.downPercent}
                  onChange={(e) => setDownPercent(Number(e.target.value))}
                />
              </div>
            </div>

            {/* Footer lines. Prefilled from settings, editable per poster. */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="poster-phone">
                  {t.admin.poster.phone}
                </label>
                <input
                  id="poster-phone"
                  type="text"
                  className="input"
                  value={phone}
                  placeholder="+976 8000-4020"
                  onChange={(e) => editContact('phone', setPhone)(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="poster-website">
                  {t.admin.poster.website}
                </label>
                <input
                  id="poster-website"
                  type="text"
                  className="input"
                  value={website}
                  placeholder="WWW.VICTORYCAR.MN"
                  onChange={(e) => editContact('website', setWebsite)(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="poster-address">
                {t.admin.poster.address}
              </label>
              <input
                id="poster-address"
                type="text"
                className="input"
                value={address}
                onChange={(e) => editContact('address', setAddress)(e.target.value)}
              />
              <p className="mt-1 text-xs text-gray-400">{t.admin.poster.contactHint}</p>
            </div>

            {/* Where the single monthly figure on the poster comes from. */}
            <div className={`rounded-xl bg-brand-50 px-4 py-3 text-xs leading-relaxed text-brand-800 ${template === 'offer' ? 'hidden' : ''}`}>
              <p>
                {t.admin.poster.calcNote(
                  figures.rate,
                  figures.downPercent,
                  formatPrice(figures.totalInterest)
                )}
              </p>
              <p className="mt-1 text-brand-600">{t.admin.poster.roundingNote}</p>
            </div>

            {photos.length === 0 && (
              <p className="text-xs text-amber-600">{t.admin.poster.noPhoto}</p>
            )}
            {photoFailed && photos.length > 0 && (
              <p className="text-xs text-amber-600">{t.admin.poster.noPhoto}</p>
            )}
            {error && <p className="text-sm text-accent">{error}</p>}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={download}
                disabled={!fontReady}
                className="btn-primary"
              >
                {fontReady ? t.admin.poster.download : t.admin.poster.preparing}
              </button>
              <button type="button" onClick={onClose} className="btn-outline">
                {t.admin.poster.close}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
