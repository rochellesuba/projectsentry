'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, Search, Zap, Radio } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { useBubbleMapStream } from '@/hooks/use-bubble-map'
import { formatPct, formatPrice } from '@/lib/format'
import type { BubbleCoin, SentimentByCoin } from '@/lib/market-types'

type ColorMode = 'prediction' | 'change' | 'funding' | 'sentiment'
type SizeMode = 'score' | 'oi' | 'volume'
type TierFilter = 'all' | 'large' | 'meme' | 'small'

const MAX_BUBBLES = 60

// ── coloring ────────────────────────────────────────────────────────────────
function colorFor(
  coin: BubbleCoin,
  mode: ColorMode,
  sentimentByCoin: SentimentByCoin
): { stroke: string; fill: string; intensity: number } {
  if (mode === 'prediction') {
    if (coin.mtf) {
      const base = coin.mtf.direction === 'up' ? '#34d399' : coin.mtf.direction === 'down' ? '#fb7185' : '#fbbf24'
      const intensity = 0.18 + 0.6 * Math.min(1, coin.mtf.confidence)
      return { stroke: base, fill: base, intensity }
    }
    const base =
      coin.breakoutDir === 'long' ? '#34d399' : coin.breakoutDir === 'short' ? '#fb7185' : '#fbbf24'
    const intensity = 0.16 + 0.5 * Math.min(1, Math.abs(coin.breakoutScore) / 80)
    return { stroke: base, fill: base, intensity }
  }
  if (mode === 'change') {
    const mag = Math.min(1, Math.abs(coin.change24h) / 8)
    const base = coin.change24h >= 0 ? '#34d399' : '#fb7185'
    return { stroke: base, fill: base, intensity: 0.16 + 0.55 * mag }
  }
  if (mode === 'funding') {
    const rate = coin.fundingRate ?? 0
    const mag = Math.min(1, Math.abs(rate) / 0.0008)
    const base = rate > 0.00005 ? '#fb7185' : rate < -0.00005 ? '#34d399' : '#a1a1aa'
    return { stroke: base, fill: base, intensity: 0.2 + 0.5 * mag }
  }
  // sentiment
  const s = sentimentByCoin[coin.symbol]
  const net = s?.net ?? 0
  const mag = Math.min(1, Math.abs(net) / 4)
  const base = net > 0.3 ? '#34d399' : net < -0.3 ? '#fb7185' : '#fbbf24'
  return { stroke: base, fill: base, intensity: 0.2 + 0.5 * mag }
}

const sizeVal = (c: BubbleCoin, mode: SizeMode): number => {
  if (mode === 'oi') return c.openInterest ?? 0
  if (mode === 'volume') return c.volumeNow ?? c.volumeAvg ?? 0
  return Math.abs(c.breakoutScore) + 12
}

// ── spiral-search circle packing ────────────────────────────────────────────
type Position = { symbol: string; r: number; x: number; y: number }

function packPositions(coins: BubbleCoin[], mode: SizeMode, w: number, h: number): Position[] {
  if (coins.length === 0 || w < 40 || h < 40) return []
  const sorted = [...coins].sort((a, b) => sizeVal(b, mode) - sizeVal(a, mode))
  const n = Math.min(MAX_BUBBLES, sorted.length)
  const subset = sorted.slice(0, n)
  if (subset.length === 0) return []

  const area = (w * h) / n
  const maxR = Math.max(12, Math.min(48, Math.sqrt(area / 3.2)))
  const minR = Math.max(9, maxR * 0.32)

  const ranked = subset.map((coin, i) => {
    const rank01 = n > 1 ? 1 - i / (n - 1) : 1
    const r = minR + (maxR - minR) * Math.sqrt(rank01)
    return { symbol: coin.symbol, r }
  })

  const cx = w / 2
  const cy = h / 2
  const placed: Position[] = []
  const gap = 2.5
  const pad = 4
  const halfMin = Math.min(w, h) / 2 - pad
  const dtheta = 0.16
  const k = 1.1

  for (const b of ranked) {
    const r = Math.min(b.r, halfMin)
    let theta = 0
    for (let step = 0; step < 6000; step++) {
      const dist = r + k * theta
      const x = cx + dist * Math.cos(theta)
      const y = cy + dist * Math.sin(theta)
      if (x - r < pad || x + r > w - pad || y - r < pad || y + r > h - pad) {
        theta += dtheta
        continue
      }
      let collide = false
      for (const p of placed) {
        if (Math.hypot(x - p.x, y - p.y) < r + p.r + gap) {
          collide = true
          break
        }
      }
      if (!collide) {
        placed.push({ symbol: b.symbol, r, x, y })
        break
      }
      theta += dtheta
    }
  }
  return placed
}

// ── component ───────────────────────────────────────────────────────────────
export function BubbleMap() {
  const { data: streamed, connected } = useBubbleMapStream()
  const snapshot = useMarketStore((s) => s.snapshot)
  const detailSymbol = useMarketStore((s) => s.detailSymbol)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)

  const live = streamed ?? snapshot
  const coins: BubbleCoin[] = (live?.coins ?? []) as BubbleCoin[]
  const sentimentByCoin = live?.sentimentByCoin ?? {}

  const [colorMode, setColorMode] = useState<ColorMode>('prediction')
  const [sizeMode, setSizeMode] = useState<SizeMode>('score')
  const [tierFilter, setTierFilter] = useState<TierFilter>('all')
  const [search, setSearch] = useState('')
  const [hovered, setHovered] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1000)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) setWidth(Math.max(320, Math.floor(e.contentRect.width)))
    })
    ro.observe(el)
    setWidth(Math.max(320, el.clientWidth))
    return () => ro.disconnect()
  }, [])

  const height = Math.max(340, Math.min(500, Math.round(width * 0.4)))

  const filtered = useMemo(() => {
    let arr = coins
    if (tierFilter !== 'all') arr = arr.filter((c) => c.tier === tierFilter)
    if (search.trim()) {
      const q = search.trim().toUpperCase()
      arr = arr.filter((c) => c.symbol.includes(q) || c.name.toUpperCase().includes(q))
    }
    return arr
  }, [coins, tierFilter, search])

  const sizeOrderKey = useMemo(
    () =>
      [...filtered]
        .sort((a, b) => sizeVal(b, sizeMode) - sizeVal(a, sizeMode))
        .map((c) => c.symbol)
        .join(','),
    [filtered, sizeMode]
  )

  const positions = useMemo(
    () => packPositions(filtered, sizeMode, width, height),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sizeOrderKey, width, height]
  )

  const coinMap = useMemo(() => new Map(filtered.map((c) => [c.symbol, c])), [filtered])

  const bubbles = useMemo(
    () =>
      positions
        .map((p) => ({ ...p, coin: coinMap.get(p.symbol) }))
        .filter((b) => b.coin) as ({ coin: BubbleCoin } & Position)[],
    [positions, coinMap]
  )

  const stats = useMemo(() => {
    const long = filtered.filter((c) => c.breakoutDir === 'long').length
    const short = filtered.filter((c) => c.breakoutDir === 'short').length
    const neutral = filtered.filter((c) => c.breakoutDir === 'neutral').length
    const mtfUp = filtered.filter((c) => c.mtf?.direction === 'up').length
    const mtfDown = filtered.filter((c) => c.mtf?.direction === 'down').length
    return { long, short, neutral, total: filtered.length, mtfUp, mtfDown }
  }, [filtered])

  const hoveredBubble = hovered ? bubbles.find((b) => b.coin.symbol === hovered) ?? null : null

  const colorModes: { key: ColorMode; label: string }[] = [
    { key: 'prediction', label: 'MTF Pred' },
    { key: 'change', label: '24h Δ' },
    { key: 'funding', label: 'Funding' },
    { key: 'sentiment', label: 'Sentiment' },
  ]
  const sizeModes: { key: SizeMode; label: string }[] = [
    { key: 'score', label: 'Score' },
    { key: 'oi', label: 'OI' },
    { key: 'volume', label: 'Volume' },
  ]

  return (
    <section
      className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden"
      data-ts={live?.ts ?? ''}
      data-live={connected ? '1' : '0'}
    >
      <style>{`@keyframes bm-pulse{0%{transform:scale(1);opacity:.55}70%{transform:scale(1.5);opacity:0}100%{opacity:0}}.bm-pulse{transform-origin:center;transform-box:fill-box;animation:bm-pulse 1.8s ease-out infinite}`}</style>

      <div className="px-4 py-3 border-b border-border/60 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <LayoutGrid className="size-4 text-emerald-400" />
          <h2 className="text-sm font-semibold tracking-tight">Market Bubble Map</h2>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            MTF prediction-colored · realtime
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-medium">
          <Radio className={`size-3 ${connected ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span className={`size-1.5 rounded-full ${connected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
          <span className={connected ? 'text-emerald-300' : 'text-amber-300'}>
            {connected ? 'LIVE' : 'SYNC…'}
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-3 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="search…"
              className="h-8 w-28 rounded-md border border-border/60 bg-background/70 pl-6 pr-2 text-xs outline-none focus:border-emerald-500/50"
            />
          </div>
          <ToggleGroup label="size" options={sizeModes} value={sizeMode} onChange={(v) => setSizeMode(v as SizeMode)} accent="sky" />
          <ToggleGroup label="color" options={colorModes} value={colorMode} onChange={(v) => setColorMode(v as ColorMode)} accent="emerald" />
          <div className="flex items-center gap-1 rounded-md border border-border/60 bg-background/70 p-0.5">
            {(['all', 'large', 'meme', 'small'] as TierFilter[]).map((t) => (
              <button
                key={t}
                onClick={() => setTierFilter(t)}
                className={`px-2 py-1 rounded text-[10px] uppercase tracking-wider transition-colors ${
                  tierFilter === t ? 'bg-sky-500/20 text-sky-300' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t === 'all' ? 'All' : t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div ref={containerRef} className="relative w-full" style={{ height }}>
        {!live ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            loading market…
          </div>
        ) : bubbles.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
            no coins match your filter
          </div>
        ) : (
          <svg width={width} height={height} className="block">
            {bubbles.map((b) => {
              const c = b.coin
              const col = colorFor(c, colorMode, sentimentByCoin)
              const selected = detailSymbol === c.symbol
              const isHovered = hovered === c.symbol
              const pulse =
                (typeof c.oiChangePct === 'number' && Math.abs(c.oiChangePct) > 8) ||
                (typeof c.volumeSpike === 'number' && c.volumeSpike > 2)
              const showLabel = b.r > 15
              const fontSize = Math.max(8, Math.min(13, b.r * 0.42))
              return (
                <g
                  key={c.symbol}
                  className="cursor-pointer"
                  onClick={() => setDetailSymbol(c.symbol)}
                  onMouseEnter={() => setHovered(c.symbol)}
                  onMouseLeave={() => setHovered(null)}
                >
                  {pulse && (
                    <circle
                      cx={b.x}
                      cy={b.y}
                      r={b.r}
                      fill="none"
                      stroke={col.stroke}
                      strokeWidth={1.5}
                      className="bm-pulse"
                      style={{ pointerEvents: 'none' }}
                    />
                  )}
                  <circle
                    cx={b.x}
                    cy={b.y}
                    r={b.r}
                    fill={col.fill}
                    fillOpacity={col.intensity * (isHovered || selected ? 1.4 : 1)}
                    stroke={col.stroke}
                    strokeWidth={selected ? 3 : isHovered ? 2.2 : 1.4}
                    style={{
                      transition: 'cx .6s ease, cy .6s ease, r .6s ease, fill-opacity .2s',
                      filter: selected ? `drop-shadow(0 0 6px ${col.stroke})` : 'none',
                    }}
                  />
                  {showLabel && (
                    <text
                      x={b.x}
                      y={b.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={fontSize}
                      fontWeight={600}
                      fill="#f8fafc"
                      style={{ pointerEvents: 'none', transition: 'x .6s ease, y .6s ease' }}
                    >
                      {c.symbol.replace('USDT', '').slice(0, 5)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        )}

        {hoveredBubble && (
          <div
            className="pointer-events-none absolute z-20 rounded-lg border border-border/70 bg-background/95 backdrop-blur px-3 py-2 text-[11px] shadow-xl"
            style={{
              left: Math.min(Math.max(4, hoveredBubble.x), width - 184),
              top: Math.max(4, hoveredBubble.y - hoveredBubble.r - (hoveredBubble.coin.mtf ? 108 : 92)),
              width: 176,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">{hoveredBubble.coin.symbol}</span>
              <span className="text-[9px] text-muted-foreground">{hoveredBubble.coin.tier ?? '—'}</span>
            </div>
            <div className="text-[10px] text-muted-foreground truncate">{hoveredBubble.coin.name}</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono">${formatPrice(hoveredBubble.coin.price)}</span>
              <span className={hoveredBubble.coin.change24h >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                {formatPct(hoveredBubble.coin.change24h)}
              </span>
            </div>
            {hoveredBubble.coin.mtf && (
              <div className="mt-1 rounded border border-border/50 bg-background/60 px-1.5 py-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-muted-foreground">MTF bias</span>
                  <span
                    className={`font-semibold ${
                      hoveredBubble.coin.mtf.direction === 'up'
                        ? 'text-emerald-300'
                        : hoveredBubble.coin.mtf.direction === 'down'
                        ? 'text-rose-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {hoveredBubble.coin.mtf.direction.toUpperCase()}{' '}
                    {Math.round(hoveredBubble.coin.mtf.confidence * 100)}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-[9px] text-muted-foreground">
                  <span>{hoveredBubble.coin.mtf.tfCount}tf · strong {hoveredBubble.coin.mtf.strongTf}</span>
                  <span className={hoveredBubble.coin.mtf.projectedMove >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {formatPct(hoveredBubble.coin.mtf.projectedMove)}
                  </span>
                </div>
              </div>
            )}
            <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
              <span>Score</span>
              <span className="text-right font-mono text-foreground">
                {hoveredBubble.coin.breakoutScore > 0 ? '+' : ''}
                {hoveredBubble.coin.breakoutScore.toFixed(0)}
              </span>
              {typeof hoveredBubble.coin.fundingRate === 'number' && (
                <>
                  <span>Funding</span>
                  <span className="text-right font-mono text-foreground">
                    {(hoveredBubble.coin.fundingRate * 100).toFixed(4)}%
                  </span>
                </>
              )}
              {typeof hoveredBubble.coin.oiChangePct === 'number' && (
                <>
                  <span>OI 1h</span>
                  <span
                    className={`text-right font-mono ${
                      hoveredBubble.coin.oiChangePct > 5 ? 'text-emerald-300' : hoveredBubble.coin.oiChangePct < -5 ? 'text-rose-300' : 'text-foreground'
                    }`}
                  >
                    {hoveredBubble.coin.oiChangePct > 0 ? '+' : ''}
                    {hoveredBubble.coin.oiChangePct.toFixed(1)}%
                  </span>
                </>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[9px] text-emerald-300">
              <Zap className="size-2.5" />
              click to open detail
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-2 border-t border-border/40 text-[10px] text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>{bubbles.length} of {stats.total} bubbles</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-400" /> {stats.long} long</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-rose-400" /> {stats.short} short</span>
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber-400" /> {stats.neutral} neutral</span>
        <span className="hidden sm:inline">· MTF ↑{stats.mtfUp} ↓{stats.mtfDown}</span>
        <span className="ml-auto flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full border border-emerald-400/60 animate-pulse" />
          OI / volume spike
        </span>
        {live?.source && <span className="uppercase tracking-wider text-[9px]">src: {live.source}</span>}
      </div>
    </section>
  )
}

function ToggleGroup({
  label,
  options,
  value,
  onChange,
  accent,
}: {
  label: string
  options: { key: string; label: string }[]
  value: string
  onChange: (v: string) => void
  accent: 'emerald' | 'sky'
}) {
  const active = accent === 'emerald' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-sky-500/20 text-sky-300'
  return (
    <div className="flex items-center gap-1 rounded-md border border-border/60 bg-background/70 p-0.5">
      <span className="px-1.5 text-[9px] uppercase tracking-wider text-muted-foreground">{label}</span>
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={`px-2 py-1 rounded text-[10px] uppercase tracking-wider transition-colors ${
            value === o.key ? active : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
