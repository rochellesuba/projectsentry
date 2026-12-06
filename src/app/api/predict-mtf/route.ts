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
    const prediction = engine.getMultiTimeframePrediction(symbol)
    if (!prediction || !prediction.timeframes || prediction.timeframes.length === 0) {
      // Return empty timeframes instead of 404 — the frontend will show a friendly message
      // and the data will populate once the MTF cache refreshes (every 60s)
      return NextResponse.json({
        symbol,
        timeframes: [],
        message: 'Multi-timeframe candles are still loading. Please wait a moment and the prediction data will appear.'
      }, {
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
      })
    }
    return NextResponse.json(prediction, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    })
  } catch (e: any) {
    return NextResponse.json(
      { symbol, timeframes: [], error: 'mtf engine error', detail: e?.message || 'unknown' },
      { status: 500, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    )
  }
}
