'use client'

import { useMemo, useState } from 'react'
import { Filter, ArrowUpDown, Star } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { useWatchlist } from '@/store/watchlist-store'
import { formatPct, formatPrice, scoreColor, scoreBg, dirLabel } from '@/lib/format'
import type { CoinRow } from '@/lib/market-types'

function WatchlistStar({ symbol }: { symbol: string }) {
  const symbols = useWatchlist((s) => s.symbols)
  const toggle = useWatchlist((s) => s.toggle)
  const isPinned = symbols.includes(symbol)
  return (
    <button
      onClick={(e) => { e.stopPropagation(); toggle(symbol) }}
      title={isPinned ? 'Remove from watchlist' : 'Add to watchlist'}
      className={`size-6 rounded-md border flex items-center justify-center transition-colors ${
        isPinned
          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
          : 'border-border/40 bg-background/40 text-muted-foreground hover:text-amber-300 hover:border-amber-500/30 opacity-0 group-hover:opacity-100'
      }`}
      aria-label={`toggle ${symbol} in watchlist`}
    >
      <Star className={`size-3 ${isPinned ? 'fill-amber-300' : ''}`} />
    </button>
  )
}

type SortKey = 'breakoutScore' | 'change24h' | 'price' | 'distHigh' | 'distLow' | 'symbol'
type SignalFilter = 'all' | 'long' | 'short' | 'neutral' | 'bull-aligned' | 'bear-aligned'
type TierFilter = 'all' | 'large' | 'meme' | 'small'

const tierBadge = (tier?: string) => {
  if (tier === 'meme') return { label: 'M', cls: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30', tip: 'meme' }
  if (tier === 'small') return { label: 'S', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30', tip: 'small cap' }
  return { label: 'L', cls: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30', tip: 'large cap' }
}

export function CoinScreener() {
  const snapshot = useMarketStore((s) => s.snapshot)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)
  const detailSymbol = useMarketStore((s) => s.detailSymbol)
  const coins = snapshot?.coins ?? []

  const [sortKey, setSortKey] = useState<SortKey>('breakoutScore')
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc')
  const [signalFilter, setSignalFilter] = useState<SignalFilter>('all')
  const [tierFilter, setTierFilter] = useState<TierFilter>('all')
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    let arr = [...coins]
    if (search.trim()) {
      const q = search.trim().toUpperCase()
      arr = arr.filter((c) => c.symbol.includes(q) || c.name.toUpperCase().includes(q))
    }
    if (signalFilter === 'long') arr = arr.filter((c) => c.breakoutDir === 'long')
    else if (signalFilter === 'short') arr = arr.filter((c) => c.breakoutDir === 'short')
    else if (signalFilter === 'neutral') arr = arr.filter((c) => c.breakoutDir === 'neutral')
    else if (signalFilter === 'bull-aligned') arr = arr.filter((c) => c.emaAligned === 'bull')
    else if (signalFilter === 'bear-aligned') arr = arr.filter((c) => c.emaAligned === 'bear')
    if (tierFilter !== 'all') arr = arr.filter((c) => c.tier === tierFilter)

    arr.sort((a, b) => {
      let av: number | string = a[sortKey]
      let bv: number | string = b[sortKey]
      if (typeof av === 'string' && typeof bv === 'string') {
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av)
      }
      av = av as number
      bv = bv as number
      return sortDir === 'asc' ? av - bv : bv - av
    })
    return arr
  }, [coins, signalFilter, tierFilter, search, sortKey, sortDir])

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortKey(k)
      setSortDir('desc')
    }
  }

  return (
    <section className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border/60 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-emerald-400" />
          <h2 className="text-sm font-semibold tracking-tight">Coin Screener</h2>
          <span className="text-xs text-muted-foreground">EMA100/200 · IFVG · supply/demand</span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="search symbol…"
            className="h-8 w-36 rounded-md border border-border/60 bg-background/70 px-2.5 text-xs outline-none focus:border-emerald-500/50"
          />
          <div className="flex items-center gap-1 rounded-md border border-border/60 bg-background/70 p-0.5">
            {(['all', 'large', 'meme', 'small'] as TierFilter[]).map((t) => (
              <button
                key={t}
                onClick={() => setTierFilter(t)}
                className={`px-2 py-1 rounded text-[10px] uppercase tracking-wider transition-colors ${
                  tierFilter === t ? 'bg-sky-500/20 text-sky-300' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t === 'all' ? 'All Tiers' : t}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-md border border-border/60 bg-background/70 p-0.5">
            {(['all', 'long', 'short', 'neutral', 'bull-aligned', 'bear-aligned'] as SignalFilter[]).map((f) => (
              <button
                key={f}
                onClick={() => setSignalFilter(f)}
                className={`px-2 py-1 rounded text-[10px] uppercase tracking-wider transition-colors ${
                  signalFilter === f ? 'bg-emerald-500/20 text-emerald-300' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {f.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-[0.12em] text-muted-foreground border-b border-border/60">
              <th className="px-3 py-2"><SortBtn label="Coin" onClick={() => toggleSort('symbol')} active={sortKey === 'symbol'} dir={sortDir} /></th>
              <th className="px-3 py-2 text-right">Spark (30m)</th>
              <th className="px-3 py-2 text-right"><SortBtn label="Price" onClick={() => toggleSort('price')} active={sortKey === 'price'} dir={sortDir} /></th>
              <th className="px-3 py-2 text-right"><SortBtn label="24h" onClick={() => toggleSort('change24h')} active={sortKey === 'change24h'} dir={sortDir} /></th>
              <th className="px-3 py-2 text-center">EMA Align</th>
              <th className="px-3 py-2 text-center">IFVG</th>
              <th className="px-3 py-2 text-center">S/D Zones</th>
              <th className="px-3 py-2 text-right"><SortBtn label="→ High" onClick={() => toggleSort('distHigh')} active={sortKey === 'distHigh'} dir={sortDir} /></th>
              <th className="px-3 py-2 text-right"><SortBtn label="→ Low" onClick={() => toggleSort('distLow')} active={sortKey === 'distLow'} dir={sortDir} /></th>
              <th className="px-3 py-2 text-right"><SortBtn label="Score" onClick={() => toggleSort('breakoutScore')} active={sortKey === 'breakoutScore'} dir={sortDir} /></th>
              <th className="px-3 py-2 text-center">Signal</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={11} className="px-3 py-10 text-center text-xs text-muted-foreground">no coins match your filter</td></tr>
            )}
            {filtered.map((c) => (
              <tr
                key={c.symbol}
                onClick={() => setDetailSymbol(c.symbol)}
                className={`group cursor-pointer border-b border-border/30 hover:bg-accent/30 transition-colors ${
                  detailSymbol === c.symbol ? 'bg-emerald-500/5' : ''
                }`}
              >
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <WatchlistStar symbol={c.symbol} />
                    <div className="font-semibold text-foreground">{c.symbol}</div>
                    {(() => {
                      const tb = tierBadge(c.tier)
                      return (
                        <span className={`px-1 py-0 rounded border text-[9px] font-mono ${tb.cls}`} title={tb.tip}>
                          {tb.label}
                        </span>
                      )
                    })()}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">{c.name}</div>
                </td>
                <td className="px-3 py-2"><Sparkline data={c.spark} dir={c.change24h >= 0 ? 'up' : 'down'} /></td>
                <td className="px-3 py-2 text-right font-mono">${formatPrice(c.price)}</td>
                <td className={`px-3 py-2 text-right font-mono ${c.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatPct(c.change24h)}
                </td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                    c.emaAligned === 'bull' ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                    : c.emaAligned === 'bear' ? 'bg-rose-500/10 text-rose-300 border-rose-500/20'
                    : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                  }`}>
                    {c.emaAligned === 'bull' ? 'BULL' : c.emaAligned === 'bear' ? 'BEAR' : 'MIX'}
                  </span>
                  <div className="text-[9px] text-muted-foreground mt-0.5">
                    {c.price > c.ema100 ? '↑' : '↓'}100
                    {c.price > c.ema200 ? ' ↑' : ' ↓'}200
                  </div>
                </td>
                <td className="px-3 py-2 text-center">
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-[10px] text-emerald-300">B {c.unmitBullIfvg}</span>
                    <span className="text-[10px] text-rose-300">S {c.unmitBearIfvg}</span>
                  </div>
                </td>
                <td className="px-3 py-2 text-center">
                  <div className="flex flex-col items-center gap-0.5">
                    <span className="text-[10px] text-rose-300">S {c.supplyZones.length}</span>
                    <span className="text-[10px] text-emerald-300">D {c.demandZones.length}</span>
                  </div>
                </td>
                <td className={`px-3 py-2 text-right font-mono ${c.distHigh < 0.012 ? 'text-emerald-300' : 'text-muted-foreground'}`}>
                  {(c.distHigh * 100).toFixed(2)}%
                </td>
                <td className={`px-3 py-2 text-right font-mono ${c.distLow < 0.012 ? 'text-rose-300' : 'text-muted-foreground'}`}>
                  {(c.distLow * 100).toFixed(2)}%
                </td>
                <td className={`px-3 py-2 text-right font-mono font-semibold ${scoreColor(c.breakoutScore)}`}>
                  {c.breakoutScore > 0 ? '+' : ''}{c.breakoutScore.toFixed(0)}
                </td>
                <td className="px-3 py-2 text-center">
                  <span className={`inline-block px-2 py-0.5 rounded-full border text-[10px] font-medium ${scoreBg(c.breakoutScore)}`}>
                    {dirLabel(c.breakoutDir)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="px-4 py-2 border-t border-border/40 text-[10px] text-muted-foreground flex flex-wrap items-center gap-3">
        <span>{filtered.length} of {coins.length} coins</span>
        <span>· click any row to open the live chart</span>
        <span className="ml-auto flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1"><span className="px-1 rounded border text-[9px] font-mono bg-zinc-500/15 text-zinc-300 border-zinc-500/30">L</span> large</span>
          <span className="flex items-center gap-1"><span className="px-1 rounded border text-[9px] font-mono bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30">M</span> meme</span>
          <span className="flex items-center gap-1"><span className="px-1 rounded border text-[9px] font-mono bg-sky-500/15 text-sky-300 border-sky-500/30">S</span> small</span>
          <span className="size-1.5 rounded-full bg-emerald-400 ml-2" /><span>bull</span>
          <span className="size-1.5 rounded-full bg-rose-400 ml-2" /><span>bear</span>
          <span className="size-1.5 rounded-full bg-amber-400 ml-2" /><span>neutral</span>
        </span>
      </div>
    </section>
  )
}

function SortBtn({ label, onClick, active, dir }: { label: string; onClick: () => void; active: boolean; dir: 'asc' | 'desc' }) {
  return (
    <button onClick={onClick} className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${active ? 'text-emerald-300' : ''}`}>
      {label}
      <ArrowUpDown className={`size-3 ${active ? 'opacity-100' : 'opacity-40'}`} />
      {active && <span className="text-[8px]">{dir === 'desc' ? '↓' : '↑'}</span>}
    </button>
  )
}

function Sparkline({ data, dir }: { data: number[]; dir: 'up' | 'down' }) {
  if (!data || data.length < 2) return <div className="h-6 w-24 text-[10px] text-muted-foreground">—</div>
  const w = 96
  const h = 24
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w
    const y = h - ((v - min) / range) * h
    return `${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
  const color = dir === 'up' ? '#34d399' : '#fb7185'
  const id = `g-${Math.random().toString(36).slice(2, 8)}`
  return (
    <svg width={w} height={h} className="block">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`url(#${id})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}
