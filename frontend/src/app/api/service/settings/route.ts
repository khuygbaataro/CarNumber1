import { HttpError, adminRoute, jsonBody } from '@/lib/server/serviceAdmin';
import { getBank } from '@/lib/server/serviceList';
import { ServiceSettings } from '@/lib/server/serviceModels';

export const runtime = 'nodejs';

const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : '');

export const PUT = adminRoute(async (req, admin) => {
  const body = await jsonBody(req);
  const bankName = text(body.bankName);
  const accountHolder = text(body.accountHolder);
  const accountNumber = text(body.accountNumber).replace(/\s/g, '').toUpperCase();
  if (!bankName || !accountHolder) throw new HttpError(400, 'Банк, хүлээн авагчийн нэрийг бөглөнө үү');
  if (!/^(MN)?\d{6,20}$/.test(accountNumber)) throw new HttpError(400, 'Дансны дугаар буруу байна');
  await ServiceSettings.updateOne(
    { _id: 'main' },
    { $set: { bankName, accountHolder, accountNumber, changedBy: admin, changedAt: new Date() } },
    { upsert: true }
  );
  return getBank();
});
