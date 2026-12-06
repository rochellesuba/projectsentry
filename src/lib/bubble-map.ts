// Server-only bubble-map aggregator.
//
// Builds a market-wide view where each coin carries BOTH its live snapshot
// fields (price, change, funding, OI, breakout signal — already fresh from the
// engine) AND an aggregated multi-timeframe prediction bias derived from
// engine.getMultiTimeframePrediction().
//
// The MTF aggregation runs the full prediction algorithm on every timeframe of
// every coin, so it is expensive. We cache the resulting bias map for MTF_TTL
// and only recompute on expiry; the live snapshot fields are read fresh on
// every call so prices / funding / OI stay realtime.

import { engine } from './market-engine'
import type { BubbleCoin, BubbleMapData, MtfBias } from './market-types'

const MTF_TTL = 8000 // ms — MTF candles refresh on their own schedule; bias is stable within this window

let mtfCache: { ts: number; map: Map<string, MtfBias> } = { ts: 0, map: new Map() }

/**
 * Confidence-weighted vote across all available MTF timeframes for one coin.
 * Returns null when the engine has no MTF candle history yet (cache still cold).
 */
function aggregateMtfBiasFor(symbol: string): MtfBias | null {
  try {
    const pred = engine.getMultiTimeframePrediction(symbol)
    if (!pred || !pred.timeframes || pred.timeframes.length === 0) return null

    let vote = 0
    let confSum = 0
    let moveWeighted = 0
    let strongTf = pred.timeframes[0].label
    let strongConf = -1

    for (const tf of pred.timeframes) {
      const w = tf.confidence
      const s = tf.direction === 'up' ? 1 : tf.direction === 'down' ? -1 : 0
      vote += w * s
      confSum += w
      moveWeighted += w * tf.projectedMove
      if (w > strongConf) {
        strongConf = w
        strongTf = tf.label
      }
    }

    const net = confSum > 0 ? vote / confSum : 0
    // 0.12 deadzone — a near-split timeframe set reads as neutral
    const direction: 'up' | 'down' | 'neutral' = net > 0.12 ? 'up' : net < -0.12 ? 'down' : 'neutral'
    return {
      direction,
      confidence: confSum / pred.timeframes.length,
      projectedMove: confSum > 0 ? moveWeighted / confSum : 0,
      tfCount: pred.timeframes.length,
      strongTf,
    }
  } catch {
    return null
  }
}

/** Returns the cached MTF bias map, rebuilding it when MTF_TTL expires. */
function getMtfBiasMap(): Map<string, MtfBias> {
  const now = Date.now()
  if (now - mtfCache.ts < MTF_TTL) return mtfCache.map

  const snap = engine.getSnapshot()
  const map = new Map<string, MtfBias>()
  for (const c of snap.coins) {
    const bias = aggregateMtfBiasFor(c.symbol)
    if (bias) map.set(c.symbol, bias)
  }
  mtfCache = { ts: now, map }
  return mtfCache.map
}

/**
 * Full bubble-map state: live snapshot coins augmented with cached MTF bias.
 * Safe to call on every SSE push (live fields fresh, MTF bias served from cache).
 */
export function getBubbleMap(): BubbleMapData {
  const snap = engine.getSnapshot()
  const mtf = getMtfBiasMap()
  const coins: BubbleCoin[] = snap.coins.map((c) => {
    const m = mtf.get(c.symbol)
    return m ? { ...c, mtf: m } : c
  })
  return {
    ts: snap.ts,
    coins,
    sentimentByCoin: snap.sentimentByCoin,
    source: snap.source,
    mtfCoverage: snap.coins.length > 0 ? mtf.size / snap.coins.length : 0,
  }
}
