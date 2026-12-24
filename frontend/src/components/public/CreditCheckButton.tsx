'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { t } from '@/lib/labels';
import CreditChat from './CreditChat';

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
 * Two ways in from here, deliberately. The assistant opens in place, under
 * the car, because that is where somebody is actually standing when the
 * question occurs to them and walking them off to a four-step form loses
 * most of them. The form stays for anybody who would rather fill in boxes
 * than talk, and both end on the same desk.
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

      <div className="mt-4 space-y-2.5">
        <CreditChat vehicleId={vehicleId} wantsZeroDown={zeroDown} />

        <button type="button" onClick={go} className="btn-ghost w-full text-sm">
          {t.credit.cta}
        </button>
      </div>

      <p className="mt-2.5 text-center text-xs leading-relaxed text-gray-500">
        {t.credit.ctaNote}
      </p>
    </div>
  );
}
