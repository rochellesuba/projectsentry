import { NextResponse } from 'next/server'
import { engine } from '@/lib/market-engine'
import { getNewsService } from '@/lib/news-service'
import { getSocialService } from '@/lib/social-service'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  const e = engine as any
  return NextResponse.json({
    provider: e.provider,
    bootstrapDone: e.bootstrapDone,
    bootstrapError: e.bootstrapError,
    coinCount: e.order?.length ?? 0,
    lastTick: e.lastTick,
    lastSuccessfulTick: e.lastSuccessfulTick,
    newsItemCount: getNewsService().getNews(1000).length,
    socialItemCount: getSocialService().getItems(1000).length,
    productType: 'USDT-FUTURES',
    exchange: 'bitget',
    perpMetrics: {
      fundingRate: 'updated every 30s',
      openInterest: 'tracked per coin, OI change % vs 1h ago',
    },
  })
}
