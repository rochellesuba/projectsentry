'use client'

import { useEffect, useState, useMemo } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line,
  ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { History, TrendingUp, Target, Award, Clock } from 'lucide-react'
import { formatPrice, formatPct, formatRelative } from '@/lib/format'

type BacktestData = {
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
  message?: string
}

export function BacktestPanel({ symbol }: { symbol: string }) {
  const [data, setData] = useState<BacktestData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const tick = async () => {
      try {
        const res = await fetch(`/api/backtest?symbol=${symbol}`, { cache: 'no-store' })
        if (!res.ok) throw new Error('API error')
        const d = await res.json()
        if (!cancelled) setData(d)
      } catch {
        // silent
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    tick()
    const id = setInterval(tick, 10000)
    return () => { cancelled = true; clearInterval(id) }
  }, [symbol])

  const chartData = useMemo(() => {
    if (!data?.history) return []
    return data.history.map((h) => ({
      ts: h.ts,
      price: h.price,
      score: h.score,
      isLongSignal: h.score >= 35,
      isShortSignal: h.score <= -35,
    }))
  }, [data])

  const bucketStats = useMemo(() => {
    if (!data?.history || data.history.length < 12) return []
    const LOOKAHEAD = 12
    const buckets = [
      { label: '< -50', range: [-100, -50] as [number, number], longs: 0, wins: 0, total: 0 },
      { label: '-50 to -35', range: [-50, -35] as [number, number], longs: 0, wins: 0, total: 0 },
      { label: '-35 to 0', range: [-35, 0] as [number, number], longs: 0, wins: 0, total: 0 },
      { label: '0 to +35', range: [0, 35] as [number, number], longs: 0, wins: 0, total: 0 },
      { label: '+35 to +50', range: [35, 50] as [number, number], longs: 0, wins: 0, total: 0 },
      { label: '> +50', range: [50, 100] as [number, number], longs: 0, wins: 0, total: 0 },
    ]
    for (let i = 0; i < data.history.length - LOOKAHEAD; i++) {
      const s = data.history[i]
      const future = data.history[i + LOOKAHEAD]
      const movePct = ((future.price - s.price) / s.price) * 100
      for (const b of buckets) {
        if (s.score >= b.range[0] && s.score < b.range[1]) {
          b.total++
          if (s.score >= 35 && movePct > 0) b.wins++
          else if (s.score <= -35 && movePct < 0) b.wins++
          else if (s.score >= 0 && movePct > 0) b.wins++
          else if (s.score < 0 && movePct < 0) b.wins++
        }
      }
    }
    return buckets.map((b) => ({
      label: b.label,
      winRate: b.total > 0 ? (b.wins / b.total) * 100 : 0,
      count: b.total,
    }))
  }, [data])

  if (loading && !data) {
    return (
      <div className="px-4 py-12 text-center text-xs text-muted-foreground">
        <History className="size-5 mx-auto mb-2 animate-pulse text-emerald-400" />
        Loading backtest data...
      </div>
    )
  }

  if (!data || data.sampleCount === 0) {
    return (
      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
        <History className="size-5 mx-auto mb-2 text-muted-foreground" />
        <p className="mb-2">No backtest history yet for <span className="font-mono font-semibold text-foreground">${symbol}</span>.</p>
        <p className="text-[10px] max-w-md mx-auto">{data?.message || 'Samples are collected every 5 minutes. Check back after the engine has been running for at least 1 hour to see meaningful win-rate stats.'}</p>
      </div>
    )
  }

  const s = data.stats
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Long win rate</div>
          <div className="text-lg font-bold text-emerald-300">
            {s.longWinRate !== null ? `${s.longWinRate.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[10px] text-muted-foreground">{s.longWins}/{s.longSignals} signals</div>
        </div>
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Short win rate</div>
          <div className="text-lg font-bold text-rose-300">
            {s.shortWinRate !== null ? `${s.shortWinRate.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[10px] text-muted-foreground">{s.shortWins}/{s.shortSignals} signals</div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Avg move (long, 1h)</div>
          <div className={`text-lg font-bold ${s.avgMoveLong !== null && s.avgMoveLong >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {s.avgMoveLong !== null ? `${s.avgMoveLong >= 0 ? '+' : ''}${s.avgMoveLong.toFixed(3)}%` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Avg move (short, 1h)</div>
          <div className={`text-lg font-bold ${s.avgMoveShort !== null && s.avgMoveShort <= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {s.avgMoveShort !== null ? `${s.avgMoveShort >= 0 ? '+' : ''}${s.avgMoveShort.toFixed(3)}%` : '—'}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border/60 bg-background/60 p-3">
        <div className="flex items-center gap-2 mb-3 text-[11px] text-muted-foreground flex-wrap">
          <TrendingUp className="size-3.5 text-emerald-400" />
          <span>Price + breakout score history ({data.sampleCount} samples)</span>
          <span className="ml-auto flex items-center gap-2">
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-cyan-300" /> price</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-amber-400" /> score</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-2 bg-emerald-500/30" /> long signal</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-2 bg-rose-500/30" /> short signal</span>
          </span>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" />
            <XAxis dataKey="ts" tickFormatter={(t) => formatRelative(t)} tick={{ fontSize: 9, fill: '#888' }} minTickGap={40} stroke="#444" />
            <YAxis yAxisId="price" domain={['auto', 'auto']} tickFormatter={(v) => formatPrice(v)} tick={{ fontSize: 9, fill: '#888' }} stroke="#444" width={56} orientation="right" />
            <YAxis yAxisId="score" domain={[-100, 100]} tick={{ fontSize: 9, fill: '#888' }} stroke="#444" width={32} orientation="left" />
            <Tooltip
              contentStyle={{ background: 'rgba(15,15,15,0.92)', border: '1px solid #444', borderRadius: 8, fontSize: 11 }}
              labelFormatter={(t) => new Date(Number(t)).toLocaleString()}
              formatter={(value: any, name: string) => {
                if (name === 'price') return [`$${formatPrice(Number(value))}`, name]
                if (name === 'score') return [`${Number(value) > 0 ? '+' : ''}${Number(value).toFixed(0)}`, name]
                return [value, name]
              }}
            />
            <ReferenceLine yAxisId="score" y={35} stroke="#34d399" strokeDasharray="2 4" strokeOpacity={0.4} />
            <ReferenceLine yAxisId="score" y={-35} stroke="#fb7185" strokeDasharray="2 4" strokeOpacity={0.4} />
            <ReferenceLine yAxisId="score" y={0} stroke="#888" strokeOpacity={0.3} />
            {chartData.map((d, i) => d.isLongSignal ? <ReferenceArea key={`l-${i}`} yAxisId="score" x1={d.ts} x2={d.ts + 300000} y1={35} y2={100} fill="#34d399" fillOpacity={0.15} /> : null)}
            {chartData.map((d, i) => d.isShortSignal ? <ReferenceArea key={`s-${i}`} yAxisId="score" x1={d.ts} x2={d.ts + 300000} y1={-100} y2={-35} fill="#fb7185" fillOpacity={0.15} /> : null)}
            <Line yAxisId="price" type="monotone" dataKey="price" stroke="#22d3ee" strokeWidth={1.5} dot={false} isAnimationActive={false} name="price" />
            <Line yAxisId="score" type="monotone" dataKey="score" stroke="#fbbf24" strokeWidth={1.2} dot={false} isAnimationActive={false} name="score" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {bucketStats.length > 0 && (
        <div className="rounded-lg border border-border/60 bg-background/60 p-3">
          <div className="flex items-center gap-2 mb-3 text-[11px] text-muted-foreground">
            <Award className="size-3.5 text-amber-400" />
            <span>Win rate by score bucket (price moved in predicted direction 1h later)</span>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={bucketStats} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" />
              <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#888' }} stroke="#444" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#888' }} stroke="#444" width={32} />
              <Tooltip
                contentStyle={{ background: 'rgba(15,15,15,0.92)', border: '1px solid #444', borderRadius: 8, fontSize: 11 }}
                formatter={(value: any, _name: string, props: any) => [`${Number(value).toFixed(1)}% (${props.payload.count} samples)`, 'win rate']}
              />
              <ReferenceLine y={50} stroke="#888" strokeDasharray="2 4" strokeOpacity={0.4} label={{ value: '50% (random)', fontSize: 9, fill: '#888', position: 'right' }} />
              <Bar dataKey="winRate" radius={[4, 4, 0, 0]}>
                {bucketStats.map((b, i) => (
                  <Cell key={i} fill={b.winRate >= 60 ? '#34d399' : b.winRate >= 50 ? '#fbbf24' : '#fb7185'} fillOpacity={b.count > 0 ? 0.8 : 0.2} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="text-[10px] text-muted-foreground flex items-center gap-3 flex-wrap">
        <span className="flex items-center gap-1"><Clock className="size-3" /> {data.sampleCount} samples</span>
        {data.oldestSampleTs && <span>oldest: {formatRelative(data.oldestSampleTs)}</span>}
        {data.newestSampleTs && <span>newest: {formatRelative(data.newestSampleTs)}</span>}
        <span className="ml-auto">win = price moved in predicted direction 1h after signal · samples every 5 min</span>
      </div>
    </div>
  )
}
