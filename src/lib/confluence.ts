import type { CoinDetail } from './market-types'

// A confluence entry is a price level where two or more independent technical
// factors (IFVG zones, supply/demand zones, EMA100/200, swing extremes) agree.
// These are NOT directional predictions — they are zones where price is likely
// to react. Long entries sit at support confluence (below current price);
// short entries sit at resistance confluence (above current price).

export type ConfluenceEntry = {
  side: 'long' | 'short'
  entry: number
  stop: number
  target: number
  riskReward: number
  distancePct: number
  factors: string[]
  score: number
  quality: 'Strong' | 'Moderate' | 'Light'
}

export type ConfluenceResult = {
  long: ConfluenceEntry[]
  short: ConfluenceEntry[]
}

type Candidate = {
  price: number
  type: 'support' | 'resistance'
  source: string
  weight: number
  halfWidth: number
}

type Cluster = {
  type: 'support' | 'resistance'
  price: number
  weight: number
  factors: string[]
  halfWidth: number
}

function clusterCandidates(candidates: Candidate[], threshold: number): Cluster[] {
  const byType: Record<'support' | 'resistance', Candidate[]> = { support: [], resistance: [] }
  for (const c of candidates) byType[c.type].push(c)
  const clusters: Cluster[] = []
  for (const type of ['support', 'resistance'] as const) {
    const sorted = byType[type].slice().sort((a, b) => a.price - b.price)
    let current: Cluster | null = null
    for (const c of sorted) {
      if (current && Math.abs(c.price - current.price) <= threshold) {
        // merge into running cluster (weighted by price proximity)
        const totalW = current.weight + c.weight
        current.price = (current.price * current.weight + c.price * c.weight) / totalW
        current.weight = totalW
        if (!current.factors.includes(c.source)) current.factors.push(c.source)
        current.halfWidth = Math.max(current.halfWidth, c.halfWidth)
      } else {
        if (current) clusters.push(current)
        current = { type, price: c.price, weight: c.weight, factors: [c.source], halfWidth: c.halfWidth }
      }
    }
    if (current) clusters.push(current)
  }
  return clusters
}

function buildEntries(
  entries: Cluster[],
  allClusters: Cluster[],
  price: number,
  side: 'long' | 'short',
): ConfluenceEntry[] {
  const minStopDist = price * 0.003
  return entries
    .map((c): ConfluenceEntry => {
      const entry = c.price
      const stopDist = Math.max(c.halfWidth, minStopDist)
      let target: number
      if (side === 'long') {
        // nearest resistance cluster above the entry, else recent high proxy
        const above = allClusters
          .filter((k) => k.type === 'resistance' && k.price > entry)
          .sort((a, b) => a.price - b.price)
        target = above.length ? above[0].price : entry + stopDist * 3
      } else {
        const below = allClusters
          .filter((k) => k.type === 'support' && k.price < entry)
          .sort((a, b) => b.price - a.price)
        target = below.length ? below[0].price : entry - stopDist * 3
      }
      const stop = side === 'long' ? entry - stopDist : entry + stopDist
      const reward = side === 'long' ? target - entry : entry - target
      const risk = Math.abs(stopDist)
      const riskReward = reward > 0 && risk > 0 ? reward / risk : 0
      const distancePct = side === 'long'
        ? ((price - entry) / price) * 100
        : ((entry - price) / price) * 100
      const score = c.weight
      const quality: ConfluenceEntry['quality'] = score >= 4 ? 'Strong' : score >= 2.5 ? 'Moderate' : 'Light'
      return {
        side,
        entry,
        stop,
        target,
        riskReward,
        distancePct,
        factors: c.factors,
        score,
        quality,
      }
    })
    .filter((e) => e.riskReward > 0.3) // skip entries with no real runway
    .sort((a, b) => b.score - a.score || b.riskReward - a.riskReward)
    .slice(0, 3)
}

export function computeConfluenceEntries(detail: CoinDetail): ConfluenceResult {
  const price = detail.price
  if (!price || price <= 0) return { long: [], short: [] }

  const candidates: Candidate[] = []
  const near = price * 0.004 // 0.4% clustering radius

  // IFVG zones — unmitigated only (mitigated zones have already been visited)
  for (const z of detail.ifvgBullish || []) {
    if (z.mitigated) continue
    const mid = (z.top + z.bottom) / 2
    candidates.push({ price: mid, type: 'support', source: 'Bull IFVG', weight: 2, halfWidth: (z.top - z.bottom) / 2 })
  }
  for (const z of detail.ifvgBearish || []) {
    if (z.mitigated) continue
    const mid = (z.top + z.bottom) / 2
    candidates.push({ price: mid, type: 'resistance', source: 'Bear IFVG', weight: 2, halfWidth: (z.top - z.bottom) / 2 })
  }

  // Supply / demand zones (strength-weighted)
  for (const z of detail.demandZones || []) {
    const mid = (z.priceLow + z.priceHigh) / 2
    candidates.push({ price: mid, type: 'support', source: 'Demand zone', weight: 1 + z.strength / 100, halfWidth: (z.priceHigh - z.priceLow) / 2 })
  }
  for (const z of detail.supplyZones || []) {
    const mid = (z.priceLow + z.priceHigh) / 2
    candidates.push({ price: mid, type: 'resistance', source: 'Supply zone', weight: 1 + z.strength / 100, halfWidth: (z.priceHigh - z.priceLow) / 2 })
  }

  // 50-bar swing extremes
  if (detail.recentLow > 0) {
    candidates.push({ price: detail.recentLow, type: 'support', source: '50-bar low', weight: 1.5, halfWidth: price * 0.002 })
  }
  if (detail.recentHigh > 0) {
    candidates.push({ price: detail.recentHigh, type: 'resistance', source: '50-bar high', weight: 1.5, halfWidth: price * 0.002 })
  }

  // EMAs — support when below price, resistance when above
  if (detail.ema100 > 0) {
    candidates.push({ price: detail.ema100, type: detail.ema100 < price ? 'support' : 'resistance', source: 'EMA100', weight: 1.5, halfWidth: price * 0.0015 })
  }
  if (detail.ema200 > 0) {
    candidates.push({ price: detail.ema200, type: detail.ema200 < price ? 'support' : 'resistance', source: 'EMA200', weight: 1.5, halfWidth: price * 0.0015 })
  }

  const clusters = clusterCandidates(candidates, near)
  const longClusters = clusters.filter((c) => c.type === 'support' && c.price < price * 0.999)
  const shortClusters = clusters.filter((c) => c.type === 'resistance' && c.price > price * 1.001)

  return {
    long: buildEntries(longClusters, clusters, price, 'long'),
    short: buildEntries(shortClusters, clusters, price, 'short'),
  }
}
