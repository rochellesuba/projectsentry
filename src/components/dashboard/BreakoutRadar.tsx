'use client'

import { useState, useMemo } from 'react'
import { Radar, TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, Zap, Star } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { useWatchlist } from '@/store/watchlist-store'
import { formatPct, formatPrice, scoreColor } from '@/lib/format'
import type { BreakoutRow } from '@/lib/market-types'

const tierBadge = (tier?: string) => {
  if (tier === 'meme') return { label: 'M', cls: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30', tip: 'meme' }
  if (tier === 'small') return { label: 'S', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30', tip: 'small cap' }
  return { label: 'L', cls: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30', tip: 'large cap' }
}

type TierTab = 'all' | 'large' | 'meme' | 'small'

export function BreakoutRadar() {
  const snapshot = useMarketStore((s) => s.snapshot)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)
  const allLongs = snapshot?.breakoutLong ?? []
  const allShorts = snapshot?.breakoutShort ?? []
  const [tierTab, setTierTab] = useState<TierTab>('all')

  const longs = useMemo(
    () => (tierTab === 'all' ? allLongs : allLongs.filter((r) => r.tier === tierTab)),
    [allLongs, tierTab]
  )
  const shorts = useMemo(
    () => (tierTab === 'all' ? allShorts : allShorts.filter((r) => r.tier === tierTab)),
    [allShorts, tierTab]
  )

  const tabs: Array<{ id: TierTab; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'large', label: 'Large' },
    { id: 'meme', label: 'Meme' },
    { id: 'small', label: 'Small' },
  ]

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Radar className="size-4 text-emerald-400" />
        <h2 className="text-sm font-semibold tracking-tight">Breakout Radar</h2>
        <span className="text-xs text-muted-foreground">confluence-ranked next breakouts</span>
        <div className="ml-auto flex items-center gap-1 rounded-md border border-border/60 bg-background/70 p-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTierTab(t.id)}
              className={`px-2 py-1 rounded text-[10px] uppercase tracking-wider transition-colors ${
                tierTab === t.id
                  ? t.id === 'meme'
                    ? 'bg-fuchsia-500/20 text-fuchsia-300'
                    : t.id === 'small'
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <RadarCard title="Long Breakout Candidates" subtitle="closest to breaking recent highs" icon={<TrendingUp className="size-4 text-emerald-400" />} accent="emerald" rows={longs} onSelect={setDetailSymbol} />
        <RadarCard title="Short Breakout Candidates" subtitle="closest to breaking recent lows" icon={<TrendingDown className="size-4 text-rose-400" />} accent="rose" rows={shorts} onSelect={setDetailSymbol} />
      </div>
    </section>
  )
}

function RadarCard({ title, subtitle, icon, accent, rows, onSelect }: {
  title: string
  subtitle: string
  icon: React.ReactNode
  accent: 'emerald' | 'rose'
  rows: BreakoutRow[]
  onSelect: (sym: string) => void
}) {
  const accentBar = accent === 'emerald' ? 'bg-emerald-500' : 'bg-rose-500'
  const accentTrack = accent === 'emerald' ? 'bg-emerald-950/60' : 'bg-rose-950/60'
  const watchlist = useWatchlist((s) => s.symbols)
  const toggle = useWatchlist((s) => s.toggle)

  return (
    <div className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
        {icon}
        <div className="leading-tight">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-[11px] text-muted-foreground">{subtitle}</div>
        </div>
        <span className="ml-auto text-[10px] text-muted-foreground">{rows.length} candidates</span>
      </div>
      <ul className="divide-y divide-border/40 max-h-[640px] overflow-y-auto custom-scrollbar">
        {rows.length === 0 && (
          <li className="px-4 py-6 text-center text-xs text-muted-foreground">
            waiting for first snapshot…
          </li>
        )}
        {rows.map((r) => {
          const abs = Math.abs(r.score)
          const DirIcon = accent === 'emerald' ? ArrowUpRight : ArrowDownRight
          const tb = tierBadge(r.tier)
          const isPinned = watchlist.includes(r.symbol)
          return (
            <li key={r.symbol}>
              <div
                onClick={() => onSelect(r.symbol)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(r.symbol) }}
                className="w-full text-left px-4 py-3 hover:bg-accent/30 transition-colors group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="size-8 rounded-lg bg-background/80 border border-border/60 flex items-center justify-center text-xs font-bold">
                    {r.symbol.slice(0, 3)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-medium text-sm">{r.symbol}</span>
                      <span className={`px-1 py-0 rounded border text-[9px] font-mono ${tb.cls}`} title={tb.tip}>
                        {tb.label}
                      </span>
                      <span className="text-[11px] text-muted-foreground truncate">{r.name}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      ${formatPrice(r.price)}
                      <span className={`ml-2 ${r.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {formatPct(r.change24h)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`text-sm font-semibold ${scoreColor(r.score)}`}>
                      {r.score > 0 ? '+' : ''}{r.score.toFixed(0)}
                    </div>
                    <div className="flex items-center gap-1 justify-end text-[10px] text-muted-foreground">
                      <DirIcon className="size-3" />
                      {(accent === 'emerald' ? r.distHigh : r.distLow) * 100 >= 0
                        ? `${((accent === 'emerald' ? r.distHigh : r.distLow) * 100).toFixed(2)}% to ${accent === 'emerald' ? 'high' : 'low'}`
                        : '—'}
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); toggle(r.symbol) }}
                    title={isPinned ? 'Remove from watchlist' : 'Add to watchlist'}
                    className={`size-7 rounded-md border flex items-center justify-center transition-colors ${
                      isPinned
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-border/60 bg-background/70 text-muted-foreground hover:text-amber-300 hover:border-amber-500/30 opacity-0 group-hover:opacity-100'
                    }`}
                    aria-label={`toggle ${r.symbol} in watchlist`}
                  >
                    <Star className={`size-3.5 ${isPinned ? 'fill-amber-300' : ''}`} />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className={`h-1.5 flex-1 rounded-full ${accentTrack} overflow-hidden`}>
                    <div className={`h-full ${accentBar} transition-all duration-500`} style={{ width: `${Math.min(100, abs)}%` }} />
                  </div>
                  <div className="flex gap-1 text-[9px]">
                    {r.unmitBullIfvg > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                        IFVG×{r.unmitBullIfvg}
                      </span>
                    )}
                    {r.unmitBearIfvg > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/20">
                        IFVG×{r.unmitBearIfvg}
                      </span>
                    )}
                    {r.volumeSpike && r.volumeSpike > 2.5 && (
                      <span
                        className="px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 font-medium"
                        style={{
                          background: r.volumeSpike > 5 ? 'rgba(251,191,36,0.20)' : 'rgba(251,191,36,0.10)',
                          color: '#fbbf24',
                          borderColor: r.volumeSpike > 5 ? 'rgba(251,191,36,0.40)' : 'rgba(251,191,36,0.25)',
                        }}
                        title={`1m volume is ${r.volumeSpike.toFixed(1)}x the 20-period average`}
                      >
                        <Zap className="size-2.5" />
                        VOL×{r.volumeSpike.toFixed(1)}
                      </span>
                    )}
                    {typeof r.fundingRate === 'number' && Math.abs(r.fundingRate) > 0.0002 && (
                      <span
                        className="px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 font-medium"
                        style={{
                          background: r.fundingRate > 0 ? 'rgba(251,113,133,0.15)' : 'rgba(52,211,153,0.15)',
                          color: r.fundingRate > 0 ? '#fb7185' : '#34d399',
                          borderColor: r.fundingRate > 0 ? 'rgba(251,113,133,0.30)' : 'rgba(52,211,153,0.30)',
                        }}
                        title={`Funding rate ${(r.fundingRate * 100).toFixed(4)}% per 8h — ${r.fundingRate > 0 ? 'longs pay shorts (crowded long)' : 'shorts pay longs (crowded short)'}`}
                      >
                        FR {(r.fundingRate * 100).toFixed(3)}%
                      </span>
                    )}
                    {typeof r.oiChangePct === 'number' && Math.abs(r.oiChangePct) > 5 && (
                      <span
                        className="px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 font-medium"
                        style={{
                          background: r.oiChangePct > 0 ? 'rgba(56,189,248,0.15)' : 'rgba(148,163,184,0.15)',
                          color: r.oiChangePct > 0 ? '#38bdf8' : '#94a3b8',
                          borderColor: r.oiChangePct > 0 ? 'rgba(56,189,248,0.30)' : 'rgba(148,163,184,0.30)',
                        }}
                        title={`Open interest ${r.oiChangePct > 0 ? 'up' : 'down'} ${Math.abs(r.oiChangePct).toFixed(1)}% in last hour${r.oiChangePct > 0 ? ' (positions building)' : ' (positions unwinding)'}`}
                      >
                        OI {r.oiChangePct > 0 ? '↑' : '↓'}{Math.abs(r.oiChangePct).toFixed(0)}%
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
