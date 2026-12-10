import { NextResponse } from 'next/server';

/**
 * Keep-warm / liveness endpoint. Deliberately does no DB work — its only
 * job is to be a cheap request that keeps the Node.js process alive.
 *
 * Root cause this exists for: Hostinger's LiteSpeed Node controller
 * (lsnode) kills the app's Node process after 300s with no incoming
 * request ("lsnode: no request in 300 seconds, exit." — confirmed via
 * hosting_nodejs_runtime-logs, happening every 5-15 minutes all day).
 * Every subsequent request has to cold-boot a fresh process, which is
 * what visitors experienced as the public pricing page's price cards
 * intermittently failing to load/convert currency ("crashing time to
 * time") — not a bug in pricing.astro's own fetch/currency logic, which
 * was already defensively written, but the backend being asleep or
 * mid-restart when a visitor's browser called it. A Hostinger cron job
 * hits this endpoint every 4 minutes (under the 300s idle threshold) to
 * keep one process warm continuously. See docs/PRICING.md.
 */
export async function GET() {
  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
