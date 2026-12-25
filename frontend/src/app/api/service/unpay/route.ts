import { HttpError, adminRoute, idList, jsonBody } from '@/lib/server/serviceAdmin';
import { ServiceInvoice } from '@/lib/server/serviceModels';
import { carLabel, money, slipLabel } from '@/lib/server/serviceLogic';
import { notifyRole } from '@/lib/server/serviceBot';

export const runtime = 'nodejs';
export const maxDuration = 60;

// For a confirm pressed by mistake.
export const POST = adminRoute(async (req, admin) => {
  const [id] = idList([(await jsonBody(req)).id]);
  const inv = await ServiceInvoice.findOneAndUpdate(
    { _id: id, customerType: 'victory', status: 'paid' },
    { $set: { status: 'unpaid', paidAt: null, paidDate: null, paidBy: '', payBatch: '' } },
    { new: true }
  ).lean<any>();
  if (!inv) throw new HttpError(409, 'Энэ нэхэмжлэх төлөгдсөн төлөвт алга');
  console.log(`[service] ${slipLabel(inv.slipNo)} set back to unpaid by ${admin}`);
  await notifyRole(
    'sain',
    `↩️ Victory Car ${slipLabel(inv.slipNo)} (${carLabel(inv)}, ${money(inv.total)})-ийн төлбөрийн баталгааг буцаалаа. Төлөгдөөгүй төлөвт орлоо.`
  );
  return { ok: true };
});
