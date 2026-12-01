// Reading a Cloudinary delivery URL on the client.
//
// A vehicle photo is stored as a *derived* URL: the untouched upload plus a
// transformation that resizes it and stamps the logo, phone chip and frame
// on. The original is still there — only the transformation stands between
// the two — which is what makes it possible to hand out a clean photo
// without re-uploading anything.

/**
 * The same image without the watermark, frame or resize.
 *
 *   /upload/w_1600,q_auto/l_logo.../v1712/dealership/images/abc.jpg
 *   /upload/v1712/dealership/images/abc.jpg
 *
 * The version segment is the anchor. Without one there is no safe way to
 * tell a transformation apart from a folder in the public id, so the URL is
 * returned untouched rather than guessed at.
 */
export function originalImageUrl(url: string): string {
  const cut = url.indexOf('/upload/');
  if (cut === -1) return url;
  const base = url.slice(0, cut);
  const parts = url.slice(cut + '/upload/'.length).split('/');
  const versionAt = parts.findIndex((part) => /^v\d+$/.test(part));
  if (versionAt <= 0) return url; // already clean, or no version to anchor on
  return `${base}/upload/${parts.slice(versionAt).join('/')}`;
}

/**
 * The untouched upload with one transformation of our own in front of it.
 *
 *   withTransformation(stored, 'c_fill,w_1080,h_600')
 *   → /upload/c_fill,w_1080,h_600/v1712/dealership/images/abc.jpg
 *
 * Always built off `originalImageUrl`, so whatever was stamped on before is
 * dropped rather than stacked on. A URL with nothing to anchor on comes
 * back untouched — better a plain photo than a mangled one.
 */
export function withTransformation(url: string, transformation: string): string {
  const clean = originalImageUrl(url);
  const cut = clean.indexOf('/upload/');
  if (cut === -1 || !transformation) return clean;
  return `${clean.slice(0, cut)}/upload/${transformation}/${clean.slice(
    cut + '/upload/'.length
  )}`;
}

/**
 * A vehicle photo with no watermark, sized for somewhere it is published
 * on its own — the Facebook album behind the poster. Full-frame, so
 * nothing is cropped away; just smaller than the 2600px original.
 */
export function cleanPhotoUrl(url: string, maxWidth = 1600): string {
  return withTransformation(url, `c_limit,w_${maxWidth},q_auto,f_jpg`);
}
