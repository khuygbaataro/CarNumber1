'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { adminApi } from '@/lib/adminApi';
import { CreditApplication, CreditStatus } from '@/types';
import {
  CREDIT_STATUSES,
  analysisLabel,
  creditStatusClass,
  creditStatusLabel,
  money,
  shortDate,
} from '@/lib/credit';
import { t } from '@/lib/labels';

/**
 * The economist's queue.
 *
 * Deliberately a list of names and figures, not a dashboard. The work here
 * is going through requests one at a time, so the only things on screen are
 * what tells you which one to open next: who, which car, what they earn,
 * where it has got to.
 */
export default function AdminCreditPage() {
  const [items, setItems] = useState<CreditApplication[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<CreditStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setLoading(true);
    adminApi
      .listCreditApplications(filter || undefined)
      .then(({ data, meta }) => {
        if (!live) return;
        setItems(data);
        setCounts(meta.counts || {});
        setError('');
      })
      .catch(() => live && setError(t.admin.credit.loadError))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [filter]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">
        {t.admin.credit.title}
      </h1>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilter('')}
          className={`chip ${filter === '' ? 'chip-active' : ''}`}
        >
          {t.admin.credit.all}
          <span className="chip-count">{total}</span>
        </button>
        {CREDIT_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`chip ${filter === s ? 'chip-active' : ''}`}
          >
            {creditStatusLabel(s)}
            <span className="chip-count">{counts[s] ?? 0}</span>
          </button>
        ))}
      </div>

      {error && <p className="mt-4 text-sm font-medium text-accent">{error}</p>}

      {loading ? (
        <div className="mt-8 flex justify-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-gray-300 border-t-brand" />
        </div>
      ) : items.length === 0 ? (
        <p className="mt-8 text-center text-gray-500">{t.admin.credit.empty}</p>
      ) : (
        <>
          {/* Cards on a phone, a table on a desk. The economist does this at
              a desk, but a glance from a phone should still work. */}
          <div className="mt-5 space-y-3 sm:hidden">
            {items.map((a) => (
              <Link
                key={a._id}
                href={`/admin/credit/${a._id}`}
                className="block rounded-xl bg-white p-4 shadow-card ring-1 ring-gray-200"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">
                      {a.applicant.name}
                      {a.source === 'chat' && (
                        <span className="ml-1.5 align-middle text-xs font-medium text-brand">
                          {t.admin.credit.viaChat}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-gray-500">{a.applicant.phone}</p>
                  </div>
                  <span
                    className={`badge shrink-0 ${creditStatusClass(a.status)}`}
                  >
                    {creditStatusLabel(a.status)}
                  </span>
                </div>
                <p className="mt-2 truncate text-sm text-gray-700">{a.vehicle.name}</p>
                <p className="mt-1 text-xs text-gray-500">
                  {money(a.declared.monthlyIncome)} · {shortDate(a.createdAt)}
                </p>
              </Link>
            ))}
          </div>

          <div className="mt-5 hidden overflow-hidden rounded-xl bg-white shadow-card ring-1 ring-gray-200 sm:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">{t.admin.credit.colName}</th>
                  <th className="px-4 py-3">{t.admin.credit.colVehicle}</th>
                  <th className="px-4 py-3 text-right">{t.admin.credit.colIncome}</th>
                  <th className="px-4 py-3">{t.admin.credit.colDate}</th>
                  <th className="px-4 py-3">{t.admin.credit.colStatus}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((a) => (
                  <tr key={a._id} className="transition hover:bg-brand-tint/40">
                    <td className="px-4 py-3">
                      <Link href={`/admin/credit/${a._id}`} className="block">
                        <span className="font-semibold text-ink">{a.applicant.name}</span>
                        {a.source === 'chat' && (
                          <span className="ml-1.5 text-xs font-medium text-brand">
                            {t.admin.credit.viaChat}
                          </span>
                        )}
                        <span className="block text-xs text-gray-500">
                          {a.applicant.phone}
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block max-w-[220px] truncate text-gray-700">
                        {a.vehicle.name}
                      </span>
                      <span className="block text-xs text-gray-400">
                        {analysisLabel(a.analysisState)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {money(a.declared.monthlyIncome)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-500">
                      {shortDate(a.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${creditStatusClass(a.status)}`}>
                        {creditStatusLabel(a.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
