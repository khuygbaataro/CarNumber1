'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { t } from '@/lib/labels';

/**
 * The way into the online credit check, from under the price on a car page.
 *
 * The tick box is here rather than inside the form because it is the
 * question a buyer is already asking while looking at the price, and
 * because carrying the answer into the form means the first thing they see
 * there is their own intention rather than a blank field.
 *
 * The note under it is not hedging. "Урьдчилгаагүй авах боломж зээлийн
 * судалгаанаас хамаарна" is the whole truth about a tick box that cannot
 * promise anything, and saying it here is cheaper than saying it on the
 * phone to somebody who arrived expecting nothing down.
 *
 * One way in, on purpose. The conversational assistant was taken off this
 * page for the time being: the showroom wants the three checks walked in
 * their own order, one window at a time, because a chat that wanders can
 * reach the end without the bureau reference and the whole point of the
 * order is that a bank arrear stops things before anybody uploads six
 * months of statements. The chat's code is still in the repository and can
 * come back beside this button when it is wanted.
 */
export default function CreditCheckButton({ vehicleId }: { vehicleId: string }) {
  const [zeroDown, setZeroDown] = useState(false);
  const router = useRouter();

  // A flag, not personal data — it says which box was ticked on a public
  // page and nothing about who ticked it, so the query string is fine.
  const go = () => router.push(`/credit/${vehicleId}${zeroDown ? '?zero=1' : ''}`);

  return (
    <div className="mt-5 rounded-2xl border border-brand-soft bg-brand-tint p-4 sm:p-5">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={zeroDown}
          onChange={(e) => setZeroDown(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line text-brand focus:ring-2 focus:ring-brand/30"
        />
        <span>
          <span className="block text-sm font-bold text-ink">{t.credit.zeroDown}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-gray-600">
            {t.credit.zeroDownNote}
          </span>
        </span>
      </label>

      <button type="button" onClick={go} className="btn-primary mt-4 w-full">
        {t.credit.cta}
      </button>

      <p className="mt-2.5 text-center text-xs leading-relaxed text-gray-500">
        {t.credit.ctaNote}
      </p>
    </div>
  );
}
