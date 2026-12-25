import { HttpError, adminRoute, idList, jsonBody } from '@/lib/server/serviceAdmin';
import { ServiceContact } from '@/lib/server/serviceModels';
import { send } from '@/lib/server/serviceMessenger';

export const runtime = 'nodejs';

const FIELDS = 'name code role lastSeenAt';

export const GET = adminRoute(async () =>
  ServiceContact.find({}, FIELDS).sort({ lastSeenAt: -1 }).limit(200).lean()
);

export const PATCH = adminRoute(async (req) => {
  const body = await jsonBody(req);
  const [id] = idList([body.id]);
  if (!['sain', 'victory', 'blocked', 'pending'].includes(body.role))
    throw new HttpError(400, 'Буруу эрх');
  // A changed role must not carry over what was said under the old one.
  const before = await ServiceContact.findByIdAndUpdate(id, {
    $set: { role: body.role, history: [] },
  }).lean<any>();
  if (!before) throw new HttpError(404, 'Хүн олдсонгүй');
  if (before.role !== body.role && (body.role === 'sain' || body.role === 'victory'))
    await send(
      before.psid,
      body.role === 'sain'
        ? '✅ Таны эрх нээгдлээ. Бөглөсөн падааны зургаа илгээж эхлээрэй.'
        : '✅ Таны эрх нээгдлээ. «Төлбөр харъя» гэж бичээд үзээрэй.'
    );
  return ServiceContact.findById(id, FIELDS).lean();
});
