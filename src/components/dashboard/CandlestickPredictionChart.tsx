'use client'

import { useEffect, useState, useRef } from 'react'
import { Brain, TrendingUp, TrendingDown, Minus, Zap, Activity, Clock } from 'lucide-react'
import { formatPrice } from '@/lib/format'

type TimeframePrediction = {
  key: string
  label: string
  direction: 'up' | 'down' | 'neutral'
  confidence: number
  currentPrice: number
  projectedMove: number
  targetPrice: number
  projectedCandles: Array<{ t: number; o: number; h: number; l: number; c: number; upperBand: number; lowerBand: number }>
  signals: Array<{ name: string; contribution: number; reason: string }>
  candleCount: number
}

type MTFPrediction = {
  symbol: string
  timeframes: TimeframePrediction[]
}

function PredictionArrowChart({
  projected,
  currentPrice,
  targetPrice,
  projectedMove,
  direction,
}: {
  projected: TimeframePrediction['projectedCandles']
  currentPrice: number
  targetPrice: number
  projectedMove: number
  direction: 'up' | 'down' | 'neutral'
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(800)

  useEffect(() => {
    const updateWidth = () => { if (containerRef.current) setWidth(containerRef.current.clientWidth) }
    updateWidth()
    const ro = new ResizeObserver(updateWidth)
    if (containerRef.current) ro.observe(containerRef.current)
    return () => ro.disconnect()
  }, [])

  const height = 240
  const dirColor = direction === 'up' ? '#34d399' : direction === 'down' ? '#fb7185' : '#fbbf24'
  const dirColorFaint = direction === 'up' ? 'rgba(52,211,153,0.15)' : direction === 'down' ? 'rgba(251,113,133,0.15)' : 'rgba(251,191,36,0.15)'

  if (!Number.isFinite(currentPrice) || !Number.isFinite(targetPrice) || currentPrice <= 0) {
    return <div ref={containerRef} style={{ height }} />
  }

  const absMove = Math.abs(targetPrice - currentPrice)
  const minRange = Math.max(absMove * 5, currentPrice * 0.012)
  const mid = (currentPrice + targetPrice) / 2
  const lo = mid - minRange / 2
  const hi = mid + minRange / 2
  const range = hi - lo || 1

  const padTop = 28, padBottom = 26, padLeft = 70, padRight = 82
  const chartH = height - padTop - padBottom
  const chartW = width - padLeft - padRight
  const y = (p: number) => padTop + chartH - ((p - lo) / range) * chartH
  const clampY = (yp: number) => Math.max(padTop, Math.min(height - padBottom, yp))

  const arrowStartX = padLeft + 16
  const arrowStartY = y(currentPrice)
  const arrowEndX = width - padRight - 8
  const arrowEndY = y(targetPrice)

  const projCount = projected.length
  const xProj = (i: number) => arrowStartX + (projCount > 1 ? (i / (projCount - 1)) * (arrowEndX - arrowStartX) : 0)
  const trajPath = projCount > 0
    ? [`M ${arrowStartX.toFixed(1)} ${arrowStartY.toFixed(1)}`]
        .concat(projected.map((c, i) => `L ${xProj(i).toFixed(1)} ${clampY(y(c.c)).toFixed(1)}`))
        .join(' ')
    : ''

  const lastProj = projCount ? projected[projected.length - 1] : null
  const bandUpperEnd = lastProj ? clampY(y(lastProj.upperBand)) : arrowEndY - 16
  const bandLowerEnd = lastProj ? clampY(y(lastProj.lowerBand)) : arrowEndY + 16

  return (
    <div ref={containerRef} style={{ width: '100%', height }}>
      <svg width={width} height={height} className="block">
        <defs>
          <marker id="predArrow" markerWidth="12" markerHeight="12" refX="9" refY="4" orient="auto" markerUnits="userSpaceOnUse">
            <polygon points="0 0, 10 4, 0 8" fill={dirColor} />
          </marker>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((p) => {
          const price = lo + range * (1 - p)
          const yp = padTop + chartH * p
          return (
            <g key={p}>
              <line x1={padLeft} y1={yp} x2={width - padRight} y2={yp} stroke="#ffffff10" strokeDasharray="3 3" />
              <text x={padLeft - 6} y={yp + 3} fontSize={9} fill="#6b7280" textAnchor="end">{formatPrice(price)}</text>
            </g>
          )
        })}

        <line x1={padLeft} y1={arrowStartY} x2={width - padRight} y2={arrowStartY} stroke="#6b7280" strokeWidth={1} strokeDasharray="2 4" opacity={0.45} />
        <text x={padLeft - 6} y={arrowStartY - 4} fontSize={9} fill="#9ca3af" textAnchor="end" fontWeight="bold">${formatPrice(currentPrice)}</text>
        <text x={arrowStartX + 2} y={height - padBottom + 14} fontSize={9} fill="#9ca3af" fontWeight="bold">NOW</text>

        <polygon
          points={`${arrowStartX},${arrowStartY} ${arrowEndX},${bandUpperEnd} ${arrowEndX},${bandLowerEnd}`}
          fill={dirColorFaint}
        />

        {trajPath && (
          <path d={trajPath} fill="none" stroke={dirColor} strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
        )}

        <line
          x1={arrowStartX} y1={arrowStartY}
          x2={arrowEndX} y2={arrowEndY}
          stroke={dirColor} strokeWidth={3.5} markerEnd="url(#predArrow)"
        />
        <circle cx={arrowStartX} cy={arrowStartY} r={4} fill={dirColor} stroke="#0a0a0a" strokeWidth={1} />
        <circle cx={arrowEndX} cy={arrowEndY} r={5} fill={dirColor} stroke="#0a0a0a" strokeWidth={1.5} />

        <text x={arrowEndX - 8} y={arrowEndY - 12} fontSize={11} fill={dirColor} textAnchor="end" fontWeight="bold">
          ${formatPrice(targetPrice)}
        </text>
        <text x={arrowEndX - 8} y={height - padBottom + 14} fontSize={9} fill={dirColor} textAnchor="end" fontWeight="bold">TARGET</text>

        <text
          x={(arrowStartX + arrowEndX) / 2}
          y={(arrowStartY + arrowEndY) / 2 - 10}
          fontSize={14} fill={dirColor} textAnchor="middle" fontWeight="bold"
        >
          {projectedMove >= 0 ? '+' : ''}{projectedMove.toFixed(2)}%
        </text>
      </svg>
    </div>
  )
}

export function CandlestickPredictionChart({ symbol }: { symbol: string }) {
  const [mtfData, setMtfData] = useState<MTFPrediction | null>(null)
  const [selectedTF, setSelectedTF] = useState<string>('5m')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const selectedTFRef = useRef(selectedTF)
  useEffect(() => { selectedTFRef.current = selectedTF }, [selectedTF])

  useEffect(() => {
    let cancelled = false
    let isFirstLoad = true
    const tick = async () => {
      try {
        const res = await fetch(`/api/predict-mtf?symbol=${symbol}`, { cache: 'no-store' })
        if (!res.ok) throw new Error(`API ${res.status}`)
        const data = await res.json()
        if (cancelled) return
        setMtfData(data)
        if (isFirstLoad && data.timeframes && data.timeframes.length > 0) {
          const exists = data.timeframes.find((tf: TimeframePrediction) => tf.key === selectedTFRef.current)
          if (!exists) setSelectedTF(data.timeframes[0].key)
          isFirstLoad = false
        }
        setError(null)
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Failed to load prediction')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    tick()
    const id = setInterval(tick, 30000)
    return () => { cancelled = true; clearInterval(id) }
  }, [symbol])

  if (loading && !mtfData) {
    return (
      <div className="px-4 py-12 text-center text-xs text-muted-foreground">
        <Brain className="size-5 mx-auto mb-2 animate-pulse text-amber-400" />
        Computing multi-timeframe predictions...
      </div>
    )
  }

  if (error) {
    return (
      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
        Failed to load predictions: {error}
      </div>
    )
  }

  if (!mtfData || !mtfData.timeframes || mtfData.timeframes.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-xs text-muted-foreground">
        <Brain className="size-5 mx-auto mb-2 animate-pulse text-amber-400" />
        Multi-timeframe candles are loading… Predictions will appear shortly.
      </div>
    )
  }

  const currentTF = mtfData.timeframes.find((tf) => tf.key === selectedTF) || mtfData.timeframes[0]
  if (!currentTF) {
    return <div className="px-4 py-8 text-center text-xs text-muted-foreground">No prediction data for this timeframe.</div>
  }

  const upCount = mtfData.timeframes.filter((tf) => tf.direction === 'up').length
  const downCount = mtfData.timeframes.filter((tf) => tf.direction === 'down').length
  const neutralCount = mtfData.timeframes.filter((tf) => tf.direction === 'neutral').length
  const overallDir = upCount > downCount ? 'bullish' : downCount > upCount ? 'bearish' : 'mixed'

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border/60 bg-background/60 p-3">
        <div className="flex items-center gap-2 mb-2">
          <Activity className="size-3.5 text-purple-400" />
          <span className="text-xs font-medium">Multi-Timeframe Bias</span>
          <span className="ml-auto text-[10px] text-muted-foreground">
            {upCount} bullish / {downCount} bearish / {neutralCount} neutral
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className={`text-sm font-bold uppercase ${overallDir === 'bullish' ? 'text-emerald-300' : overallDir === 'bearish' ? 'text-rose-300' : 'text-amber-300'}`}>
            {overallDir === 'bullish' ? '↑ Bullish' : overallDir === 'bearish' ? '↓ Bearish' : '↔ Mixed'}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {upCount}/{mtfData.timeframes.length} timeframes agree on direction
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
        {mtfData.timeframes.map((tf) => {
          const isSelected = tf.key === selectedTF
          const DirIcon = tf.direction === 'up' ? TrendingUp : tf.direction === 'down' ? TrendingDown : Minus
          const dirColor = tf.direction === 'up' ? 'text-emerald-300' : tf.direction === 'down' ? 'text-rose-300' : 'text-amber-300'
          const dirBg = tf.direction === 'up' ? 'border-emerald-500/40 bg-emerald-500/10' : tf.direction === 'down' ? 'border-rose-500/40 bg-rose-500/10' : 'border-amber-500/40 bg-amber-500/10'
          return (
            <button
              key={tf.key}
              onClick={() => setSelectedTF(tf.key)}
              className={`rounded-lg border p-2.5 text-left transition-all ${isSelected ? `${dirBg} ring-1 ring-offset-0` : 'border-border/60 bg-background/40 hover:bg-background/70'}`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{tf.label}</span>
                <DirIcon className={`size-3.5 ${dirColor}`} />
              </div>
              <div className={`text-sm font-bold uppercase ${dirColor}`}>{tf.direction}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">
                {tf.projectedMove >= 0 ? '+' : ''}{tf.projectedMove.toFixed(3)}% · {tf.confidence}%
              </div>
              <div className="text-[10px] font-mono text-foreground/70 mt-0.5">
                ${formatPrice(tf.targetPrice)}
              </div>
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className={`rounded-lg border p-3 ${currentTF.direction === 'up' ? 'bg-emerald-500/15 border-emerald-500/30' : currentTF.direction === 'down' ? 'bg-rose-500/15 border-rose-500/30' : 'bg-amber-500/15 border-amber-500/30'}`}>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Direction ({currentTF.label})</div>
          <div className={`flex items-center gap-2 ${currentTF.direction === 'up' ? 'text-emerald-300' : currentTF.direction === 'down' ? 'text-rose-300' : 'text-amber-300'}`}>
            {currentTF.direction === 'up' ? <TrendingUp className="size-5" /> : currentTF.direction === 'down' ? <TrendingDown className="size-5" /> : <Minus className="size-5" />}
            <span className="text-lg font-bold uppercase">{currentTF.direction}</span>
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Confidence</div>
          <div className="text-lg font-bold text-amber-300">{currentTF.confidence}%</div>
          <div className="h-1.5 mt-1 rounded-full bg-background/80 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: `${currentTF.confidence}%` }} />
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Projected move</div>
          <div className={`text-lg font-bold ${currentTF.projectedMove >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {currentTF.projectedMove >= 0 ? '+' : ''}{currentTF.projectedMove.toFixed(3)}%
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/60 p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Target ({currentTF.label})</div>
          <div className="text-lg font-bold font-mono text-foreground">${formatPrice(currentTF.targetPrice)}</div>
        </div>
      </div>

      <div className="rounded-lg border border-border/60 bg-background/60 p-3">
        <div className="flex items-center gap-2 mb-3 text-[11px] text-muted-foreground flex-wrap">
          <Activity className="size-3.5 text-amber-400" />
          <span>{currentTF.label} prediction · recent price action → projected target ({currentTF.projectedCandles?.length || 0} projected candles)</span>
          <span className="ml-auto flex items-center gap-2">
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-emerald-400" /> up</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-rose-400" /> down</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5" style={{ background: currentTF.direction === 'up' ? '#34d399' : currentTF.direction === 'down' ? '#fb7185' : '#fbbf24' }} /> arrow = predicted path</span>
          </span>
        </div>
        <PredictionArrowChart
          projected={currentTF.projectedCandles || []}
          currentPrice={currentTF.currentPrice}
          targetPrice={currentTF.targetPrice}
          projectedMove={currentTF.projectedMove}
          direction={currentTF.direction}
        />
      </div>

      <div className="rounded-lg border border-border/60 bg-background/60 p-3">
        <div className="flex items-center gap-2 mb-2">
          <Zap className="size-3.5 text-amber-400" />
          <span className="text-xs font-medium">{currentTF.label} Prediction Signals ({currentTF.signals.length} active)</span>
        </div>
        <div className="space-y-1.5">
          {currentTF.signals.length === 0 && (
            <p className="text-[11px] text-muted-foreground">No strong signals — market is in equilibrium on this timeframe.</p>
          )}
          {currentTF.signals.map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-[11px] py-1">
              <span className={`px-1.5 py-0.5 rounded font-mono font-semibold w-12 text-center flex-shrink-0 ${s.contribution > 0 ? 'bg-emerald-500/15 text-emerald-300' : s.contribution < 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-300'}`}>
                {s.contribution > 0 ? '+' : ''}{s.contribution}
              </span>
              <div className="flex-1 min-w-0">
                <span className="font-medium text-foreground">{s.name}</span>
                <span className="text-muted-foreground ml-1">— {s.reason}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-border/60 bg-background/60 p-3">
        <div className="flex items-center gap-2 mb-2">
          <Clock className="size-3.5 text-purple-400" />
          <span className="text-xs font-medium">All Timeframes Summary</span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/40">
              <th className="py-1.5">Timeframe</th>
              <th className="py-1.5">Direction</th>
              <th className="py-1.5 text-right">Confidence</th>
              <th className="py-1.5 text-right">Move</th>
              <th className="py-1.5 text-right">Target</th>
              <th className="py-1.5 text-right">Candles</th>
            </tr>
          </thead>
          <tbody>
            {mtfData.timeframes.map((tf) => (
              <tr
                key={tf.key}
                onClick={() => setSelectedTF(tf.key)}
                className={`cursor-pointer border-b border-border/20 hover:bg-accent/20 ${tf.key === selectedTF ? 'bg-purple-500/5' : ''}`}
              >
                <td className="py-1.5 font-medium">{tf.label}</td>
                <td className={`py-1.5 font-medium ${tf.direction === 'up' ? 'text-emerald-300' : tf.direction === 'down' ? 'text-rose-300' : 'text-amber-300'}`}>
                  {tf.direction.toUpperCase()}
                </td>
                <td className="py-1.5 text-right text-amber-300">{tf.confidence}%</td>
                <td className={`py-1.5 text-right font-mono ${tf.projectedMove >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {tf.projectedMove >= 0 ? '+' : ''}{tf.projectedMove.toFixed(3)}%
                </td>
                <td className="py-1.5 text-right font-mono text-foreground/70">${formatPrice(tf.targetPrice)}</td>
                <td className="py-1.5 text-right text-muted-foreground">{tf.candleCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
