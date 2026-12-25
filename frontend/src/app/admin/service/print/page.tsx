'use client';

import Link from 'next/link';
import { SLIP_YEAR, SlipSheet } from '@/components/service/Slip';

export default function ServicePrintPage() {
  return (
    <div>
      <div className="print:hidden">
        <Link href="/admin/service" className="text-sm text-gray-500 hover:text-brand-800">← Сервис төлбөр</Link>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Падаан хэвлэх</h1>
        <p className="mt-1 text-sm text-gray-600">
          Нэг A4 хуудсанд {SLIP_YEAR} оны хоёр падаан багтана. Хэдэн хуудас хэвлэхээ хэвлэх цонхны «Copies» дээр
          сонгоно. Масштабыг 100% байлгана уу. Хуулбарлаж олшруулж болно.
        </p>
        <button type="button" className="btn-primary my-5" onClick={() => window.print()}>🖨 Хэвлэх</button>
      </div>
      <div className="overflow-x-auto print:overflow-visible">
        <SlipSheet />
      </div>
    </div>
  );
}
