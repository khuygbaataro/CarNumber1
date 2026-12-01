// The handful of strings a car is described by, derived in one place.
//
// The Facebook caption and the Facebook poster are built by different
// modules, and they were about to compute the same four things — title,
// chassis number, mileage, year — from the same document, separately. When
// a post carries both, the poster saying "Prius 41 Ser 2" while the caption
// says "Prius 41 Ser 2 #2151" is the kind of mismatch nobody spots until a
// buyer asks which car it is.

export interface VehicleLike {
  brand?: unknown;
  model?: unknown;
  year?: unknown;
  month?: unknown;
  mileage?: unknown;
}

export interface VehicleLabels {
  /** Chassis digits out of the model name, without the "#". "" when absent. */
  last4: string;
  /** Brand + model with the chassis number taken off the end. */
  title: string;
  /** Mileage with dot thousands, the way the ads have always shown it. */
  km: string;
  /** "2016 он", or "2016 оны 11 сар" when the month is known. */
  yearStr: string;
  /** Just the year, for places too narrow for the month. */
  yearShort: string;
}

export function vehicleLabels(v: VehicleLike): VehicleLabels {
  const model = String(v.model || '');
  const last4 = (model.match(/#(\d{3,4})/) || [])[1] || '';
  const title = `${String(v.brand || '')} ${model.replace(/\s*#\d+\s*$/, '')}`.trim();
  const km = Math.round(Number(v.mileage) || 0).toLocaleString('de-DE'); // 110.000

  // Үйлдвэрлэсэн он (+ сар). v.month (1-12) байвал ашиглана; хуучин 2015.11
  // хэлбэрийн бутархай оноос сарыг задлана.
  const yearNum = Number(v.year) || 0;
  const yr = Math.trunc(yearNum);
  let mo = Number(v.month) || 0;
  if (!mo && !Number.isInteger(yearNum)) mo = Math.round((yearNum - yr) * 100);

  return {
    last4,
    title,
    km,
    yearStr: mo >= 1 && mo <= 12 ? `${yr} оны ${String(mo).padStart(2, '0')} сар` : `${yr} он`,
    yearShort: `${yr} он`,
  };
}
