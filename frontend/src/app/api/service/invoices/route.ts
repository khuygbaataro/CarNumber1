import { adminRoute } from '@/lib/server/serviceAdmin';
import { getBank, listInvoices, summary } from '@/lib/server/serviceList';

export const runtime = 'nodejs';

export const GET = adminRoute(async (req) => {
  const [rows, totals, bank] = await Promise.all([listInvoices(req), summary(), getBank()]);
  return { rows, summary: totals, bank };
});
