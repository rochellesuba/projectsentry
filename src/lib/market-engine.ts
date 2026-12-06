// =============================================================================
// SentryPulse — Real-time Market Engine (Bitget Perpetual Futures)
// -----------------------------------------------------------------------------
// Real data from:
//   • Bitget REST API — historical 1m candles (USDT-FUTURES perpetuals)
//   • Bitget WebSocket — live 1m kline updates with snapshot
//   • Bitget tickers — funding rate + open interest (perp-specific signals)
//   • CoinGecko REST — coin universe (large + meme + small tiers)
//
// Computes on real perp candle data:
//   • EMA 100 + EMA 200
//   • IFVG (Inefficiency Fair Value Gap) detection
//   • Supply / Demand zones
//   • Volume spike (1m vs 20-period avg)
//   • Funding rate squeeze signal (extreme funding = potential reversal)
//   • Open interest build-up signal (rising OI + price = strong trend)
// =============================================================================

import type {
  Candle,
  CoinDetail,
  CoinRow,
  BreakoutRow,
  SentimentItem,
  SentimentByCoin,
  Snapshot,
  Zone,
  IfvgZone,
} from './market-types'
import { getNewsService } from './news-service'
import { getSocialService } from './social-service'

// -----------------------------------------------------------------------------
// Fallback universe (3 tiers, all verified on Bitget USDT-FUTURES)
// -----------------------------------------------------------------------------
const FALLBACK_UNIVERSE: Array<{ symbol: string; name: string; binanceSymbol: string; change24h: number; tier: 'large' | 'meme' | 'small' }> = [
  // Tier 1 — large caps
  { symbol: 'BTC',  name: 'Bitcoin',      binanceSymbol: 'BTCUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'ETH',  name: 'Ethereum',     binanceSymbol: 'ETHUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'BNB',  name: 'BNB',          binanceSymbol: 'BNBUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'SOL',  name: 'Solana',       binanceSymbol: 'SOLUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'XRP',  name: 'Ripple',       binanceSymbol: 'XRPUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'ADA',  name: 'Cardano',      binanceSymbol: 'ADAUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'AVAX', name: 'Avalanche',    binanceSymbol: 'AVAXUSDT', change24h: 0, tier: 'large' },
  { symbol: 'DOGE', name: 'Dogecoin',     binanceSymbol: 'DOGEUSDT', change24h: 0, tier: 'large' },
  { symbol: 'TRX',  name: 'TRON',         binanceSymbol: 'TRXUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'LINK', name: 'Chainlink',    binanceSymbol: 'LINKUSDT', change24h: 0, tier: 'large' },
  { symbol: 'DOT',  name: 'Polkadot',     binanceSymbol: 'DOTUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'LTC',  name: 'Litecoin',     binanceSymbol: 'LTCUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'BCH',  name: 'Bitcoin Cash', binanceSymbol: 'BCHUSDT',  change24h: 0, tier: 'large' },
  { symbol: 'NEAR', name: 'Near',         binanceSymbol: 'NEARUSDT', change24h: 0, tier: 'large' },
  { symbol: 'ATOM', name: 'Cosmos',       binanceSymbol: 'ATOMUSDT', change24h: 0, tier: 'large' },
  // Tier 2 — meme coins (verified on Bitget USDT-FUTURES)
  { symbol: 'PEPE',  name: 'Pepe',         binanceSymbol: 'PEPEUSDT',  change24h: 0, tier: 'meme' },
  { symbol: 'WIF',   name: 'dogwifhat',    binanceSymbol: 'WIFUSDT',   change24h: 0, tier: 'meme' },
  { symbol: 'FLOKI', name: 'FLOKI',        binanceSymbol: 'FLOKIUSDT', change24h: 0, tier: 'meme' },
  { symbol: 'TRUMP', name: 'Official Trump', binanceSymbol: 'TRUMPUSDT', change24h: 0, tier: 'meme' },
  { symbol: 'PNUT',  name: 'Peanut the Squirrel', binanceSymbol: 'PNUTUSDT', change24h: 0, tier: 'meme' },
  { symbol: 'MOODENG', name: 'Moo Deng',   binanceSymbol: 'MOODENGUSDT', change24h: 0, tier: 'meme' },
  { symbol: 'MEME',  name: 'Memecoin',     binanceSymbol: 'MEMEUSDT',  change24h: 0, tier: 'meme' },
  { symbol: 'ORDI',  name: 'ORDI',         binanceSymbol: 'ORDIUSDT',  change24h: 0, tier: 'meme' },
  { symbol: 'SHIB',  name: 'Shiba Inu',    binanceSymbol: 'SHIBUSDT',  change24h: 0, tier: 'meme' },
  { symbol: 'MELANIA', name: 'Melania Meme', binanceSymbol: 'MELANIAUSDT', change24h: 0, tier: 'meme' },
  // Tier 3 — trending + small caps (verified on Bitget USDT-FUTURES)
  { symbol: 'HYPE', name: 'Hyperliquid',  binanceSymbol: 'HYPEUSDT',  change24h: 0, tier: 'small' },
  { symbol: 'ENA',  name: 'Ethena',       binanceSymbol: 'ENAUSDT',   change24h: 0, tier: 'small' },
  { symbol: 'AERO', name: 'Aerodrome',    binanceSymbol: 'AEROUSDT',  change24h: 0, tier: 'small' },
  { symbol: 'PENGU', name: 'Pudgy Penguins', binanceSymbol: 'PENGUUSDT', change24h: 0, tier: 'small' },
  { symbol: 'ZRO',  name: 'LayerZero',    binanceSymbol: 'ZROUSDT',    change24h: 0, tier: 'small' },
  { symbol: 'INJ',  name: 'Injective',    binanceSymbol: 'INJUSDT',    change24h: 0, tier: 'small' },
  { symbol: 'ZEC',  name: 'Zcash',        binanceSymbol: 'ZECUSDT',    change24h: 0, tier: 'small' },
  { symbol: 'UNI',  name: 'Uniswap',      binanceSymbol: 'UNIUSDT',    change24h: 0, tier: 'small' },
  { symbol: 'ARB',  name: 'Arbitrum',     binanceSymbol: 'ARBUSDT',     change24h: 0, tier: 'small' },
  { symbol: 'MORPHO', name: 'Morpho',     binanceSymbol: 'MORPHOUSDT',  change24h: 0, tier: 'small' },
]

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------
const emaUpdate = (prev: number, price: number, period: number) => {
  const k = 2 / (period + 1)
  return price * k + prev * (1 - k)
}

const computeEmaSeries = (candles: Candle[], period: number): number[] => {
  if (candles.length === 0) return []
  const k = 2 / (period + 1)
  const out: number[] = []
  let prev = candles[0].c
  out.push(prev)
  for (let i = 1; i < candles.length; i++) {
    prev = candles[i].c * k + prev * (1 - k)
    out.push(prev)
  }
  return out
}

const detectIfvg = (candles: Candle[]) => {
  const bullish: IfvgZone[] = []
  const bearish: IfvgZone[] = []
  for (let i = 2; i < candles.length; i++) {
    const a = candles[i - 2]
    const c = candles[i]
    if (a.l > c.h) {
      const top = a.l
      const bottom = c.h
      const mitigated = candles.slice(i + 1).some((cd) => cd.l < bottom)
      bullish.push({ top, bottom, t: c.t, mitigated })
    }
    if (a.h < c.l) {
      const top = c.l
      const bottom = a.h
      const mitigated = candles.slice(i + 1).some((cd) => cd.h > top)
      bearish.push({ top, bottom, t: c.t, mitigated })
    }
  }
  const trim = (arr: IfvgZone[]) => {
    const unmit = arr.filter((x) => !x.mitigated).slice(-8)
    const mit = arr.filter((x) => x.mitigated).slice(-4)
    return [...unmit, ...mit].sort((a, b) => a.t - b.t)
  }
  return { bullish: trim(bullish), bearish: trim(bearish) }
}

const detectZones = (candles: Candle[]) => {
  const recent = candles.slice(-80)
  const highs: number[] = []
  const lows: number[] = []
  for (let i = 2; i < recent.length - 2; i++) {
    if (
      recent[i].h > recent[i - 1].h &&
      recent[i].h > recent[i - 2].h &&
      recent[i].h > recent[i + 1].h &&
      recent[i].h > recent[i + 2].h
    ) {
      highs.push(recent[i].h)
    }
    if (
      recent[i].l < recent[i - 1].l &&
      recent[i].l < recent[i - 2].l &&
      recent[i].l < recent[i + 1].l &&
      recent[i].l < recent[i + 2].l
    ) {
      lows.push(recent[i].l)
    }
  }
  if (highs.length === 0) {
    const top = Math.max(...recent.map((c) => c.h))
    highs.push(top)
  }
  if (lows.length === 0) {
    const bot = Math.min(...recent.map((c) => c.l))
    lows.push(bot)
  }
  const supplyZones: Zone[] = []
  {
    const sorted = [...highs].sort((a, b) => b - a).slice(0, 2)
    const top = Math.max(...sorted)
    const bottom = Math.min(...sorted)
    supplyZones.push({
      priceLow: bottom * 0.9985,
      priceHigh: top * 1.0015,
      strength: Math.min(100, 40 + sorted.length * 8),
    })
  }
  const demandZones: Zone[] = []
  {
    const sorted = [...lows].sort((a, b) => a - b).slice(0, 2)
    const top = Math.max(...sorted)
    const bottom = Math.min(...sorted)
    demandZones.push({
      priceLow: bottom * 0.9985,
      priceHigh: top * 1.0015,
      strength: Math.min(100, 40 + sorted.length * 8),
    })
  }
  return { supplyZones, demandZones }
}

const computeVolumeSpike = (candles: Candle[]): { ratio: number; avg: number; now: number } => {
  if (candles.length < 2) return { ratio: 1, avg: 0, now: 0 }
  const now = candles[candles.length - 1].v
  const lookback = candles.slice(-21, -1)
  if (lookback.length === 0) return { ratio: 1, avg: now, now }
  const avg = lookback.reduce((sum, c) => sum + c.v, 0) / lookback.length
  if (avg <= 0) return { ratio: 1, avg: now, now }
  return { ratio: now / avg, avg, now }
}

type RealCoin = {
  symbol: string
  name: string
  binanceSymbol: string
  tier: 'large' | 'meme' | 'small'
  price: number
  change24h: number
  candles: Candle[]
  ema100: number
  ema200: number
  ema100Prev: number
  ema200Prev: number
  recentHigh: number
  recentLow: number
  supplyZones: Zone[]
  demandZones: Zone[]
  ifvg: { bullish: IfvgZone[]; bearish: IfvgZone[] }
  breakoutScore: number
  breakoutDir: 'long' | 'short' | 'neutral'
  lastTick: number
  volumeSpike: number
  volumeAvg: number
  volumeNow: number
  fundingRate: number
  openInterest: number
  oiHistory: number[]
  oiChangePct: number
}

const computeBreakoutScore = (coin: RealCoin, sentimentBias: number): number => {
  let score = 0
  const { price, ema100, ema200 } = coin
  if (price > ema100 && ema100 > ema200) score += 28
  else if (price < ema100 && ema100 < ema200) score -= 28
  else if (price > ema100) score += 12
  else score -= 12

  const emaSlope = coin.ema100 - coin.ema100Prev
  score += Math.max(-15, Math.min(15, emaSlope / (price * 0.001) * 5))

  const distHigh = (coin.recentHigh - price) / price
  const distLow = (price - coin.recentLow) / price
  if (distHigh < 0.012) score += 18
  if (distLow < 0.012) score -= 18
  if (distHigh > 0.05) score -= 6
  if (distLow > 0.05) score += 6

  const bullIfvg = coin.ifvg.bullish.filter((z) => !z.mitigated).length
  const bearIfvg = coin.ifvg.bearish.filter((z) => !z.mitigated).length
  score += Math.min(15, bullIfvg * 5)
  score -= Math.min(15, bearIfvg * 5)

  const nearestSupply = coin.supplyZones[0]
  const nearestDemand = coin.demandZones[0]
  if (nearestDemand && price < nearestDemand.priceHigh * 1.005 && price > nearestDemand.priceLow) score += 10
  if (nearestSupply && price > nearestSupply.priceLow * 0.995 && price < nearestSupply.priceHigh) score -= 10

  score += sentimentBias * 25

  if (coin.volumeSpike > 5) score += 18
  else if (coin.volumeSpike > 2.5) score += 10
  else if (coin.volumeSpike > 1.5) score += 4

  const fr = coin.fundingRate || 0
  if (fr > 0.0005) score -= 8
  else if (fr > 0.0002) score -= 3
  else if (fr < -0.0005) score += 8
  else if (fr < -0.0002) score += 3

  const oiChange = coin.oiChangePct || 0
  if (oiChange > 10) score += price >= ema100 ? 6 : -6
  else if (oiChange < -10) score += price >= ema100 ? -4 : 4

  if (coin.candles.length > 2) {
    const last = coin.candles[coin.candles.length - 1]
    const vol = (last.h - last.l) / last.c
    score *= 1 - Math.min(0.4, vol * 8)
  }

  return Math.max(-100, Math.min(100, score))
}

// -----------------------------------------------------------------------------
// Engine
// -----------------------------------------------------------------------------
class RealMarketEngine {
  private coins: Map<string, RealCoin> = new Map()
  private order: string[] = []
  private ws: WebSocket | null = null
  private wsReconnectTimer: NodeJS.Timeout | null = null
  private zoneRecomputeTimer: NodeJS.Timeout | null = null
  private scoreRecomputeTimer: NodeJS.Timeout | null = null
  private watchdogTimer: NodeJS.Timeout | null = null
  private trendingTimer: NodeJS.Timeout | null = null
  private perpMetricsTimer: NodeJS.Timeout | null = null
  private backtestTimer: NodeJS.Timeout | null = null
  private mtfTimer: NodeJS.Timeout | null = null
  private mtfCache: Map<string, Map<string, { candles: Candle[]; ts: number }>> = new Map()
  private backtestHistory: Map<string, Array<{ ts: number; price: number; score: number; dir: 'long' | 'short' | 'neutral' }>> = new Map()
  private bootstrapDone: boolean = false
  private bootstrapError: string | null = null
  public lastTick: number = 0
  public provider: 'bitget' = 'bitget'
  private lastSuccessfulTick = 0

  constructor() {
    this.bootstrap().catch((e) => {
      this.bootstrapError = String(e?.message || e)
      console.error('[SentryPulse] bootstrap error:', this.bootstrapError)
    })
  }

  dispose() {
    if (this.wsReconnectTimer) clearTimeout(this.wsReconnectTimer)
    if (this.zoneRecomputeTimer) clearInterval(this.zoneRecomputeTimer)
    if (this.scoreRecomputeTimer) clearInterval(this.scoreRecomputeTimer)
    if (this.watchdogTimer) clearInterval(this.watchdogTimer)
    if (this.trendingTimer) clearInterval(this.trendingTimer)
    if (this.perpMetricsTimer) clearInterval(this.perpMetricsTimer)
    if (this.backtestTimer) clearInterval(this.backtestTimer)
    if (this.mtfTimer) clearInterval(this.mtfTimer)
    if (this.ws) {
      try { this.ws.close() } catch { /* ignore */ }
      this.ws = null
    }
  }

  private async bootstrap() {
    let universe: Array<{ symbol: string; name: string; binanceSymbol: string; change24h: number; tier: 'large' | 'meme' | 'small' }> = []
    try {
      universe = await this.fetchCoinGeckoUniverse()
    } catch (e) {
      console.warn('[SentryPulse] CoinGecko unreachable, using hardcoded fallback universe')
      universe = FALLBACK_UNIVERSE
    }
    if (universe.length === 0) {
      universe = FALLBACK_UNIVERSE
    }
    const byTier = { large: universe.filter(u => u.tier === 'large').length, meme: universe.filter(u => u.tier === 'meme').length, small: universe.filter(u => u.tier === 'small').length }
    console.log(`[SentryPulse] universe: ${universe.length} coins (large=${byTier.large} meme=${byTier.meme} small=${byTier.small})`)

    const batchSize = 5
    const failedSymbols: string[] = []
    for (let i = 0; i < universe.length; i += batchSize) {
      const batch = universe.slice(i, i + batchSize)
      await Promise.all(batch.map(async (u) => {
        try {
          const candles = await this.fetchBitgetHistory(u.binanceSymbol)
          if (candles.length < 50) {
            failedSymbols.push(u.symbol)
            return
          }
          const ema100Series = computeEmaSeries(candles, 100)
          const ema200Series = computeEmaSeries(candles, 200)
          const coin: RealCoin = {
            symbol: u.symbol,
            name: u.name,
            binanceSymbol: u.binanceSymbol,
            tier: u.tier,
            price: candles[candles.length - 1].c,
            change24h: u.change24h,
            candles,
            ema100: ema100Series[ema100Series.length - 1],
            ema200: ema200Series[ema200Series.length - 1],
            ema100Prev: ema100Series[ema100Series.length - 2] ?? ema100Series[ema100Series.length - 1],
            ema200Prev: ema200Series[ema200Series.length - 2] ?? ema200Series[ema200Series.length - 1],
            recentHigh: Math.max(...candles.slice(-50).map((c) => c.h)),
            recentLow: Math.min(...candles.slice(-50).map((c) => c.l)),
            supplyZones: [],
            demandZones: [],
            ifvg: { bullish: [], bearish: [] },
            breakoutScore: 0,
            breakoutDir: 'neutral',
            lastTick: Date.now(),
            volumeSpike: 1,
            volumeAvg: 0,
            volumeNow: 0,
            fundingRate: 0,
            openInterest: 0,
            oiHistory: [],
            oiChangePct: 0,
          }
          const zones = detectZones(coin.candles)
          coin.supplyZones = zones.supplyZones
          coin.demandZones = zones.demandZones
          coin.ifvg = detectIfvg(coin.candles)
          const vs = computeVolumeSpike(coin.candles)
          coin.volumeSpike = vs.ratio
          coin.volumeAvg = vs.avg
          coin.volumeNow = vs.now
          this.coins.set(u.symbol, coin)
          this.order.push(u.symbol)
        } catch (e: any) {
          console.warn(`[SentryPulse] failed to bootstrap ${u.symbol}:`, e?.message || e)
          failedSymbols.push(u.symbol)
        }
      }))
    }
    if (failedSymbols.length > 0) {
      console.warn(`[SentryPulse] skipped ${failedSymbols.length} coins (no Bitget perp history): ${failedSymbols.join(', ')}`)
    }
    if (this.order.length === 0) {
      throw new Error('No coins bootstrapped — Bitget REST likely rate-limited')
    }

    for (const sym of this.order) {
      const coin = this.coins.get(sym)!
      if (coin.change24h === 0 && coin.candles.length >= 2) {
        const recent = coin.candles.slice(-Math.min(coin.candles.length, 1440))
        const first = recent[0].c
        const last = recent[recent.length - 1].c
        if (first > 0) {
          coin.change24h = ((last - first) / first) * 100
        }
      }
    }

    for (const sym of this.order) {
      const coin = this.coins.get(sym)!
      const bias = Math.max(-1, Math.min(1, getNewsService().getCoinBias(sym) + getSocialService().getCoinBias(sym)))
      coin.breakoutScore = computeBreakoutScore(coin, bias)
      coin.breakoutDir =
        coin.breakoutScore > 35 ? 'long' : coin.breakoutScore < -35 ? 'short' : 'neutral'
    }

    await this.refreshPerpMetrics()
    this.connectBitgetWebSocket()

    this.zoneRecomputeTimer = setInterval(() => this.recomputeZones(), 10_000)
    this.scoreRecomputeTimer = setInterval(() => this.recomputeScores(), 2_000)
    this.perpMetricsTimer = setInterval(() => this.refreshPerpMetrics().catch(() => {}), 30_000)
    this.backtestTimer = setInterval(() => this.sampleBacktest(), 5 * 60 * 1000)
    setTimeout(() => this.sampleBacktest(), 30_000)
    this.trendingTimer = setInterval(() => this.refreshTrending().catch((e) =>
      console.warn('[SentryPulse] trending refresh failed:', e?.message || e)
    ), 60 * 60 * 1000)
    setTimeout(() => this.refreshTrending().catch(() => {}), 30_000)

    this.mtfTimer = setInterval(() => {
      if (typeof this.refreshMultiTimeframe === 'function') {
        this.refreshMultiTimeframe().catch(() => {})
      }
    }, 60_000)
    setTimeout(() => {
      if (typeof this.refreshMultiTimeframe === 'function') {
        this.refreshMultiTimeframe().catch(() => {})
      }
    }, 15_000)

    this.bootstrapDone = true
    console.log(`[SentryPulse] bootstrapped ${this.order.length} coins, streaming live from Bitget perp futures`)
  }

  private async fetchBitgetHistory(symbol: string): Promise<Candle[]> {
    const url = `https://api.bitget.com/api/v2/mix/market/candles?symbol=${symbol}&productType=USDT-FUTURES&granularity=1m&limit=1000`
    const res = await fetch(url, {
      cache: 'no-store',
      headers: {
        accept: 'application/json',
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`Bitget ${symbol} HTTP ${res.status}`)
    const json = (await res.json()) as { code: string; msg: string; data: string[][] }
    if (json.code !== '00000') throw new Error(`Bitget ${symbol} code ${json.code}: ${json.msg}`)
    const raw = (json.data || []).slice().reverse()
    return raw.map((k) => ({
      t: Number(k[0]), o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]), v: Number(k[5]),
    }))
  }

  private static MTF_GRANULARITIES = [
    { key: '5m', label: '5 min', granularity: '5m', candleMs: 5 * 60_000, projectCount: 5 },
    { key: '15m', label: '15 min', granularity: '15m', candleMs: 15 * 60_000, projectCount: 4 },
    { key: '1H', label: '1 hour', granularity: '1H', candleMs: 60 * 60_000, projectCount: 4 },
    { key: '4H', label: '4 hour', granularity: '4H', candleMs: 4 * 60 * 60_000, projectCount: 3 },
    { key: '1D', label: '1 day', granularity: '1Dutc', candleMs: 24 * 60 * 60_000, projectCount: 3 },
  ]

  private async refreshMultiTimeframe() {
    for (const tf of RealMarketEngine.MTF_GRANULARITIES) {
      const batchSize = 5
      for (let i = 0; i < this.order.length; i += batchSize) {
        const batch = this.order.slice(i, i + batchSize)
        await Promise.all(batch.map(async (sym) => {
          const coin = this.coins.get(sym)
          if (!coin) return
          try {
            const url = `https://api.bitget.com/api/v2/mix/market/candles?symbol=${coin.binanceSymbol}&productType=USDT-FUTURES&granularity=${tf.granularity}&limit=200`
            const res = await fetch(url, {
              cache: 'no-store',
              headers: {
                accept: 'application/json',
                'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              },
              signal: AbortSignal.timeout(8000),
            })
            if (!res.ok) return
            const json = (await res.json()) as { code: string; data: string[][] }
            if (json.code !== '00000' || !json.data) return
            const candles: Candle[] = json.data.slice().reverse().map((k) => ({
              t: Number(k[0]), o: Number(k[1]), h: Number(k[2]), l: Number(k[3]), c: Number(k[4]), v: Number(k[5]),
            }))
            if (candles.length < 10) return
            if (!this.mtfCache.has(sym)) this.mtfCache.set(sym, new Map())
            this.mtfCache.get(sym)!.set(tf.key, { candles, ts: Date.now() })
          } catch {
            // skip
          }
        }))
      }
    }
  }

  private getMTFCandles(symbol: string, tfKey: string): Candle[] | null {
    const tfCache = this.mtfCache.get(symbol)
    if (!tfCache) return null
    const entry = tfCache.get(tfKey)
    if (!entry) return null
    if (Date.now() - entry.ts > 90_000) return null
    return entry.candles
  }

  private async refreshPerpMetrics() {
    if (this.order.length === 0) return
    try {
      const res = await fetch('https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES', {
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) return
      const json = (await res.json()) as { code: string; data: Array<any> }
      if (json.code !== '00000') return
      const tickerMap = new Map<string, any>()
      for (const t of json.data || []) {
        tickerMap.set(t.symbol, t)
      }
      const now = Date.now()
      for (const sym of this.order) {
        const coin = this.coins.get(sym)
        if (!coin) continue
        const t = tickerMap.get(coin.binanceSymbol)
        if (!t) continue
        const fundingRate = Number(t.fundingRate) || 0
        const oi = Number(t.holdingAmount) || 0
        coin.fundingRate = fundingRate
        coin.openInterest = oi
        coin.oiHistory.push(oi)
        if (coin.oiHistory.length > 120) coin.oiHistory.shift()
        if (coin.oiHistory.length >= 60) {
          const old = coin.oiHistory[0]
          if (old > 0) {
            coin.oiChangePct = ((oi - old) / old) * 100
          }
        } else if (coin.oiHistory.length >= 2) {
          const old = coin.oiHistory[0]
          if (old > 0) {
            coin.oiChangePct = ((oi - old) / old) * 100
          }
        }
        if (t.change24h) {
          coin.change24h = Number(t.change24h) * 100
        }
      }
    } catch (e) {
      // silent — will retry next cycle
    }
  }

  private async refreshTrending() {
    if (this.order.length >= 50) return
    try {
      const res = await fetch('https://api.coingecko.com/api/v3/search/trending', {
        headers: { accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) return
      const data = (await res.json()) as { coins: Array<{ item: { id: string; symbol: string; name: string; market_cap_rank: number } }> }
      const trending = data.coins || []
      const newCandidates: Array<{ symbol: string; name: string; binanceSymbol: string; tier: 'large' | 'meme' | 'small' }> = []
      for (const c of trending) {
        const sym = c.item?.symbol?.toUpperCase()
        if (!sym) continue
        if (this.coins.has(sym)) continue
        if (newCandidates.some((n) => n.symbol === sym)) continue
        if (['USDT', 'USDC', 'DAI', 'TUSD', 'BUSD', 'FDUSD', 'USDP', 'USDD', 'USDS', 'PYUSD', 'USDE'].includes(sym)) continue
        const rank = c.item?.market_cap_rank || 999
        newCandidates.push({
          symbol: sym,
          name: c.item?.name || sym,
          binanceSymbol: `${sym}USDT`,
          tier: rank <= 50 ? 'large' : rank <= 200 ? 'small' : 'meme',
        })
        if (this.order.length + newCandidates.length >= 50) break
      }
      if (newCandidates.length === 0) return
      console.log(`[SentryPulse] trending refresh: trying ${newCandidates.length} new coins: ${newCandidates.map(c => c.symbol).join(', ')}`)
      const added: string[] = []
      for (const u of newCandidates) {
        if (this.order.length >= 50) break
        try {
          const candles = await this.fetchBitgetHistory(u.binanceSymbol)
          if (candles.length < 50) continue
          const ema100Series = computeEmaSeries(candles, 100)
          const ema200Series = computeEmaSeries(candles, 200)
          const coin: RealCoin = {
            symbol: u.symbol,
            name: u.name,
            binanceSymbol: u.binanceSymbol,
            tier: u.tier,
            price: candles[candles.length - 1].c,
            change24h: 0,
            candles,
            ema100: ema100Series[ema100Series.length - 1],
            ema200: ema200Series[ema200Series.length - 1],
            ema100Prev: ema100Series[ema100Series.length - 2] ?? ema100Series[ema100Series.length - 1],
            ema200Prev: ema200Series[ema200Series.length - 2] ?? ema200Series[ema200Series.length - 1],
            recentHigh: Math.max(...candles.slice(-50).map((c) => c.h)),
            recentLow: Math.min(...candles.slice(-50).map((c) => c.l)),
            supplyZones: [],
            demandZones: [],
            ifvg: { bullish: [], bearish: [] },
            breakoutScore: 0,
            breakoutDir: 'neutral',
            lastTick: Date.now(),
            volumeSpike: 1,
            volumeAvg: 0,
            volumeNow: 0,
            fundingRate: 0,
            openInterest: 0,
            oiHistory: [],
            oiChangePct: 0,
          }
          const zones = detectZones(coin.candles)
          coin.supplyZones = zones.supplyZones
          coin.demandZones = zones.demandZones
          coin.ifvg = detectIfvg(coin.candles)
          const vs = computeVolumeSpike(coin.candles)
          coin.volumeSpike = vs.ratio
          coin.volumeAvg = vs.avg
          coin.volumeNow = vs.now
          if (coin.candles.length >= 2) {
            const recent = coin.candles.slice(-Math.min(coin.candles.length, 1440))
            coin.change24h = ((coin.price - recent[0].c) / recent[0].c) * 100
          }
          const bias = Math.max(-1, Math.min(1, getNewsService().getCoinBias(coin.symbol) + getSocialService().getCoinBias(coin.symbol)))
          coin.breakoutScore = computeBreakoutScore(coin, bias)
          coin.breakoutDir = coin.breakoutScore > 35 ? 'long' : coin.breakoutScore < -35 ? 'short' : 'neutral'
          this.coins.set(coin.symbol, coin)
          this.order.push(coin.symbol)
          added.push(coin.symbol)
        } catch (e) {
          // skip
        }
      }
      if (added.length > 0) {
        console.log(`[SentryPulse] trending refresh: added ${added.length} new coins: ${added.join(', ')} (total: ${this.order.length})`)
        this.connectBitgetWebSocket()
      }
    } catch (e) {
      console.warn('[SentryPulse] trending fetch failed:', (e as Error)?.message)
    }
  }

  private async fetchCoinGeckoUniverse(): Promise<Array<{ symbol: string; name: string; binanceSymbol: string; change24h: number; tier: 'large' | 'meme' | 'small' }>> {
    const STABLECOINS = ['USDT', 'USDC', 'DAI', 'TUSD', 'BUSD', 'FDUSD', 'USDP', 'USDD', 'USDS', 'PYUSD', 'USDE']
    const isStable = (sym: string) => STABLECOINS.includes(sym.toUpperCase())

    const fetchWithRetry = async (url: string, attempt = 0): Promise<any[]> => {
      try {
        const res = await fetch(url, {
          headers: { accept: 'application/json' },
          cache: 'no-store',
          signal: AbortSignal.timeout(8000),
        })
        if (res.status === 429) {
          if (attempt >= 2) throw new Error(`CoinGecko 429 after ${attempt + 1} attempts`)
          console.warn(`[SentryPulse] CoinGecko 429, retry in 5s (attempt ${attempt + 1}/3)`)
          await new Promise((r) => setTimeout(r, 5000))
          return fetchWithRetry(url, attempt + 1)
        }
        if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`)
        return await res.json()
      } catch (e) {
        if (attempt >= 2) throw e
        console.warn(`[SentryPulse] CoinGecko attempt ${attempt + 1} failed:`, (e as Error)?.message)
        await new Promise((r) => setTimeout(r, 3000))
        return fetchWithRetry(url, attempt + 1)
      }
    }

    const [largeRaw, memeRaw] = await Promise.all([
      fetchWithRetry(
        'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=false&price_change_percentage=24h'
      ).catch((e) => {
        console.warn('[SentryPulse] large caps fetch failed:', (e as Error)?.message)
        return [] as any[]
      }),
      fetchWithRetry(
        'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=meme-token&order=market_cap_desc&per_page=30&page=1&sparkline=false&price_change_percentage=24h'
      ).catch((e) => {
        console.warn('[SentryPulse] meme tokens fetch failed:', (e as Error)?.message)
        return [] as any[]
      }),
    ])

    const seen = new Set<string>()
    const out: Array<{ symbol: string; name: string; binanceSymbol: string; change24h: number; tier: 'large' | 'meme' | 'small' }> = []

    for (const c of largeRaw) {
      if (!c?.symbol || !c?.current_price || c.current_price <= 0) continue
      const sym = c.symbol.toUpperCase()
      if (isStable(sym)) continue
      if (seen.has(sym)) continue
      seen.add(sym)
      out.push({
        symbol: sym,
        name: c.name,
        binanceSymbol: `${sym}USDT`,
        change24h: c.price_change_percentage_24h ?? 0,
        tier: 'large',
      })
      if (out.filter(o => o.tier === 'large').length >= 15) break
    }

    for (const c of memeRaw) {
      if (!c?.symbol || !c?.current_price || c.current_price <= 0) continue
      const sym = c.symbol.toUpperCase()
      if (isStable(sym)) continue
      if (seen.has(sym)) continue
      seen.add(sym)
      out.push({
        symbol: sym,
        name: c.name,
        binanceSymbol: `${sym}USDT`,
        change24h: c.price_change_percentage_24h ?? 0,
        tier: 'meme',
      })
      if (out.filter(o => o.tier === 'meme').length >= 15) break
    }

    const smallCaps = [
      { symbol: 'HYPE',  name: 'Hyperliquid' },
      { symbol: 'ENA',   name: 'Ethena' },
      { symbol: 'AERO',  name: 'Aerodrome' },
      { symbol: 'PENGU', name: 'Pudgy Penguins' },
      { symbol: 'ZRO',   name: 'LayerZero' },
      { symbol: 'INJ',   name: 'Injective' },
      { symbol: 'ZEC',   name: 'Zcash' },
      { symbol: 'UNI',   name: 'Uniswap' },
      { symbol: 'ARB',   name: 'Arbitrum' },
      { symbol: 'MORPHO', name: 'Morpho' },
    ]
    for (const sc of smallCaps) {
      if (seen.has(sc.symbol)) continue
      seen.add(sc.symbol)
      out.push({
        symbol: sc.symbol,
        name: sc.name,
        binanceSymbol: `${sc.symbol}USDT`,
        change24h: 0,
        tier: 'small',
      })
    }

    if (out.length === 0) throw new Error('CoinGecko returned no coins for any tier')
    if (largeRaw.length === 0 || memeRaw.length === 0) {
      console.warn(`[SentryPulse] CoinGecko tier incomplete (large=${largeRaw.length}, meme=${memeRaw.length}) → using FALLBACK_UNIVERSE`)
      return FALLBACK_UNIVERSE
    }
    return out
  }

  private connectBitgetWebSocket() {
    if (this.ws) {
      try { this.ws.close() } catch { /* ignore */ }
    }
    console.log(`[SentryPulse] [bitget] opening WS to ${this.order.length} USDT-FUTURES streams`)
    const ws = new WebSocket('wss://ws.bitget.com/v2/ws/public')
    this.ws = ws
    this.provider = 'bitget'

    ws.addEventListener('open', () => {
      console.log('[SentryPulse] [bitget] WS connected — subscribing to candle1m')
      const args = this.order.map((sym) => {
        const coin = this.coins.get(sym)!
        return { instType: 'USDT-FUTURES', channel: 'candle1m', instId: coin.binanceSymbol }
      })
      const batches = []
      for (let i = 0; i < args.length; i += 50) {
        batches.push(args.slice(i, i + 50))
      }
      for (const batch of batches) {
        ws.send(JSON.stringify({ op: 'subscribe', args: batch }))
      }
    })

    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(ev.data as string)
        if (!msg?.data || !Array.isArray(msg.data) || !msg.arg?.instId) return
        const instId = msg.arg.instId
        const coin = this.coins.get(this.order.find((s) => this.coins.get(s)?.binanceSymbol === instId) || '')
        if (!coin) return

        if (msg.action === 'snapshot') {
          const snapCandles: Candle[] = msg.data.map((k: string[]) => ({
            t: Number(k[0]),
            o: Number(k[1]),
            h: Number(k[2]),
            l: Number(k[3]),
            c: Number(k[4]),
            v: Number(k[5]),
          })).reverse()
          if (snapCandles.length > 0) {
            coin.candles = snapCandles.slice(-260)
            const ema100Series = computeEmaSeries(coin.candles, 100)
            const ema200Series = computeEmaSeries(coin.candles, 200)
            coin.ema100 = ema100Series[ema100Series.length - 1]
            coin.ema200 = ema200Series[ema200Series.length - 1]
            coin.ema100Prev = ema100Series[ema100Series.length - 2] ?? coin.ema100
            coin.ema200Prev = ema200Series[ema200Series.length - 2] ?? coin.ema200
            const recentSlice = coin.candles.slice(-50)
            coin.recentHigh = Math.max(...recentSlice.map((c) => c.h))
            coin.recentLow = Math.min(...recentSlice.map((c) => c.l))
            coin.price = coin.candles[coin.candles.length - 1].c
          }
        } else if (msg.action === 'update') {
          for (const k of msg.data) {
            this.onBitgetKlineTick(coin, {
              t: Number(k[0]),
              o: Number(k[1]),
              h: Number(k[2]),
              l: Number(k[3]),
              c: Number(k[4]),
              v: Number(k[5]),
            })
          }
        }
        this.lastSuccessfulTick = Date.now()
      } catch (e) {
        // swallow malformed messages
      }
    })

    ws.addEventListener('close', () => {
      console.log('[SentryPulse] [bitget] WS closed — reconnecting in 3s')
      this.ws = null
      this.wsReconnectTimer = setTimeout(() => this.connectBitgetWebSocket(), 3000)
    })

    ws.addEventListener('error', (e) => {
      console.warn('[SentryPulse] [bitget] WS error:', (e as ErrorEvent)?.message || e)
      try { ws.close() } catch { /* ignore */ }
    })

    if (this.watchdogTimer) clearInterval(this.watchdogTimer)
    this.watchdogTimer = setInterval(() => {
      const age = Date.now() - this.lastSuccessfulTick
      if (this.lastSuccessfulTick > 0 && age > 30000) {
        console.warn(`[SentryPulse] No Bitget ticks for ${age}ms — reconnecting`)
        try { ws.close() } catch { /* ignore */ }
      }
    }, 10_000)
  }

  private onBitgetKlineTick(coin: RealCoin, tick: { t: number; o: number; h: number; l: number; c: number; v: number }) {
    const last = coin.candles[coin.candles.length - 1]
    if (last && last.t === tick.t) {
      coin.candles[coin.candles.length - 1] = {
        t: tick.t,
        o: tick.o,
        h: Math.max(last.h, tick.h),
        l: Math.min(last.l, tick.l),
        c: tick.c,
        v: tick.v,
      }
    } else if (last && tick.t > last.t) {
      coin.candles.push({
        t: tick.t,
        o: tick.o,
        h: tick.h,
        l: tick.l,
        c: tick.c,
        v: tick.v,
      })
      if (coin.candles.length > 260) coin.candles.shift()
      coin.ema100Prev = coin.ema100
      coin.ema200Prev = coin.ema200
      coin.ema100 = emaUpdate(coin.ema100, tick.c, 100)
      coin.ema200 = emaUpdate(coin.ema200, tick.c, 200)
    } else {
      return
    }

    coin.price = tick.c
    coin.lastTick = Date.now()
    const recentSlice = coin.candles.slice(-50)
    coin.recentHigh = Math.max(...recentSlice.map((c) => c.h))
    coin.recentLow = Math.min(...recentSlice.map((c) => c.l))
    if (coin.candles.length >= 2) {
      const recent = coin.candles.slice(-Math.min(coin.candles.length, 1440))
      const first = recent[0].c
      if (first > 0) {
        if (coin.change24h === 0) {
          coin.change24h = ((coin.price - first) / first) * 100
        }
      }
    }
    const vs = computeVolumeSpike(coin.candles)
    coin.volumeSpike = vs.ratio
    coin.volumeAvg = vs.avg
    coin.volumeNow = vs.now
    this.lastTick = Date.now()
  }

  private recomputeZones() {
    for (const sym of this.order) {
      const coin = this.coins.get(sym)
      if (!coin) continue
      const zones = detectZones(coin.candles)
      coin.supplyZones = zones.supplyZones
      coin.demandZones = zones.demandZones
      coin.ifvg = detectIfvg(coin.candles)
    }
  }

  private recomputeScores() {
    const news = getNewsService()
    const social = getSocialService()
    for (const sym of this.order) {
      const coin = this.coins.get(sym)
      if (!coin) continue
      const bias = Math.max(-1, Math.min(1, news.getCoinBias(sym) + social.getCoinBias(sym)))
      coin.breakoutScore = computeBreakoutScore(coin, bias)
      coin.breakoutDir =
        coin.breakoutScore > 35 ? 'long' : coin.breakoutScore < -35 ? 'short' : 'neutral'
    }
  }

  getSnapshot(): Snapshot {
    const coins: CoinRow[] = []
    for (const sym of this.order) {
      const c = this.coins.get(sym)
      if (!c) continue
      coins.push({
        symbol: c.symbol,
        name: c.name,
        price: c.price,
        change24h: c.change24h,
        ema100: c.ema100,
        ema200: c.ema200,
        ema100Above: c.price > c.ema100,
        ema200Above: c.price > c.ema200,
        emaAligned:
          c.price > c.ema100 && c.ema100 > c.ema200
            ? 'bull'
            : c.price < c.ema100 && c.ema100 < c.ema200
            ? 'bear'
            : 'mixed',
        recentHigh: c.recentHigh,
        recentLow: c.recentLow,
        distHigh: (c.recentHigh - c.price) / c.price,
        distLow: (c.price - c.recentLow) / c.price,
        breakoutScore: c.breakoutScore,
        breakoutDir: c.breakoutDir,
        volatility: 0,
        supplyZones: c.supplyZones,
        demandZones: c.demandZones,
        unmitBullIfvg: c.ifvg.bullish.filter((z) => !z.mitigated).length,
        unmitBearIfvg: c.ifvg.bearish.filter((z) => !z.mitigated).length,
        spark: c.candles.slice(-30).map((cd) => cd.c),
        tier: c.tier,
        volumeSpike: c.volumeSpike,
        volumeAvg: c.volumeAvg,
        volumeNow: c.volumeNow,
        fundingRate: c.fundingRate,
        openInterest: c.openInterest,
        oiChangePct: c.oiChangePct,
      })
    }

    const ranked = [...coins].sort((a, b) => b.breakoutScore - a.breakoutScore)
    const toRow = (c: CoinRow): BreakoutRow => ({
      symbol: c.symbol,
      name: c.name,
      price: c.price,
      score: c.breakoutScore,
      dir: c.breakoutDir,
      change24h: c.change24h,
      ema100: c.ema100,
      ema200: c.ema200,
      recentHigh: c.recentHigh,
      recentLow: c.recentLow,
      distHigh: c.distHigh,
      distLow: c.distLow,
      unmitBullIfvg: c.unmitBullIfvg,
      unmitBearIfvg: c.unmitBearIfvg,
      tier: c.tier,
      volumeSpike: c.volumeSpike,
      fundingRate: c.fundingRate,
      openInterest: c.openInterest,
      oiChangePct: c.oiChangePct,
    })

    const longByTier = (tier: 'large' | 'meme' | 'small') =>
      ranked.filter((c) => c.tier === tier).slice(0, 4)
    const shortByTier = (tier: 'large' | 'meme' | 'small') =>
      ranked.filter((c) => c.tier === tier).slice(-4).reverse()

    const longDedupe = new Set<string>()
    const breakoutLong: BreakoutRow[] = []
    for (const c of ranked.slice(0, 8)) {
      if (longDedupe.has(c.symbol)) continue
      longDedupe.add(c.symbol)
      breakoutLong.push(toRow(c))
    }
    for (const tier of ['large', 'meme', 'small'] as const) {
      for (const c of longByTier(tier)) {
        if (longDedupe.has(c.symbol)) continue
        longDedupe.add(c.symbol)
        breakoutLong.push(toRow(c))
      }
    }

    const shortDedupe = new Set<string>()
    const breakoutShort: BreakoutRow[] = []
    for (const c of ranked.slice(-8).reverse()) {
      if (shortDedupe.has(c.symbol)) continue
      shortDedupe.add(c.symbol)
      breakoutShort.push(toRow(c))
    }
    for (const tier of ['large', 'meme', 'small'] as const) {
      for (const c of shortByTier(tier)) {
        if (shortDedupe.has(c.symbol)) continue
        shortDedupe.add(c.symbol)
        breakoutShort.push(toRow(c))
      }
    }

    const newsItems = getNewsService().getNews(30)
    const sentimentFeed: SentimentItem[] = newsItems.map((n) => ({
      id: n.id, coin: n.coin, source: 'news', handle: n.source,
      text: n.title, sentiment: n.sentiment, score: n.score, impact: n.impact,
      ts: n.ts, url: n.url,
    }))

    const socialItems = getSocialService().getItems(30)
    const socialFeed: SentimentItem[] = socialItems.map((n) => ({
      id: n.id, coin: n.coin, source: n.source, handle: n.handle,
      text: n.text, sentiment: n.sentiment, score: n.score, impact: n.impact,
      ts: n.ts, url: n.url,
    }))

    const sentimentByCoin: SentimentByCoin = {}
    for (const it of [...sentimentFeed, ...socialFeed]) {
      if (!it.coin) continue
      if (!sentimentByCoin[it.coin])
        sentimentByCoin[it.coin] = { bull: 0, bear: 0, neutral: 0, net: 0 }
      const key = it.sentiment === 'bullish' ? 'bull' : it.sentiment === 'bearish' ? 'bear' : 'neutral'
      sentimentByCoin[it.coin][key]++
      sentimentByCoin[it.coin].net += it.score * (it.impact / 100)
    }

    return {
      ts: Date.now(),
      coins,
      breakoutLong,
      breakoutShort,
      sentimentFeed,
      socialFeed,
      sentimentByCoin,
      source: 'bitget',
      dataStatus: this.bootstrapDone
        ? 'live'
        : this.bootstrapError
        ? `error: ${this.bootstrapError}`
        : 'bootstrapping',
    }
  }

  getCoinDetail(symbol: string): CoinDetail | null {
    const coin = this.coins.get(symbol)
    if (!coin) return null
    return {
      symbol: coin.symbol,
      name: coin.name,
      price: coin.price,
      change24h: coin.change24h,
      ema100: coin.ema100,
      ema200: coin.ema200,
      recentHigh: coin.recentHigh,
      recentLow: coin.recentLow,
      volatility: 0,
      breakoutScore: coin.breakoutScore,
      breakoutDir: coin.breakoutDir,
      supplyZones: coin.supplyZones,
      demandZones: coin.demandZones,
      ifvgBullish: coin.ifvg.bullish,
      ifvgBearish: coin.ifvg.bearish,
      candles: coin.candles.slice(-200).map((c) => ({
        t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v,
      })),
      ema100Series: computeEmaSeries(coin.candles.slice(-200), 100),
      ema200Series: computeEmaSeries(coin.candles.slice(-200), 200),
      fundingRate: coin.fundingRate,
      openInterest: coin.openInterest,
      oiChangePct: coin.oiChangePct,
    }
  }

  isReady(): boolean {
    return this.bootstrapDone
  }

  private sampleBacktest() {
    const now = Date.now()
    for (const sym of this.order) {
      const coin = this.coins.get(sym)
      if (!coin) continue
      const arr = this.backtestHistory.get(sym) || []
      arr.push({
        ts: now,
        price: coin.price,
        score: coin.breakoutScore,
        dir: coin.breakoutDir,
      })
      if (arr.length > 2016) arr.shift()
      this.backtestHistory.set(sym, arr)
    }
  }

  getBacktest(symbol: string): {
    symbol: string
    sampleCount: number
    oldestSampleTs: number | null
    newestSampleTs: number | null
    history: Array<{ ts: number; price: number; score: number; dir: string }>
    stats: {
      longSignals: number
      longWins: number
      longWinRate: number | null
      shortSignals: number
      shortWins: number
      shortWinRate: number | null
      avgMoveLong: number | null
      avgMoveShort: number | null
    }
  } | null {
    const history = this.backtestHistory.get(symbol)
    if (!history || history.length === 0) return null

    const THRESHOLD = 35
    const LOOKAHEAD = 12
    let longSignals = 0, longWins = 0
    let shortSignals = 0, shortWins = 0
    let longMoves: number[] = []
    let shortMoves: number[] = []

    for (let i = 0; i < history.length - LOOKAHEAD; i++) {
      const sample = history[i]
      const future = history[i + LOOKAHEAD]
      const movePct = ((future.price - sample.price) / sample.price) * 100
      if (sample.score >= THRESHOLD) {
        longSignals++
        if (movePct > 0) longWins++
        longMoves.push(movePct)
      } else if (sample.score <= -THRESHOLD) {
        shortSignals++
        if (movePct < 0) shortWins++
        shortMoves.push(movePct)
      }
    }

    return {
      symbol,
      sampleCount: history.length,
      oldestSampleTs: history[0].ts,
      newestSampleTs: history[history.length - 1].ts,
      history: history.map((h) => ({ ts: h.ts, price: h.price, score: h.score, dir: h.dir })),
      stats: {
        longSignals,
        longWins,
        longWinRate: longSignals > 0 ? (longWins / longSignals) * 100 : null,
        shortSignals,
        shortWins,
        shortWinRate: shortSignals > 0 ? (shortWins / shortSignals) * 100 : null,
        avgMoveLong: longMoves.length > 0 ? longMoves.reduce((a, b) => a + b, 0) / longMoves.length : null,
        avgMoveShort: shortMoves.length > 0 ? shortMoves.reduce((a, b) => a + b, 0) / shortMoves.length : null,
      },
    }
  }

  getPrediction(symbol: string): {
    symbol: string
    currentPrice: number
    direction: 'up' | 'down' | 'neutral'
    confidence: number
    projectedCandles: Array<{
      t: number
      o: number
      h: number
      l: number
      c: number
      upperBand: number
      lowerBand: number
    }>
    signals: Array<{ name: string; contribution: number; reason: string }>
  } | null {
    const coin = this.coins.get(symbol)
    if (!coin || coin.candles.length < 30) return null

    const last = coin.candles[coin.candles.length - 1]
    const price = coin.price
    const signals: Array<{ name: string; contribution: number; reason: string }> = []
    let expectedMove = 0

    const emaSlope = (coin.ema100 - coin.ema100Prev) / price
    if (Math.abs(emaSlope) > 0.0005) {
      const contribution = emaSlope > 0 ? 0.15 : -0.15
      expectedMove += contribution
      signals.push({
        name: 'EMA100 slope',
        contribution: contribution * 100,
        reason: `EMA100 ${emaSlope > 0 ? 'rising' : 'falling'} by ${(Math.abs(emaSlope) * 100).toFixed(3)}% per candle`,
      })
    }

    if (price > coin.ema100 && coin.ema100 > coin.ema200) {
      expectedMove += 0.08
      signals.push({ name: 'EMA bull stack', contribution: 8, reason: 'Price > EMA100 > EMA200 (bullish alignment)' })
    } else if (price < coin.ema100 && coin.ema100 < coin.ema200) {
      expectedMove -= 0.08
      signals.push({ name: 'EMA bear stack', contribution: -8, reason: 'Price < EMA100 < EMA200 (bearish alignment)' })
    }

    const distHigh = (coin.recentHigh - price) / price
    const distLow = (price - coin.recentLow) / price
    if (distHigh < 0.005) {
      expectedMove += coin.volumeSpike > 2 ? 0.12 : -0.05
      signals.push({
        name: 'At recent high',
        contribution: (coin.volumeSpike > 2 ? 12 : -5),
        reason: `Price within ${((distHigh) * 100).toFixed(2)}% of recent high${coin.volumeSpike > 2 ? ' + volume spike = likely break' : ''}`,
      })
    }
    if (distLow < 0.005) {
      expectedMove -= coin.volumeSpike > 2 ? 0.12 : -0.05
      signals.push({
        name: 'At recent low',
        contribution: (coin.volumeSpike > 2 ? -12 : 5),
        reason: `Price within ${((distLow) * 100).toFixed(2)}% of recent low${coin.volumeSpike > 2 ? ' + volume spike = likely break down' : ''}`,
      })
    }

    const bullIfvg = coin.ifvg.bullish.filter((z) => !z.mitigated)
    const bearIfvg = coin.ifvg.bearish.filter((z) => !z.mitigated)
    if (bullIfvg.length > 0) {
      const nearest = bullIfvg.reduce((closest, z) => {
        const dist = Math.abs(price - (z.top + z.bottom) / 2) / price
        return dist < closest.dist ? { dist, z } : closest
      }, { dist: Infinity, z: bullIfvg[0] })
      if (nearest.dist < 0.01) {
        expectedMove += 0.05
        signals.push({
          name: 'Bull IFVG nearby',
          contribution: 5,
          reason: `${bullIfvg.length} unmitigated bull IFVG zone(s), nearest within ${(nearest.dist * 100).toFixed(2)}%`,
        })
      }
    }
    if (bearIfvg.length > 0) {
      const nearest = bearIfvg.reduce((closest, z) => {
        const dist = Math.abs(price - (z.top + z.bottom) / 2) / price
        return dist < closest.dist ? { dist, z } : closest
      }, { dist: Infinity, z: bearIfvg[0] })
      if (nearest.dist < 0.01) {
        expectedMove -= 0.05
        signals.push({
          name: 'Bear IFVG nearby',
          contribution: -5,
          reason: `${bearIfvg.length} unmitigated bear IFVG zone(s), nearest within ${(nearest.dist * 100).toFixed(2)}%`,
        })
      }
    }

    if (coin.volumeSpike > 5) {
      expectedMove += price >= coin.ema100 ? 0.1 : -0.1
      signals.push({
        name: 'Volume spike',
        contribution: (price >= coin.ema100 ? 10 : -10),
        reason: `1m volume is ${coin.volumeSpike.toFixed(1)}x the 20-period average (conviction move)`,
      })
    } else if (coin.volumeSpike > 2.5) {
      expectedMove += price >= coin.ema100 ? 0.05 : -0.05
      signals.push({
        name: 'Volume elevation',
        contribution: (price >= coin.ema100 ? 5 : -5),
        reason: `1m volume is ${coin.volumeSpike.toFixed(1)}x average`,
      })
    }

    if (coin.fundingRate < -0.0002) {
      expectedMove += 0.06
      signals.push({
        name: 'Negative funding',
        contribution: 6,
        reason: `Funding ${(coin.fundingRate * 100).toFixed(4)}% — shorts paying longs, squeeze-up risk`,
      })
    } else if (coin.fundingRate > 0.0003) {
      expectedMove -= 0.06
      signals.push({
        name: 'Positive funding',
        contribution: -6,
        reason: `Funding ${(coin.fundingRate * 100).toFixed(4)}% — longs paying shorts, squeeze-down risk`,
      })
    }

    if (Math.abs(coin.oiChangePct) > 5) {
      const dir = coin.oiChangePct > 0 ? 1 : -1
      const trendDir = price >= coin.ema100 ? 1 : -1
      if (dir === trendDir) {
        expectedMove += dir * 0.05
        signals.push({
          name: 'OI build-up confirms',
          contribution: dir * 5,
          reason: `OI ${coin.oiChangePct > 0 ? 'up' : 'down'} ${Math.abs(coin.oiChangePct).toFixed(1)}% in 1h, confirms ${dir > 0 ? 'bullish' : 'bearish'} trend`,
        })
      } else {
        signals.push({
          name: 'OI diverges',
          contribution: 0,
          reason: `OI ${coin.oiChangePct > 0 ? 'up' : 'down'} ${Math.abs(coin.oiChangePct).toFixed(1)}% but trend is ${trendDir > 0 ? 'up' : 'down'} — divergence, weak signal`,
        })
      }
    }

    expectedMove = Math.max(-0.5, Math.min(0.5, expectedMove))

    const recentCandles = coin.candles.slice(-20)
    const avgRange = recentCandles.reduce((sum, c) => sum + (c.h - c.l) / c.c, 0) / recentCandles.length
    const volatility = Math.max(0.001, avgRange)

    const confidence = Math.min(100, Math.round(
      signals.reduce((sum, s) => sum + Math.abs(s.contribution), 0)
    ))
    const signalDirection: 'up' | 'down' | 'neutral' =
      expectedMove > 0.05 ? 'up' : expectedMove < -0.05 ? 'down' : 'neutral'

    let visualMove = signalDirection === 'neutral' ? 0 : expectedMove
    if (signalDirection === 'up' && visualMove < 0.08) visualMove = 0.08
    if (signalDirection === 'down' && visualMove > -0.08) visualMove = -0.08

    const projectedCandles = []
    let prevClose = price
    const candleMs = 60_000
    for (let i = 1; i <= 5; i++) {
      const t = last.t + i * candleMs
      const moveMultiplier = Math.pow(0.75, i - 1)
      const expectedClose = prevClose * (1 + visualMove * moveMultiplier / 100)
      const o = prevClose
      const c = expectedClose
      const range = prevClose * volatility * (1 + i * 0.15)
      const upBias = visualMove > 0 ? 0.4 : 0.2
      const downBias = visualMove < 0 ? 0.4 : 0.2
      const h = Math.max(o, c) + range * upBias
      const l = Math.min(o, c) - range * downBias
      const bandWidth = range * (1 + i * 0.4)
      projectedCandles.push({
        t,
        o,
        h,
        l,
        c,
        upperBand: expectedClose + bandWidth,
        lowerBand: expectedClose - bandWidth,
      })
      prevClose = expectedClose
    }
    const finalMove = ((prevClose - price) / price) * 100
    const direction: 'up' | 'down' | 'neutral' =
      finalMove > 0.02 ? 'up' : finalMove < -0.02 ? 'down' : 'neutral'

    return {
      symbol,
      currentPrice: price,
      direction,
      confidence,
      projectedCandles,
      signals,
    }
  }

  getMultiTimeframePrediction(symbol: string): {
    symbol: string
    timeframes: Array<{
      key: string
      label: string
      direction: 'up' | 'down' | 'neutral'
      confidence: number
      currentPrice: number
      projectedMove: number
      targetPrice: number
      projectedCandles: Array<{ t: number; o: number; h: number; l: number; c: number; upperBand: number; lowerBand: number }>
      signals: Array<{ name: string; contribution: number; reason: string }>
      candleCount: number
    }>
  } | null {
    const coin = this.coins.get(symbol)
    if (!coin) return null

    const timeframes: Array<any> = []

    for (const tf of RealMarketEngine.MTF_GRANULARITIES) {
      const mtfCandles = this.getMTFCandles(symbol, tf.key)
      if (!mtfCandles || mtfCandles.length < 30) {
        continue
      }
      const pred = this.predictOnCandles(coin, mtfCandles, tf.candleMs, tf.projectCount)
      if (pred) {
        timeframes.push({
          key: tf.key,
          label: tf.label,
          ...pred,
          candleCount: mtfCandles.length,
        })
      }
    }

    if (timeframes.length === 0) return null
    return { symbol, timeframes }
  }

  private predictOnCandles(
    coin: RealCoin,
    candles: Candle[],
    candleMs: number,
    projectCount: number
  ): {
    direction: 'up' | 'down' | 'neutral'
    confidence: number
    currentPrice: number
    projectedMove: number
    targetPrice: number
    projectedCandles: Array<{ t: number; o: number; h: number; l: number; c: number; upperBand: number; lowerBand: number }>
    signals: Array<{ name: string; contribution: number; reason: string }>
  } | null {
    if (candles.length < 30) return null

    const last = candles[candles.length - 1]
    const price = last.c
    const signals: Array<{ name: string; contribution: number; reason: string }> = []
    let expectedMove = 0

    const ema100Series = computeEmaSeries(candles, 100)
    const ema200Series = computeEmaSeries(candles, 200)
    const ema100 = ema100Series[ema100Series.length - 1]
    const ema200 = ema200Series[ema200Series.length - 1]
    const ema100Prev = ema100Series[ema100Series.length - 2] ?? ema100

    const ifvg = detectIfvg(candles)
    const zones = detectZones(candles)
    const recentHigh = Math.max(...candles.slice(-50).map((c) => c.h))
    const recentLow = Math.min(...candles.slice(-50).map((c) => c.l))

    const vs = computeVolumeSpike(candles)

    const emaSlope = (ema100 - ema100Prev) / price
    if (Math.abs(emaSlope) > 0.0005) {
      const contribution = emaSlope > 0 ? 0.15 : -0.15
      expectedMove += contribution
      signals.push({
        name: 'EMA100 slope',
        contribution: contribution * 100,
        reason: `EMA100 ${emaSlope > 0 ? 'rising' : 'falling'} by ${(Math.abs(emaSlope) * 100).toFixed(3)}% per candle`,
      })
    }

    if (price > ema100 && ema100 > ema200) {
      expectedMove += 0.08
      signals.push({ name: 'EMA bull stack', contribution: 8, reason: 'Price > EMA100 > EMA200 (bullish alignment)' })
    } else if (price < ema100 && ema100 < ema200) {
      expectedMove -= 0.08
      signals.push({ name: 'EMA bear stack', contribution: -8, reason: 'Price < EMA100 < EMA200 (bearish alignment)' })
    }

    const distHigh = (recentHigh - price) / price
    const distLow = (price - recentLow) / price
    if (distHigh < 0.005) {
      expectedMove += vs.ratio > 2 ? 0.12 : -0.05
      signals.push({
        name: 'At recent high',
        contribution: (vs.ratio > 2 ? 12 : -5),
        reason: `Price within ${(distHigh * 100).toFixed(2)}% of recent high${vs.ratio > 2 ? ' + volume spike = likely break' : ''}`,
      })
    }
    if (distLow < 0.005) {
      expectedMove -= vs.ratio > 2 ? 0.12 : -0.05
      signals.push({
        name: 'At recent low',
        contribution: (vs.ratio > 2 ? -12 : 5),
        reason: `Price within ${(distLow * 100).toFixed(2)}% of recent low${vs.ratio > 2 ? ' + volume spike = likely break down' : ''}`,
      })
    }

    const bullIfvg = ifvg.bullish.filter((z) => !z.mitigated)
    const bearIfvg = ifvg.bearish.filter((z) => !z.mitigated)
    if (bullIfvg.length > 0) {
      const nearest = bullIfvg.reduce((closest, z) => {
        const dist = Math.abs(price - (z.top + z.bottom) / 2) / price
        return dist < closest.dist ? { dist, z } : closest
      }, { dist: Infinity, z: bullIfvg[0] })
      if (nearest.dist < 0.01) {
        expectedMove += 0.05
        signals.push({ name: 'Bull IFVG nearby', contribution: 5, reason: `${bullIfvg.length} unmitigated bull IFVG zone(s), nearest within ${(nearest.dist * 100).toFixed(2)}%` })
      }
    }
    if (bearIfvg.length > 0) {
      const nearest = bearIfvg.reduce((closest, z) => {
        const dist = Math.abs(price - (z.top + z.bottom) / 2) / price
        return dist < closest.dist ? { dist, z } : closest
      }, { dist: Infinity, z: bearIfvg[0] })
      if (nearest.dist < 0.01) {
        expectedMove -= 0.05
        signals.push({ name: 'Bear IFVG nearby', contribution: -5, reason: `${bearIfvg.length} unmitigated bear IFVG zone(s), nearest within ${(nearest.dist * 100).toFixed(2)}%` })
      }
    }

    if (vs.ratio > 5) {
      expectedMove += price >= ema100 ? 0.1 : -0.1
      signals.push({ name: 'Volume spike', contribution: (price >= ema100 ? 10 : -10), reason: `Volume is ${vs.ratio.toFixed(1)}x the 20-period average (conviction move)` })
    } else if (vs.ratio > 2.5) {
      expectedMove += price >= ema100 ? 0.05 : -0.05
      signals.push({ name: 'Volume elevation', contribution: (price >= ema100 ? 5 : -5), reason: `Volume is ${vs.ratio.toFixed(1)}x average` })
    }

    if (coin.fundingRate < -0.0002) {
      expectedMove += 0.06
      signals.push({ name: 'Negative funding', contribution: 6, reason: `Funding ${(coin.fundingRate * 100).toFixed(4)}% — shorts paying longs, squeeze-up risk` })
    } else if (coin.fundingRate > 0.0003) {
      expectedMove -= 0.06
      signals.push({ name: 'Positive funding', contribution: -6, reason: `Funding ${(coin.fundingRate * 100).toFixed(4)}% — longs paying shorts, squeeze-down risk` })
    }

    if (Math.abs(coin.oiChangePct) > 5) {
      const dir = coin.oiChangePct > 0 ? 1 : -1
      const trendDir = price >= ema100 ? 1 : -1
      if (dir === trendDir) {
        expectedMove += dir * 0.05
        signals.push({ name: 'OI build-up confirms', contribution: dir * 5, reason: `OI ${coin.oiChangePct > 0 ? 'up' : 'down'} ${Math.abs(coin.oiChangePct).toFixed(1)}% in 1h, confirms ${dir > 0 ? 'bullish' : 'bearish'} trend` })
      }
    }

    expectedMove = Math.max(-1.0, Math.min(1.0, expectedMove))

    const recentCandles = candles.slice(-20)
    const avgRange = recentCandles.reduce((sum, c) => sum + (c.h - c.l) / c.c, 0) / recentCandles.length
    const volatility = Math.max(0.001, avgRange)

    const confidence = Math.min(100, Math.round(signals.reduce((sum, s) => sum + Math.abs(s.contribution), 0)))
    const signalDirection: 'up' | 'down' | 'neutral' =
      expectedMove > 0.05 ? 'up' : expectedMove < -0.05 ? 'down' : 'neutral'

    let visualMove = signalDirection === 'neutral' ? 0 : expectedMove
    if (signalDirection === 'up' && visualMove < 0.08) visualMove = 0.08
    if (signalDirection === 'down' && visualMove > -0.08) visualMove = -0.08

    const projectedCandles = []
    let prevClose = price
    for (let i = 1; i <= projectCount; i++) {
      const t = last.t + i * candleMs
      const moveMultiplier = Math.pow(0.75, i - 1)
      const expectedClose = prevClose * (1 + visualMove * moveMultiplier / 100)
      const o = prevClose
      const c = expectedClose
      const range = prevClose * volatility * (1 + i * 0.15)
      const upBias = visualMove > 0 ? 0.4 : 0.2
      const downBias = visualMove < 0 ? 0.4 : 0.2
      const h = Math.max(o, c) + range * upBias
      const l = Math.min(o, c) - range * downBias
      const bandWidth = range * (1 + i * 0.4)
      projectedCandles.push({ t, o, h, l, c, upperBand: expectedClose + bandWidth, lowerBand: expectedClose - bandWidth })
      prevClose = expectedClose
    }

    const targetPrice = projectedCandles[projectedCandles.length - 1]?.c || price
    const projectedMove = ((targetPrice - price) / price) * 100
    const direction: 'up' | 'down' | 'neutral' =
      projectedMove > 0.02 ? 'up' : projectedMove < -0.02 ? 'down' : 'neutral'

    return { direction, confidence, currentPrice: price, projectedMove, targetPrice, projectedCandles, signals }
  }
}

const globalForEngine = globalThis as unknown as {
  __realMarketEngine?: RealMarketEngine
  __realMarketEngineDispose?: () => void
}
if (globalForEngine.__realMarketEngineDispose) {
  try { globalForEngine.__realMarketEngineDispose() } catch { /* ignore */ }
}
const engine = new RealMarketEngine()
globalForEngine.__realMarketEngine = engine
globalForEngine.__realMarketEngineDispose = () => engine.dispose()

export { engine }
