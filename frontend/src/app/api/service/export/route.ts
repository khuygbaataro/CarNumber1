import ExcelJS from 'exceljs';
import { adminRoute } from '@/lib/server/serviceAdmin';
import { listInvoices } from '@/lib/server/serviceList';
import { carLabel, slipLabel, ubDate } from '@/lib/server/serviceLogic';

export const runtime = 'nodejs';
export const maxDuration = 60;

const STATUS: Record<string, string> = { unpaid: 'Төлөөгүй', paid: 'Төлсөн', void: 'Цуцалсан' };

export const GET = adminRoute(async (req) => {
  const rows = await listInvoices(req);
  const book = new ExcelJS.Workbook();
  const money = '#,##0"₮"';
  const header = (s: ExcelJS.Worksheet) => {
    s.getRow(1).font = { bold: true };
    s.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4E7C3' } };
    s.views = [{ state: 'frozen', ySplit: 1 }];
    s.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columnCount } };
  };

  const main = book.addWorksheet('Нэхэмжлэх');
  main.columns = [
    { header: 'Нэхэмжлэх №', key: 'no', width: 14 },
    { header: 'Огноо', key: 'date', width: 12 },
    { header: 'Өдрийн №', key: 'day', width: 10 },
    { header: 'Машин', key: 'car', width: 26 },
    { header: 'Арлын дугаар', key: 'chassis', width: 20 },
    { header: 'Хийсэн ажил', key: 'work', width: 55 },
    { header: 'Дүн', key: 'total', width: 15, style: { numFmt: money } },
    { header: 'Төлөв', key: 'status', width: 12 },
    { header: 'Төлсөн огноо', key: 'paid', width: 14 },
  ];
  for (const v of rows) {
    main.addRow({
      no: slipLabel(v.slipNo),
      date: v.serviceDate,
      day: v.dayNo || '',
      car: carLabel(v),
      chassis: v.chassis || v.last4,
      work: v.lines.map((l: any) => l.name).join(', '),
      total: v.total,
      status: STATUS[v.status],
      paid: v.paidDate || '',
    });
  }
  header(main);
  main.getColumn('work').alignment = { wrapText: true, vertical: 'top' };
  if (rows.length) {
    const n = rows.length + 1;
    const live = rows.filter((v) => v.status !== 'void');
    const sum = (s: string) => live.filter((v) => v.status === s).reduce((a, v) => a + v.total, 0);
    main.addRow({});
    const line = (label: string, status: string) => {
      const r = main.addRow({ work: label });
      const total = sum(status);
      // exceljs drops a cached result of 0, which phone viewers then show as blank
      r.getCell('total').value = total
        ? { formula: `SUMIF(H2:H${n},"${STATUS[status]}",G2:G${n})`, result: total }
        : 0;
      r.font = { bold: true };
    };
    line('Нийт төлөөгүй', 'unpaid');
    line('Нийт төлсөн', 'paid');
  }

  const detail = book.addWorksheet('Ажлын задаргаа');
  detail.columns = [
    { header: 'Нэхэмжлэх №', key: 'no', width: 12 },
    { header: 'Огноо', key: 'date', width: 12 },
    { header: 'Машин', key: 'car', width: 26 },
    { header: 'Ажил / сэлбэг', key: 'name', width: 45 },
    { header: 'Тоо', key: 'qty', width: 8 },
    { header: 'Дүн', key: 'amount', width: 15, style: { numFmt: money } },
    { header: 'Төлөв', key: 'status', width: 12 },
  ];
  for (const v of rows)
    for (const l of v.lines)
      detail.addRow({
        no: slipLabel(v.slipNo), date: v.serviceDate, car: carLabel(v),
        name: l.name, qty: l.qty, amount: l.amount, status: STATUS[v.status],
      });
  header(detail);

  const file = await book.xlsx.writeBuffer();
  return new Response(file as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="sain-hybrid-${ubDate()}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
});
