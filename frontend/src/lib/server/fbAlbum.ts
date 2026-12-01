/**
 * What a Facebook post for one car actually carries.
 *
 * Two things changed here at once and they are easy to confuse:
 *
 *  1. The first photo is a POSTER — a designed page with the car's photo
 *     inside it. It is rendered per car and parked on Cloudinary.
 *  2. The photos behind it are CLEAN. The website keeps its watermark;
 *     Facebook gets the untouched upload, resized and nothing else.
 *
 * A poster that fails to render or upload must never cost the post. Every
 * failure here falls back to posting the photos alone, which is what the
 * page did before the poster existed.
 */
import { cleanPhotoUrl } from '@/lib/imageUrl';
import { renderPosterPng, posterInput } from './posterImage';
import { uploadPoster } from './cloudinary';
import type { VehicleLike } from './vehicleLabels';

/** Facebook takes ten attachments on a feed post, poster included. */
export const FB_MAX_PHOTOS = 10;

type AlbumVehicle = VehicleLike & {
  _id?: unknown;
  engine?: unknown;
  transmission?: unknown;
  images?: unknown;
};

export interface Album {
  /** Poster first, then the clean photos. Ready for postToFeed. */
  urls: string[];
  /** False when the poster could not be made — the post still goes out. */
  poster: boolean;
  /** Why it could not, for the log and the bot's reply. */
  posterError?: string;
}

export async function buildAlbum(
  v: AlbumVehicle,
  phone: string,
  opts: { sold?: boolean } = {}
): Promise<Album> {
  const stored = (Array.isArray(v.images) ? (v.images as string[]) : []).filter(Boolean);
  const photos = stored.map((u) => cleanPhotoUrl(u));

  const id = String(v._id || '').trim();
  if (!id) {
    return { urls: photos.slice(0, FB_MAX_PHOTOS), poster: false, posterError: 'no vehicle id' };
  }

  try {
    const png = await renderPosterPng({ ...posterInput(v, phone), sold: !!opts.sold });
    const posterUrl = await uploadPoster(png, id);
    return {
      urls: [posterUrl, ...photos].slice(0, FB_MAX_PHOTOS),
      poster: true,
    };
  } catch (e) {
    const posterError = e instanceof Error ? e.message : String(e);
    console.error('poster for FB post failed, posting photos only:', posterError);
    return { urls: photos.slice(0, FB_MAX_PHOTOS), poster: false, posterError };
  }
}
