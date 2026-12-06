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
  const backtest = engine.getBacktest(symbol)
  if (!backtest) {
    return NextResponse.json({
      symbol,
      sampleCount: 0,
      history: [],
      stats: {
        longSignals: 0, longWins: 0, longWinRate: null,
        shortSignals: 0, shortWins: 0, shortWinRate: null,
        avgMoveLong: null, avgMoveShort: null,
      },
      message: 'No backtest history yet. Samples are collected every 5 minutes — check back after the engine has been running for at least 1 hour to see meaningful win-rate stats.',
    })
  }
  return NextResponse.json(backtest, {
    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
  })
}
