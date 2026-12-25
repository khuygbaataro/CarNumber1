import { randomUUID } from 'crypto';
import { HttpError, adminRoute, idList, jsonBody } from '@/lib/server/serviceAdmin';
import { getBank } from '@/lib/server/serviceList';
import { ServiceInvoice } from '@/lib/server/serviceModels';
import { carLabel, money, slipLabel, ubDate } from '@/lib/server/serviceLogic';
import { notifyRole } from '@/lib/server/serviceBot';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Records that Victory has made the bank transfer. No money moves here: the
// person sends it from their own bank and then presses confirm.
export const POST = adminRoute(async (req, admin) => {
  const body = await jsonBody(req);
  const ids = idList(body.ids);
  if (!(await getBank()).accountNumber)
    throw new HttpError(400, 'Эхлээд Сайн Хайбридын дансыг тохируулна уу');

  const due = { _id: { $in: ids }, customerType: 'victory', status: 'unpaid' };
  const list = await ServiceInvoice.find(due).lean<any[]>();
  const total = list.reduce((s, v) => s + v.total, 0);
  // What they confirmed must be what they were looking at when they paid.
  if (list.length !== ids.length || total !== body.expectedTotal)
    throw new HttpError(409, 'Жагсаалт өөрчлөгдсөн байна. Шинэчлээд дүнгээ дахин шалгана уу.');

  const payBatch = randomUUID();
  await ServiceInvoice.updateMany(due, {
    $set: { status: 'paid', paidAt: new Date(), paidDate: ubDate(), paidBy: admin, payBatch },
  });
  const paid = await ServiceInvoice.find({ payBatch }).lean<any[]>();
  const sum = paid.reduce((s, v) => s + v.total, 0);
  const notified = paid.length
    ? await notifyRole(
        'sain',
        [
          `💸 Victory Car ${money(sum)} шилжүүлснээ баталгаажууллаа (${ubDate()})`,
          '',
          ...paid.map((v) => `• ${slipLabel(v.slipNo)} ${carLabel(v)} — ${money(v.total)}`),
          '',
          'Дансаа шалгана уу.',
        ].join('\n')
      )
    : { sent: 0, total: 0 };
  return { count: paid.length, total: sum, complete: paid.length === ids.length, notified };
});
