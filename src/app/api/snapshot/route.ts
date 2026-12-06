import { NextResponse } from 'next/server'
import { engine } from '@/lib/market-engine'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const snap = engine.getSnapshot()
    return NextResponse.json(snap, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    })
  } catch (e: any) {
    return NextResponse.json(
      { error: 'snapshot engine error', detail: e?.message || 'unknown' },
      { status: 500, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    )
  }
}
