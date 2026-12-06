import { NextResponse } from 'next/server'
import { engine } from '@/lib/market-engine'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const symbol = (searchParams.get('symbol') || '').toUpperCase()
  if (!symbol) {
    return NextResponse.json({ error: 'symbol required' }, { status: 400 })
  }
  try {
    const detail = engine.getCoinDetail(symbol)
    if (!detail) {
      return NextResponse.json({ error: 'symbol not found' }, { status: 404 })
    }
    return NextResponse.json(detail, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    })
  } catch (e: any) {
    return NextResponse.json(
      { error: 'detail engine error', detail: e?.message || 'unknown' },
      { status: 500, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    )
  }
}
