/**
 * The photos a Facebook post for one car carries.
 *
 * The page gets the same watermarked photos the website shows — logo, phone
 * chip and frame stamped across the car — capped at what Facebook accepts on
 * a feed post. The stored URL is already that watermarked derivative, so the
 * photos go out exactly as they are kept, nothing stripped off.
 */

/** Facebook takes ten attachments on a feed post. */
export const FB_MAX_PHOTOS = 10;

/** A car's watermarked photos, capped at what Facebook will accept. */
export function albumPhotos(v: { images?: unknown }): string[] {
  const stored = (Array.isArray(v.images) ? (v.images as string[]) : []).filter(Boolean);
  return stored.slice(0, FB_MAX_PHOTOS);
}
