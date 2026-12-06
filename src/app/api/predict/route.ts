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
    const prediction = engine.getPrediction(symbol)
    if (!prediction) {
      return NextResponse.json({ error: 'symbol not found or not enough candle history' }, { status: 404 })
    }
    return NextResponse.json(prediction, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    })
  } catch (e: any) {
    return NextResponse.json(
      { error: 'prediction engine error', detail: e?.message || 'unknown' },
      { status: 500, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    )
  }
}
