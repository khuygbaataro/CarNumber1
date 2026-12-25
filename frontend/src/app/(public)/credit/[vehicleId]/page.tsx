import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import CreditGate from '@/components/public/CreditGate';
import { getVehicle, getSettingsSafe } from '@/lib/api';
import { formatPrice, formatYear } from '@/lib/format';
import { telHref, primaryPhone } from '@/lib/contact';
import { t } from '@/lib/labels';

interface Props {
  params: Promise<{ vehicleId: string }>;
  searchParams: Promise<{ zero?: string; down?: string }>;
}

export const metadata: Metadata = {
  title: t.credit.title,
  // Nobody should find this page in a search result, and no link preview of
  // it should exist anywhere. It is a form for one buyer about one car.
  robots: { index: false, follow: false },
};

export default async function CreditPage({ params, searchParams }: Props) {
  const { vehicleId } = await params;
  const { zero, down } = await searchParams;

  const [vehicle, settings] = await Promise.all([
    getVehicle(vehicleId).catch(() => null),
    getSettingsSafe(),
  ]);
  if (!vehicle) notFound();

  const phone = primaryPhone(settings.contact?.phone);
  const title = `${vehicle.brand} ${vehicle.model} ${formatYear(
    vehicle.year,
    vehicle.month
  )}`;

  // Two ways this page is a dead end, and both of them say so plainly with
  // a phone number rather than leaving somebody filling in four steps for
  // a car that has gone or a feature that is switched off.
  const blocked = !settings.creditPolicy?.enabled
    ? t.credit.closed
    : vehicle.status === 'sold'
      ? t.credit.vehicleSold
      : '';

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <Link
          href={`/vehicles/${vehicleId}`}
          className="text-sm font-medium text-gray-500 transition hover:text-ink"
        >
          ← {title}
        </Link>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t.credit.title}
        </h1>
        <p className="mt-1.5 text-sm text-gray-600">
          {title} · <span className="font-semibold">{formatPrice(vehicle.price)}</span>
        </p>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-gray-600">
          {t.credit.gate.intro}
        </p>

        {blocked ? (
          <div className="card mt-6 p-6 text-center">
            <p className="font-medium text-ink">{blocked}</p>
            {phone && (
              <a href={telHref(settings.contact?.phone) ?? undefined} className="btn-primary mt-4">
                {t.cta.call} — {phone}
              </a>
            )}
          </div>
        ) : (
          <CreditGate
            vehicleId={vehicleId}
            vehicleName={title}
            zeroDown={zero === '1'}
            /* What they wrote under the price, held against the price here
               so a hand-edited address cannot promise a down payment
               larger than the car. */
            down={Math.max(0, Math.min(Number(down) || 0, vehicle.price))}
            price={vehicle.price}
            phone={settings.contact?.phone ?? ''}
          />
        )}
      </div>
    </div>
  );
}
