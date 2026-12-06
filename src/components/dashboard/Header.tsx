'use client'

import { useEffect, useState } from 'react'
import { Activity, Radio, TrendingUp, Wifi, Loader2, Clock } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { formatTime, formatRelative } from '@/lib/format'
import { AlertBellButton } from '@/hooks/use-breakout-alerts'

export function Header() {
  const snapshot = useMarketStore((s) => s.snapshot)
  const [clock, setClock] = useState(() => formatTime(Date.now()))
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => {
      setClock(formatTime(Date.now()))
      setNow(Date.now())
    }, 1000)
    return () => clearInterval(id)
  }, [])

  const totalCoins = snapshot?.coins?.length ?? 0
  const longCount = snapshot?.breakoutLong?.length ?? 0
  const shortCount = snapshot?.breakoutShort?.length ?? 0
  const feedCount = (snapshot?.sentimentFeed?.length ?? 0) + (snapshot?.socialFeed?.length ?? 0)
  const largeCount = snapshot?.coins?.filter((c) => c.tier === 'large').length ?? 0
  const memeCount = snapshot?.coins?.filter((c) => c.tier === 'meme').length ?? 0
  const smallCount = snapshot?.coins?.filter((c) => c.tier === 'small').length ?? 0
  const dataStatus = snapshot?.dataStatus ?? 'bootstrapping'
  const snapshotAge = snapshot?.ts ? now - snapshot.ts : null
  const isStale = snapshotAge !== null && snapshotAge > 10_000
  const isLive = dataStatus === 'live' && !isStale

  const statusBadge = (() => {
    if (dataStatus.startsWith('error')) {
      return {
        text: 'ERROR',
        icon: <Wifi className="size-3.5" />,
        className: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
      }
    }
    if (isStale && snapshot) {
      return {
        text: `STALE · ${formatRelative(snapshot.ts)}`,
        icon: <Clock className="size-3.5" />,
        className: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      }
    }
    if (isLive) {
      const source = snapshot?.source || 'bitget'
      const provider = source === 'bitget' ? 'BITGET PERP' : source.toUpperCase()
      return {
        text: `LIVE · ${provider}`,
        icon: <Wifi className="size-3.5" />,
        className:
          source === 'okx'
            ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300'
            : source === 'binance'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      }
    }
    return {
      text: 'BOOTSTRAPPING…',
      icon: <Loader2 className="size-3.5 animate-spin" />,
      className: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    }
  })()

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto max-w-[1600px] px-4 md:px-6 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="size-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <TrendingUp className="size-5 text-emerald-400" />
            </div>
            <span className={`absolute -top-0.5 -right-0.5 size-2.5 rounded-full ${isLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400 animate-pulse'}`} />
          </div>
          <div className="leading-tight">
            <div className="font-semibold tracking-tight text-foreground">SentryPulse</div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              breakout intelligence
            </div>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-5 text-xs">
          <Stat label="Universe" value={`${totalCoins} coins`} sub={`${largeCount}L · ${memeCount}M · ${smallCount}S`} />
          <Stat label="Long Radar" value={`${longCount}`} valueClass="text-emerald-400" />
          <Stat label="Short Radar" value={`${shortCount}`} valueClass="text-rose-400" />
          <Stat label="Signals" value={`${feedCount}`} />
        </div>

        <div className="ml-auto flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="size-3.5" />
            <span>{clock} SGT</span>
          </div>
          <AlertBellButton />
          <div className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${statusBadge.className}`}>
            {statusBadge.icon}
            <span className="hidden sm:inline">{statusBadge.text}</span>
            {isLive && <Radio className="size-3.5 animate-pulse" />}
          </div>
        </div>
      </div>
    </header>
  )
}

function Stat({ label, value, valueClass = 'text-foreground', sub }: { label: string; value: string; valueClass?: string; sub?: string }) {
  return (
    <div className="leading-tight">
      <div className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{label}</div>
      <div className={`font-medium ${valueClass}`}>{value}</div>
      {sub && <div className="text-[9px] text-muted-foreground">{sub}</div>}
    </div>
  )
}
