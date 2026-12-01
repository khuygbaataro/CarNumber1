import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/server/db';
import { Settings, Vehicle } from '@/lib/server/models';
import { posterInput, renderPosterPng } from '@/lib/server/posterImage';
import { primaryPhone } from '@/lib/contact';

export const runtime = 'nodejs';
export const maxDuration = 30;

/**
 * The Facebook poster for one car, as a PNG.
 *
 * Open /api/poster/<mongo id> or /api/poster/2151 (the chassis digits) to
 * see exactly what goes out as the first photo of the album. The auto-post
 * does not fetch this URL — it renders the same poster in-process and puts
 * it on Cloudinary — so this is a window onto the result, not the path it
 * travels. Keeping it means a poster can be checked without posting one.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    await connectDB();
    const v: any = /^[0-9a-f]{24}$/i.test(id)
      ? await Vehicle.findById(id).lean()
      : await Vehicle.findOne({ model: new RegExp(`#${id.replace(/\D/g, '')}\\b`) }).lean();
    if (!v) return new NextResponse('Not found', { status: 404 });

    const s: any = await Settings.findOne().lean();
    const png = await renderPosterPng(posterInput(v, primaryPhone(s?.contact?.phone) || ''));

    return new NextResponse(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        // Short, not immutable: editing the car in the admin panel should
        // show up on the next look rather than an hour later.
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      },
    });
  } catch (e) {
    console.error('poster render failed', e);
    return new NextResponse(e instanceof Error ? e.message : 'Render failed', { status: 500 });
  }
}
