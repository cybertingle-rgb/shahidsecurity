import { NextRequest, NextResponse } from 'next/server';
import { seedRoadmap } from '@/learn-core/lib/seedRoadmap';

/**
 * HTTP equivalent of src/learn-core/db/seed-roadmap.ts, for this host's
 * usual no-shell-access deploy — same pattern as /api/internal/seed-admin
 * and /api/internal/seed-pricing-data. Reuses SEED_SECRET (same gate as
 * those routes — all "idempotent one-time setup" actions): safe to leave
 * reachable indefinitely since seedRoadmap() never overwrites a stage an
 * admin has since edited, but there's no reason to call it more than once
 * per environment either.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.SEED_SECRET;
  const provided = request.headers.get('x-seed-secret');
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const result = await seedRoadmap();
    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
