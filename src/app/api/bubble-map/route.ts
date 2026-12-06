import { NextResponse } from 'next/server'
import { getBubbleMap } from '@/lib/bubble-map'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// REST endpoint — returns the full bubble-map state once.
// Used as the initial/fallback payload; live updates come over the SSE stream
// at /api/bubble-map/stream.
export async function GET() {
  try {
    return NextResponse.json(getBubbleMap(), {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    })
  } catch (e: any) {
    return NextResponse.json(
      { error: 'bubble-map engine error', detail: e?.message || 'unknown' },
      { status: 500, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    )
  }
}
