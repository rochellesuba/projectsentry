'use client'

import { useMemo } from 'react'
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, YAxis } from 'recharts'
import { Star, X, Pin } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { useWatchlist } from '@/store/watchlist-store'
import { formatPct, formatPrice, scoreColor } from '@/lib/format'

export function WatchlistPanel() {
  const snapshot = useMarketStore((s) => s.snapshot)
  const watchlist = useWatchlist((s) => s.symbols)
  const remove = useWatchlist((s) => s.remove)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)

  const watchedCoins = useMemo(() => {
    if (!snapshot) return []
    return watchlist
      .map((sym) => snapshot.coins.find((c) => c.symbol === sym))
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
  }, [snapshot, watchlist])

  if (watchedCoins.length === 0) {
    return (
      <section className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
          <Pin className="size-4 text-amber-400" />
          <h2 className="text-sm font-semibold tracking-tight">Watchlist</h2>
          <span className="text-xs text-muted-foreground">pin coins for side-by-side monitoring</span>
        </div>
        <div className="px-4 py-8 text-center text-xs text-muted-foreground">
          Click the <Star className="inline-block size-3" /> icon next to any coin in the radar or screener to add it to your watchlist.
        </div>
      </section>
    )
  }

  return (
    <section className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
        <Pin className="size-4 text-amber-400" />
        <h2 className="text-sm font-semibold tracking-tight">Watchlist</h2>
        <span className="text-xs text-muted-foreground">{watchedCoins.length} coin{watchedCoins.length === 1 ? '' : 's'} · side-by-side</span>
      </div>
      <div className="grid gap-3 p-3 md:grid-cols-2 xl:grid-cols-3">
        {watchedCoins.map((c) => (
          <MiniCoinCard
            key={c.symbol}
            symbol={c.symbol}
            name={c.name}
            price={c.price}
            change24h={c.change24h}
            score={c.breakoutScore}
            dir={c.breakoutDir}
            ema100={c.ema100}
            ema200={c.ema200}
            recentHigh={c.recentHigh}
            recentLow={c.recentLow}
            spark={c.spark}
            volumeSpike={c.volumeSpike}
            tier={c.tier}
            onRemove={() => remove(c.symbol)}
            onClick={() => setDetailSymbol(c.symbol)}
          />
        ))}
      </div>
    </section>
  )
}

function MiniCoinCard({ symbol, name, price, change24h, score, dir, ema100, ema200, recentHigh, recentLow, spark, volumeSpike, tier, onRemove, onClick }: {
  symbol: string; name: string; price: number; change24h: number; score: number
  dir: 'long' | 'short' | 'neutral'; ema100: number; ema200: number
  recentHigh: number; recentLow: number; spark: number[]; volumeSpike?: number
  tier?: 'large' | 'meme' | 'small'; onRemove: () => void; onClick: () => void
}) {
  const tierLabel = tier === 'meme' ? 'M' : tier === 'small' ? 'S' : 'L'
  const tierCls = tier === 'meme' ? 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30'
    : tier === 'small' ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
    : 'bg-zinc-500/15 text-zinc-300 border-zinc-500/30'
  const chartData = (spark && spark.length > 0) ? spark.map((c, i) => ({ i, c })) : []
  const lastClose = (spark && spark.length > 0) ? spark[spark.length - 1] : price

  return (
    <div className="rounded-lg border border-border/60 bg-background/60 overflow-hidden hover:border-emerald-500/40 transition-colors group">
      <div className="px-3 py-2 flex items-center gap-2 border-b border-border/40">
        <button onClick={onClick} className="flex items-center gap-2 flex-1 min-w-0 text-left">
          <span className="font-semibold text-sm">{symbol}</span>
          <span className={`px-1 py-0 rounded border text-[9px] font-mono ${tierCls}`} title={tier}>{tierLabel}</span>
          <span className="text-[10px] text-muted-foreground truncate">{name}</span>
        </button>
        <button onClick={onRemove} className="size-6 rounded-md hover:bg-accent/30 flex items-center justify-center text-muted-foreground hover:text-rose-300" title="Remove from watchlist" aria-label={`remove ${symbol} from watchlist`}>
          <X className="size-3.5" />
        </button>
      </div>
      <div className="px-3 py-2 flex items-baseline justify-between">
        <div>
          <div className="font-mono text-base font-semibold">${formatPrice(price)}</div>
          <div className={`text-[10px] ${change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{formatPct(change24h)}</div>
        </div>
        <div className="text-right">
          <div className={`text-sm font-semibold ${scoreColor(score)}`}>{score > 0 ? '+' : ''}{score.toFixed(0)}</div>
          <div className={`text-[9px] uppercase tracking-wider ${dir === 'long' ? 'text-emerald-300' : dir === 'short' ? 'text-rose-300' : 'text-amber-300'}`}>{dir}</div>
        </div>
      </div>
      <div className="h-[80px] px-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 4, right: 6, bottom: 0, left: 6 }}>
            <defs>
              <linearGradient id={`grad-${symbol}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={change24h >= 0 ? '#34d399' : '#fb7185'} stopOpacity={0.4} />
                <stop offset="100%" stopColor={change24h >= 0 ? '#34d399' : '#fb7185'} stopOpacity={0} />
              </linearGradient>
            </defs>
            <YAxis hide domain={['auto', 'auto']} />
            <ReferenceLine y={ema100} stroke="#22d3ee" strokeOpacity={0.5} strokeDasharray="3 3" />
            <ReferenceLine y={ema200} stroke="#e879f9" strokeOpacity={0.5} strokeDasharray="3 3" />
            <ReferenceLine y={recentHigh} stroke="#34d399" strokeOpacity={0.3} strokeDasharray="1 4" />
            <ReferenceLine y={recentLow} stroke="#fb7185" strokeOpacity={0.3} strokeDasharray="1 4" />
            <Area type="monotone" dataKey="c" stroke={change24h >= 0 ? '#34d399' : '#fb7185'} strokeWidth={1.4} fill={`url(#grad-${symbol})`} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="px-3 py-2 border-t border-border/40 grid grid-cols-3 gap-2 text-[10px]">
        <div>
          <div className="text-muted-foreground">EMA100</div>
          <div className={`font-mono ${lastClose > ema100 ? 'text-emerald-300' : 'text-rose-300'}`}>{lastClose > ema100 ? '↑' : '↓'}</div>
        </div>
        <div>
          <div className="text-muted-foreground">EMA200</div>
          <div className={`font-mono ${lastClose > ema200 ? 'text-emerald-300' : 'text-rose-300'}`}>{lastClose > ema200 ? '↑' : '↓'}</div>
        </div>
        <div>
          <div className="text-muted-foreground">Vol Spike</div>
          <div className={`font-mono ${volumeSpike && volumeSpike > 2.5 ? 'text-amber-300' : 'text-muted-foreground'}`}>{volumeSpike ? `${volumeSpike.toFixed(1)}x` : '—'}</div>
        </div>
      </div>
    </div>
  )
}
