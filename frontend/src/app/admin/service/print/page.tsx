'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { serviceApi } from '@/lib/serviceApi';
import { SlipSheet } from '@/components/service/Slip';

export default function ServicePrintPage() {
  const [sheets, setSheets] = useState(5);
  const [again, setAgain] = useState('');
  const [last, setLast] = useState<number | null>(null);
  const [range, setRange] = useState<{ first: number; last: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    serviceApi.lastSlip().then((r) => setLast(r.last)).catch((e) => setError(e.message));
  }, []);

  const reserve = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await serviceApi.reserve(sheets);
      setRange(r);
      setLast(r.last);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  };

  // A jammed printer should not cost ten numbers.
  const reprint = () => {
    const n = Number(again);
    if (!Number.isInteger(n) || n < 1 || last === null || n > last) {
      setError('Өмнө хэвлэсэн падааны дугаар оруулна уу');
      return;
    }
    const first = n % 2 ? n : n - 1;
    setError('');
    setRange({ first, last: first + 1 });
  };

  const firsts = range
    ? Array.from({ length: Math.ceil((range.last - range.first + 1) / 2) }, (_, i) => range.first + i * 2)
    : [];

  return (
    <div>
      <div className="print:hidden">
        <Link href="/admin/service" className="text-sm text-gray-500 hover:text-brand-800">← Сервис төлбөр</Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Падаан хэвлэх</h1>
        <p className="mt-1 text-sm text-gray-600">
          Нэг A4 хуудсанд хоёр падаан багтана. Падаан бүр давтагдашгүй дугаартай тул хуулбарлаж олшруулж болохгүй.
        </p>

        <div className="card mt-5 flex flex-wrap items-end gap-x-8 gap-y-4 p-5">
          <div className="flex items-end gap-3">
            <label>
              <span className="label">Хэдэн хуудас</span>
              <input
                type="number" min={1} max={50} value={sheets}
                onChange={(e) => setSheets(Number(e.target.value))}
                className="input w-28"
              />
            </label>
            <button type="button" className="btn-primary" disabled={busy || sheets < 1 || sheets > 50} onClick={reserve}>
              Шинэ {sheets * 2 || ''} падаан бэлтгэх
            </button>
          </div>
          <div className="flex items-end gap-3">
            <label>
              <span className="label">Дахин хэвлэх дугаар</span>
              <input
                inputMode="numeric" value={again} placeholder={last ? String(last) : ''}
                onChange={(e) => setAgain(e.target.value.replace(/\D/g, ''))}
                className="input w-32"
              />
            </label>
            <button type="button" className="btn-outline" onClick={reprint}>Дахин гаргах</button>
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-accent">{error}</p>}
        {range && (
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <button type="button" className="btn-primary" onClick={() => window.print()}>🖨 Хэвлэх</button>
            <span className="text-sm text-gray-600">
              №{range.first}–№{range.last} · {firsts.length} хуудас. Хэвлэхдээ масштабыг 100% байлгана уу.
            </span>
          </div>
        )}
        {!range && <p className="mb-3 mt-6 text-sm text-gray-500">Загвар:</p>}
      </div>
      <div className={range ? 'mt-6 space-y-6 overflow-x-auto print:mt-0 print:space-y-0 print:overflow-visible' : 'overflow-x-auto opacity-70 print:hidden'}>
        {range ? firsts.map((n) => <SlipSheet key={n} first={n} />) : <SlipSheet first={null} />}
      </div>
    </div>
  );
}
