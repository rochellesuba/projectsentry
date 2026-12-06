'use client'

import { Crosshair, TrendingUp, TrendingDown } from 'lucide-react'
import { formatPrice } from '@/lib/format'
import { computeConfluenceEntries, type ConfluenceEntry } from '@/lib/confluence'
import type { CoinDetail } from '@/lib/market-types'

function qualityStyle(q: ConfluenceEntry['quality']) {
  if (q === 'Strong') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  if (q === 'Moderate') return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
  return 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30'
}

function EntryRow({ entry }: { entry: ConfluenceEntry }) {
  const isLong = entry.side === 'long'
  const accent = isLong ? 'text-emerald-300' : 'text-rose-300'
  return (
    <div className="rounded-md border border-border/50 bg-background/40 p-2 space-y-1.5">
      <div className="flex items-center justify-between">
        <span className={`font-mono text-sm font-bold ${accent}`}>${formatPrice(entry.entry)}</span>
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${qualityStyle(entry.quality)}`}>
          {entry.quality}
        </span>
      </div>
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>{entry.distancePct >= 0 ? '' : '-'}{Math.abs(entry.distancePct).toFixed(2)}% from price</span>
        <span className={entry.riskReward >= 2 ? 'text-emerald-300' : entry.riskReward >= 1 ? 'text-amber-300' : 'text-zinc-400'}>
          R:R {entry.riskReward.toFixed(1)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1 text-[10px] font-mono">
        <div className="flex justify-between">
          <span className="text-muted-foreground">stop</span>
          <span className="text-rose-300/80">${formatPrice(entry.stop)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">target</span>
          <span className="text-emerald-300/80">${formatPrice(entry.target)}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {entry.factors.map((f) => (
          <span key={f} className="text-[9px] px-1 py-0.5 rounded bg-muted/40 text-muted-foreground border border-border/40">
            {f}
          </span>
        ))}
      </div>
    </div>
  )
}

export function ConfluenceEntries({ detail }: { detail: CoinDetail }) {
  const { long, short } = computeConfluenceEntries(detail)

  if (long.length === 0 && short.length === 0) {
    return (
      <div className="rounded-lg border border-border/60 bg-background/60 p-3">
        <div className="flex items-center gap-2 mb-2">
          <Crosshair className="size-3.5 text-amber-400" />
          <span className="text-xs font-medium">Confluence Entry Targets</span>
        </div>
        <p className="text-[11px] text-muted-foreground">No clustered support/resistance levels in range — waiting for cleaner confluence.</p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-border/60 bg-background/60 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <Crosshair className="size-3.5 text-amber-400" />
        <span className="text-xs font-medium">Confluence Entry Targets</span>
        <span className="ml-auto text-[9px] text-muted-foreground">support / resistance clusters</span>
      </div>

      {long.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
            <TrendingUp className="size-3" /> LONG · buy at support
          </div>
          {long.map((e, i) => <EntryRow key={`l-${i}`} entry={e} />)}
        </div>
      )}

      {short.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-rose-300">
            <TrendingDown className="size-3" /> SHORT · sell at resistance
          </div>
          {short.map((e, i) => <EntryRow key={`s-${i}`} entry={e} />)}
        </div>
      )}
    </div>
  )
}
