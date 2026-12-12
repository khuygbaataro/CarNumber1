/**
 * The photos a Facebook post for one car carries.
 *
 * The page and the website do not get the same pictures. The website keeps
 * the watermark — logo, phone chip and frame stamped across the car. The
 * page gets the untouched upload, resized and nothing else: the post's own
 * text already carries the showroom's name, number and address, so stamping
 * them over the car as well only gets in the way of the car.
 *
 * Nothing is re-uploaded to do it. The stored URL is the watermarked
 * derivative of an original that has been sitting on Cloudinary behind it
 * the whole time, and `cleanPhotoUrl` just winds the URL back past the
 * transformation.
 */
import { cleanPhotoUrl } from '@/lib/imageUrl';

/** Facebook takes ten attachments on a feed post. */
export const FB_MAX_PHOTOS = 10;

/** A car's photos, unwatermarked and capped at what Facebook will accept. */
export function albumPhotos(v: { images?: unknown }): string[] {
  const stored = (Array.isArray(v.images) ? (v.images as string[]) : []).filter(Boolean);
  return stored.slice(0, FB_MAX_PHOTOS).map((u) => cleanPhotoUrl(u));
}
