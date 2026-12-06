// Shared market data types

export type Candle = {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

export type Zone = {
  priceLow: number
  priceHigh: number
  strength: number
}

export type IfvgZone = {
  top: number
  bottom: number
  t: number
  mitigated: boolean
}

export type CoinRow = {
  symbol: string
  name: string
  price: number
  change24h: number
  ema100: number
  ema200: number
  ema100Above: boolean
  ema200Above: boolean
  emaAligned: 'bull' | 'bear' | 'mixed'
  recentHigh: number
  recentLow: number
  distHigh: number
  distLow: number
  breakoutScore: number
  breakoutDir: 'long' | 'short' | 'neutral'
  volatility: number
  supplyZones: Zone[]
  demandZones: Zone[]
  unmitBullIfvg: number
  unmitBearIfvg: number
  spark: number[]
  tier?: 'large' | 'meme' | 'small'
  volumeSpike?: number
  volumeAvg?: number
  volumeNow?: number
  // Perp-futures specific (Bitget)
  fundingRate?: number       // 0.0001 = 0.01% per 8h; positive = longs pay shorts
  openInterest?: number     // current open interest in base currency
  oiChangePct?: number      // OI change vs 1h ago (positive = positions building)
}

export type BreakoutRow = {
  symbol: string
  name: string
  price: number
  score: number
  dir: 'long' | 'short' | 'neutral'
  change24h: number
  ema100: number
  ema200: number
  recentHigh: number
  recentLow: number
  distHigh: number
  distLow: number
  unmitBullIfvg: number
  unmitBearIfvg: number
  tier?: 'large' | 'meme' | 'small'
  volumeSpike?: number
  fundingRate?: number
  openInterest?: number
  oiChangePct?: number
}

export type SentimentItem = {
  id: string
  coin: string
  source: 'twitter' | 'reddit' | 'news' | 'telegram' | 'mastodon' | '4chan' | 'lemmy'
  handle: string
  text: string
  sentiment: 'bullish' | 'bearish' | 'neutral'
  score: number
  impact: number
  ts: number
  url?: string
}

export type SentimentByCoin = Record<
  string,
  { bull: number; bear: number; neutral: number; net: number }
>

export type Snapshot = {
  ts: number
  coins: CoinRow[]
  breakoutLong: BreakoutRow[]
  breakoutShort: BreakoutRow[]
  sentimentFeed: SentimentItem[]
  socialFeed?: SentimentItem[]
  sentimentByCoin: SentimentByCoin
  source?: 'binance' | 'okx' | 'bitget' | 'synthetic'
  dataStatus?: string
}

export type CoinDetail = {
  symbol: string
  name: string
  price: number
  change24h: number
  ema100: number
  ema200: number
  recentHigh: number
  recentLow: number
  volatility: number
  breakoutScore: number
  breakoutDir: 'long' | 'short' | 'neutral'
  supplyZones: Zone[]
  demandZones: Zone[]
  ifvgBullish: IfvgZone[]
  ifvgBearish: IfvgZone[]
  candles: Candle[]
  ema100Series: number[]
  ema200Series: number[]
  fundingRate?: number
  openInterest?: number
  oiChangePct?: number
}

// ── Bubble map (multi-timeframe prediction aggregate) ───────────────────────
// Aggregated bias across all MTF timeframes (5m, 15m, 1H, 4H, 1D) for one coin,
// computed server-side as a confidence-weighted vote.
export type MtfBias = {
  direction: 'up' | 'down' | 'neutral'
  confidence: number   // 0..1 (avg of per-timeframe confidence)
  projectedMove: number // % weighted-avg projected move over the horizon
  tfCount: number       // how many timeframes contributed
  strongTf: string      // label of the highest-confidence timeframe
}

export type BubbleCoin = CoinRow & { mtf?: MtfBias }

export type BubbleMapData = {
  ts: number
  coins: BubbleCoin[]
  sentimentByCoin: SentimentByCoin
  source?: 'binance' | 'okx' | 'bitget' | 'synthetic'
  mtfCoverage?: number  // fraction of coins with an MTF bias
}
