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
export default function CreditCheckButton({
  vehicleId,
  price,
  down,
}: {
  vehicleId: string;
  price: number;
  down: number;
}) {
  const [zeroDown, setZeroDown] = useState(false);
  /**
   * The figure this page quotes, ready to be argued with.
   *
   * A buyer looking at the price has a number in mind already, and the
   * site has one of its own two lines up. Showing ours and letting them
   * overwrite it is how the form arrives with what they actually intend
   * to put down rather than with our assumption about it. Zero is a
   * legitimate answer; it is also the one that calls in the house rule
   * about a second borrower, which the form says on its last screen.
   */
  const [downText, setDownText] = useState(String(Math.round(down)));
  const router = useRouter();

  const amount = Math.max(0, Math.min(Number(downText.replace(/\s/g, '')) || 0, price));
  const percent = price > 0 ? (amount / price) * 100 : 0;

  // Figures about a car on a public page, not about a person. The amount
  // is what they are willing to put down against this price — it names
  // nobody, so the query string carries it as it carries the tick box.
  const go = () =>
    router.push(`/credit/${vehicleId}?down=${amount}${zeroDown ? '&zero=1' : ''}`);

  return (
    <div className="mt-5 rounded-2xl border border-brand-soft bg-brand-tint p-4 sm:p-5">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={zeroDown}
          onChange={(e) => {
            setZeroDown(e.target.checked);
            // The tick and the amount are the same statement; letting them
            // disagree would send one thing and show another.
            if (e.target.checked) setDownText('0');
            else setDownText(String(Math.round(down)));
          }}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line text-brand focus:ring-2 focus:ring-brand/30"
        />
        <span>
          <span className="block text-sm font-bold text-ink">{t.credit.zeroDown}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-gray-600">
            {t.credit.zeroDownNote}
          </span>
        </span>
      </label>

      <div className="mt-4">
        <label className="label" htmlFor="credit-down">
          {t.credit.downLabel}
        </label>
        <div className="relative">
          <input
            id="credit-down"
            type="text"
            inputMode="numeric"
            value={downText}
            onChange={(e) => setDownText(e.target.value.replace(/[^\d\s]/g, ''))}
            onBlur={() => setDownText(String(amount))}
            className="input pr-10 text-right font-semibold tabular-nums"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
            ₮
          </span>
        </div>
        <p className="mt-1.5 text-xs text-gray-500">
          {t.credit.downHint(Math.round(percent * 10) / 10)}
        </p>
      </div>

      <button type="button" onClick={go} className="btn-primary mt-4 w-full">
        {t.credit.cta}
      </button>

      <p className="mt-2.5 text-center text-xs leading-relaxed text-gray-500">
        {t.credit.ctaNote}
      </p>
    </div>
  );
}
