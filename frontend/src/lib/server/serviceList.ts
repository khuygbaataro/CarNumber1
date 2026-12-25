import type { NextRequest } from 'next/server';
import { ServiceInvoice, ServiceSettings } from './serviceModels';
import { addDays, isDay, ubDate } from './serviceLogic';

export async function getBank() {
  const s = await ServiceSettings.findById('main').lean<any>();
  return {
    bankName: s?.bankName || '',
    accountNumber: s?.accountNumber || '',
    accountHolder: s?.accountHolder || '',
    changedBy: s?.changedBy || '',
    changedAt: s?.changedAt || null,
  };
}

/** The Victory Car invoices the filters ask for, newest first. */
export async function listInvoices(req: NextRequest): Promise<any[]> {
  const p = req.nextUrl.searchParams;
  const status = p.get('status');
  const q: Record<string, unknown> = {
    customerType: 'victory',
    status: ['unpaid', 'paid', 'void'].includes(status || '') ? status : { $in: ['unpaid', 'paid'] },
  };
  const range: Record<string, string> = {};
  if (isDay(p.get('from'))) range.$gte = p.get('from') as string;
  if (isDay(p.get('to'))) range.$lte = p.get('to') as string;
  if (Object.keys(range).length) q[p.get('by') === 'paid' ? 'paidDate' : 'serviceDate'] = range;

  const text = (p.get('q') || '').trim().slice(0, 60);
  if (text) {
    const rx = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/^#/, ''), 'i');
    const no = Number(text.replace(/^№\s*/, ''));
    q.$or = [
      { chassis: rx }, { last4: rx }, { carName: rx }, { 'lines.name': rx },
      ...(Number.isInteger(no) && no > 0 ? [{ slipNo: no }] : []),
    ];
  }
  return ServiceInvoice.find(q, '-senderId -activeSlipNo -activeDayKey -rev')
    .sort({ serviceDate: -1, slipNo: -1 })
    .limit(3000)
    .lean();
}

/** Always the whole picture, whatever the table happens to be filtered to. */
export async function summary() {
  const from = addDays(ubDate(), -6);
  const [unpaid, week, drafts] = await Promise.all([
    ServiceInvoice.aggregate([
      { $match: { customerType: 'victory', status: 'unpaid' } },
      { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    ServiceInvoice.aggregate([
      { $match: { customerType: 'victory', status: 'paid', paidDate: { $gte: from } } },
      { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    ServiceInvoice.countDocuments({ customerType: 'victory', status: 'draft' }),
  ]);
  const of = (r: any[]) => ({ total: r[0]?.total || 0, count: r[0]?.count || 0 });
  return { unpaid: of(unpaid), week: of(week), drafts };
}
