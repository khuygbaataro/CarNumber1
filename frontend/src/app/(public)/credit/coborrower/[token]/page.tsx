import type { Metadata } from 'next';
import CreditGate from '@/components/public/CreditGate';
import { getCoBorrowerInvite, getSettingsSafe } from '@/lib/api';
import { telHref, primaryPhone } from '@/lib/contact';
import { t } from '@/lib/labels';

interface Props {
  params: Promise<{ token: string }>;
}

export const metadata: Metadata = {
  title: t.credit.coTitle,
  // The same reasoning as the form it belongs to, and more of it: this
  // address is a secret, and a secret that turns up in a search result
  // or a link preview is not one.
  robots: { index: false, follow: false },
};

/**
 * The second borrower's way in.
 *
 * Opened by somebody who has never seen this site before and was sent the
 * address by a friend or a relative, so the first thing on it says which
 * car and who asked. Then the same three checks in the same order, because
 * a co-borrower carrying a bank arrear is not help — the whole point of
 * asking for one is that two people stand behind the loan.
 */
export default async function CoBorrowerPage({ params }: Props) {
  const { token } = await params;

  const [invite, settings] = await Promise.all([
    getCoBorrowerInvite(token).catch(() => null),
    getSettingsSafe(),
  ]);

  const phone = primaryPhone(settings.contact?.phone);
  const dead = !invite
    ? t.credit.coDead
    : invite.filled
      ? t.credit.coFilled
      : !settings.creditPolicy?.enabled
        ? t.credit.closed
        : '';

  return (
    <div className="container-page py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {t.credit.coTitle}
        </h1>

        {invite && !dead && (
          <p className="mt-1.5 text-sm text-gray-600">
            {t.credit.coWho(invite.invitedBy, invite.vehicleName)}
          </p>
        )}

        {dead ? (
          <div className="card mt-6 p-6 text-center">
            <p className="font-medium text-ink">{dead}</p>
            {phone && (
              <a href={telHref(settings.contact?.phone) ?? undefined} className="btn-primary mt-4">
                {t.cta.call} — {phone}
              </a>
            )}
          </div>
        ) : (
          <>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-gray-600">
              {t.credit.coIntro}
            </p>
            <CreditGate
              vehicleId={invite!.vehicleId}
              vehicleName={invite!.vehicleName}
              zeroDown={false}
              coBorrowerToken={token}
              invitedBy={invite!.invitedBy}
              phone={settings.contact?.phone ?? ''}
            />
          </>
        )}
      </div>
    </div>
  );
}
