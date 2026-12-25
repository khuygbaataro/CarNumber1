import { HttpError, adminRoute, jsonBody } from '@/lib/server/serviceAdmin';
import { lastSlipNo, reserveSlipNos } from '@/lib/server/serviceModels';

export const runtime = 'nodejs';

export const GET = adminRoute(async () => ({ last: await lastSlipNo() }));

// Two slips to a sheet. A number is handed out once and never again.
export const POST = adminRoute(async (req) => {
  const { sheets } = await jsonBody(req);
  if (!Number.isInteger(sheets) || sheets < 1 || sheets > 50)
    throw new HttpError(400, '1–50 хуудас сонгоно уу');
  const first = await reserveSlipNos(sheets * 2);
  return { first, last: first + sheets * 2 - 1 };
});
