'use client'

import { useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { X, TrendingUp, Layers, CandlestickChart, Gauge, Target, ShieldAlert, Brain, History } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { formatPct, formatPrice, scoreColor, scoreBg, dirLabel } from '@/lib/format'
import { CandlestickPredictionChart } from './CandlestickPredictionChart'
import { BacktestPanel } from './BacktestPanel'
import { ConfluenceEntries } from './ConfluenceEntries'

type DetailTab = 'chart' | 'prediction' | 'backtest'

export function CoinDetailPanel() {
  const detail = useMarketStore((s) => s.detail)
  const detailSymbol = useMarketStore((s) => s.detailSymbol)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)
  const snapshot = useMarketStore((s) => s.snapshot)
  const sentimentByCoin = snapshot?.sentimentByCoin ?? {}
  const sentiment = detailSymbol ? sentimentByCoin[detailSymbol] : null
  const [tab, setTab] = useState<DetailTab>('chart')

  const chartData = useMemo(() => {
    if (!detail) return []
    return detail.candles.map((c, i) => ({
      t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v,
      ema100: detail.ema100Series[i] ?? null,
      ema200: detail.ema200Series[i] ?? null,
    }))
  }, [detail])

  if (!detail || !detailSymbol) {
    return (
      <section className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
          <CandlestickChart className="size-4 text-emerald-400" />
          <h2 className="text-sm font-semibold tracking-tight">Coin Detail</h2>
        </div>
        <div className="px-4 py-12 text-center text-xs text-muted-foreground">
          Select a coin from the radar or screener to view the live chart with EMA100 / EMA200 / IFVG / supply-demand overlay.
        </div>
      </section>
    )
  }

  return (
    <section className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-border/60 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-lg bg-background/80 border border-border/60 flex items-center justify-center text-xs font-bold">
            {detail.symbol.slice(0, 3)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm">{detail.symbol}</span>
              <span className="text-xs text-muted-foreground">{detail.name}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-sm">${formatPrice(detail.price)}</span>
              <span className={`text-xs ${detail.change24h >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatPct(detail.change24h)}
              </span>
            </div>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          <Metric label="EMA100" value={`$${formatPrice(detail.ema100)}`} positive={detail.price > detail.ema100} />
          <Metric label="EMA200" value={`$${formatPrice(detail.ema200)}`} positive={detail.price > detail.ema200} />
          <Metric label="Recent High" value={`$${formatPrice(detail.recentHigh)}`} />
          <Metric label="Recent Low" value={`$${formatPrice(detail.recentLow)}`} />
          {typeof detail.fundingRate === 'number' && (
            <Metric
              label="Funding (8h)"
              value={`${(detail.fundingRate * 100).toFixed(4)}%`}
              positive={detail.fundingRate < 0}
              negative={detail.fundingRate > 0.0002}
            />
          )}
          {typeof detail.oiChangePct === 'number' && (
            <Metric
              label="OI (1h)"
              value={`${detail.oiChangePct > 0 ? '+' : ''}${detail.oiChangePct.toFixed(1)}%`}
              positive={detail.oiChangePct > 5}
              negative={detail.oiChangePct < -5}
            />
          )}
          <div className="flex items-center gap-2 rounded-md border border-border/60 bg-background/70 px-2.5 py-1.5">
            <Gauge className="size-3.5 text-muted-foreground" />
            <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Score</div>
            <div className={`text-sm font-semibold ${scoreColor(detail.breakoutScore)}`}>
              {detail.breakoutScore > 0 ? '+' : ''}{detail.breakoutScore.toFixed(0)}
            </div>
            <span className={`px-1.5 py-0.5 rounded-full border text-[10px] font-medium ${scoreBg(detail.breakoutScore)}`}>
              {dirLabel(detail.breakoutDir)}
            </span>
          </div>
          <button onClick={() => setDetailSymbol(null)} className="size-8 rounded-md border border-border/60 bg-background/70 hover:bg-accent/30 flex items-center justify-center" aria-label="close detail">
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="px-4 py-2 border-b border-border/60 flex items-center gap-1">
        <button
          onClick={() => setTab('chart')}
          className={`px-3 py-1.5 rounded text-[11px] uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 ${
            tab === 'chart' ? 'bg-emerald-500/20 text-emerald-300' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <CandlestickChart className="size-3" />
          Live Chart
        </button>
        <button
          onClick={() => setTab('prediction')}
          className={`px-3 py-1.5 rounded text-[11px] uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 ${
            tab === 'prediction' ? 'bg-amber-500/20 text-amber-300' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Brain className="size-3" />
          Prediction
        </button>
        <button
          onClick={() => setTab('backtest')}
          className={`px-3 py-1.5 rounded text-[11px] uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 ${
            tab === 'backtest' ? 'bg-sky-500/20 text-sky-300' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <History className="size-3" />
          Backtest
        </button>
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-0">
        <div className="p-4 border-b lg:border-b-0 lg:border-r border-border/60 min-w-0">
          {tab === 'prediction' && detailSymbol ? (
            <CandlestickPredictionChart symbol={detailSymbol} />
          ) : tab === 'backtest' && detailSymbol ? (
            <BacktestPanel symbol={detailSymbol} />
          ) : (
            <>
          <div className="flex items-center gap-2 mb-3 text-[11px] text-muted-foreground flex-wrap">
            <Layers className="size-3.5 text-emerald-400" />
            <span>1m candles</span>
            <span className="ml-2 flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-cyan-300" /> EMA100</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5 bg-fuchsia-400" /> EMA200</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-2 bg-emerald-500/30 border border-emerald-500/40" /> Bull IFVG</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-2 bg-rose-500/30 border border-rose-500/40" /> Bear IFVG</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-2 bg-amber-500/30 border border-amber-500/40" /> Supply</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-2 bg-teal-500/30 border border-teal-500/40" /> Demand</span>
          </div>
          <div className="h-[460px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" />
                <XAxis
                  dataKey="t"
                  tickFormatter={(t) => {
                    const d = new Date(t)
                    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
                  }}
                  tick={{ fontSize: 10, fill: '#888' }}
                  minTickGap={32}
                  stroke="#444"
                />
                <YAxis domain={['auto', 'auto']} tickFormatter={(v) => formatPrice(v)} tick={{ fontSize: 10, fill: '#888' }} stroke="#444" width={56} orientation="right" />
                <Tooltip
                  contentStyle={{ background: 'rgba(15,15,15,0.92)', border: '1px solid #444', borderRadius: 8, fontSize: 11 }}
                  labelFormatter={(t) => new Date(Number(t)).toLocaleTimeString()}
                  formatter={(value: any, name: string) => [formatPrice(Number(value)), name]}
                />
                {detail.demandZones.map((z, i) => (
                  <ReferenceArea key={`d-${i}`} y1={z.priceLow} y2={z.priceHigh} fill="#14b8a6" fillOpacity={0.45} stroke="#14b8a6" strokeOpacity={1} strokeDasharray="2 4" />
                ))}
                {detail.supplyZones.map((z, i) => (
                  <ReferenceArea key={`s-${i}`} y1={z.priceLow} y2={z.priceHigh} fill="#f59e0b" fillOpacity={0.45} stroke="#f59e0b" strokeOpacity={1} strokeDasharray="2 4" />
                ))}
                {detail.ifvgBullish.map((z, i) => (
                  <ReferenceArea key={`bf-${i}`} y1={z.bottom} y2={z.top} fill="#34d399" fillOpacity={z.mitigated ? 0.15 : 0.5} stroke="#34d399" strokeOpacity={z.mitigated ? 0.4 : 1} strokeDasharray={z.mitigated ? '1 4' : '2 2'} />
                ))}
                {detail.ifvgBearish.map((z, i) => (
                  <ReferenceArea key={`br-${i}`} y1={z.bottom} y2={z.top} fill="#fb7185" fillOpacity={z.mitigated ? 0.15 : 0.5} stroke="#fb7185" strokeOpacity={z.mitigated ? 0.4 : 1} strokeDasharray={z.mitigated ? '1 4' : '2 2'} />
                ))}
                <ReferenceLine y={detail.recentHigh} stroke="#34d399" strokeDasharray="4 4" strokeOpacity={0.7} label={{ value: 'RH', fontSize: 9, fill: '#34d399', position: 'insideTopRight' }} />
                <ReferenceLine y={detail.recentLow} stroke="#fb7185" strokeDasharray="4 4" strokeOpacity={0.7} label={{ value: 'RL', fontSize: 9, fill: '#fb7185', position: 'insideBottomRight' }} />
                <Area type="monotone" dataKey="c" stroke="#e2e8f0" strokeWidth={1.2} fill="transparent" isAnimationActive={false} name="Close" />
                <Line type="monotone" dataKey="ema100" stroke="#22d3ee" strokeWidth={1.4} dot={false} isAnimationActive={false} name="EMA100" />
                <Line type="monotone" dataKey="ema200" stroke="#e879f9" strokeWidth={1.4} dot={false} isAnimationActive={false} name="EMA200" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
            </>
          )}
        </div>

        <div className="p-4 space-y-4">
          <ConfluenceEntries detail={detail} />
          <div className="rounded-lg border border-border/60 bg-background/60 p-3">
            <div className="flex items-center gap-2 mb-2">
              <Target className="size-3.5 text-emerald-400" />
              <span className="text-xs font-medium">Breakout Probability</span>
            </div>
            <div className="relative h-3 rounded-full bg-gradient-to-r from-rose-500/40 via-amber-500/40 to-emerald-500/40 overflow-hidden">
              <div
                className="absolute top-1/2 -translate-y-1/2 size-4 rounded-full border-2 border-background bg-foreground shadow"
                style={{ left: `calc(${((detail.breakoutScore + 100) / 200) * 100}% - 8px)` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
              <span>Bearish</span>
              <span className={`font-semibold ${scoreColor(detail.breakoutScore)}`}>
                {detail.breakoutScore > 0 ? '+' : ''}{detail.breakoutScore.toFixed(0)}
              </span>
              <span>Bullish</span>
            </div>
          </div>

          <div className="rounded-lg border border-border/60 bg-background/60 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="size-3.5 text-emerald-400" />
              <span className="text-xs font-medium">Confluence Factors</span>
            </div>
            <FactorRow label="EMA alignment" value={detail.price > detail.ema100 && detail.ema100 > detail.ema200 ? 'Bull stack' : detail.price < detail.ema100 && detail.ema100 < detail.ema200 ? 'Bear stack' : 'Mixed'} positive={detail.price > detail.ema100 && detail.ema100 > detail.ema200} negative={detail.price < detail.ema100 && detail.ema100 < detail.ema200} />
            <FactorRow label="Price vs EMA100" value={detail.price > detail.ema100 ? 'Above' : 'Below'} positive={detail.price > detail.ema100} negative={!(detail.price > detail.ema100)} />
            <FactorRow label="Price vs EMA200" value={detail.price > detail.ema200 ? 'Above' : 'Below'} positive={detail.price > detail.ema200} negative={!(detail.price > detail.ema200)} />
            <FactorRow label="Bullish IFVG active" value={`${detail.ifvgBullish.filter((z) => !z.mitigated).length} zones`} positive={detail.ifvgBullish.filter((z) => !z.mitigated).length > 0} />
            <FactorRow label="Bearish IFVG active" value={`${detail.ifvgBearish.filter((z) => !z.mitigated).length} zones`} negative={detail.ifvgBearish.filter((z) => !z.mitigated).length > 0} />
            <FactorRow label="Distance to recent high" value={`${((detail.recentHigh - detail.price) / detail.price * 100).toFixed(2)}%`} positive={(detail.recentHigh - detail.price) / detail.price < 0.012} />
            <FactorRow label="Distance to recent low" value={`${((detail.price - detail.recentLow) / detail.price * 100).toFixed(2)}%`} negative={(detail.price - detail.recentLow) / detail.price < 0.012} />
            <FactorRow label="Volatility" value={`${(((detail.candles[detail.candles.length - 1]?.h || 0) - (detail.candles[detail.candles.length - 1]?.l || 0)) / Math.max(0.0001, detail.candles[detail.candles.length - 1]?.c || 1) * 100).toFixed(2)}%`} />
            {typeof detail.fundingRate === 'number' && (
              <FactorRow label="Funding rate (8h)" value={`${(detail.fundingRate * 100).toFixed(4)}%`} positive={detail.fundingRate < -0.0002} negative={detail.fundingRate > 0.0002} />
            )}
            {typeof detail.openInterest === 'number' && detail.openInterest > 0 && (
              <FactorRow label="Open interest" value={detail.openInterest.toLocaleString('en-US', { maximumFractionDigits: 0 })} />
            )}
            {typeof detail.oiChangePct === 'number' && (
              <FactorRow label="OI change (1h)" value={`${detail.oiChangePct > 0 ? '+' : ''}${detail.oiChangePct.toFixed(1)}%`} positive={detail.oiChangePct > 5} negative={detail.oiChangePct < -5} />
            )}
          </div>

          <div className="rounded-lg border border-border/60 bg-background/60 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-3.5 text-orange-400" />
              <span className="text-xs font-medium">Live Sentiment</span>
            </div>
            {!sentiment || sentiment.bull + sentiment.bear + sentiment.neutral === 0 ? (
              <p className="text-[11px] text-muted-foreground">no recent mentions for this coin</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                  <div className="rounded bg-emerald-500/10 border border-emerald-500/20 py-1">
                    <div className="text-emerald-300 font-semibold text-sm">{sentiment.bull}</div>
                    <div className="text-muted-foreground">bull</div>
                  </div>
                  <div className="rounded bg-amber-500/10 border border-amber-500/20 py-1">
                    <div className="text-amber-300 font-semibold text-sm">{sentiment.neutral}</div>
                    <div className="text-muted-foreground">neutral</div>
                  </div>
                  <div className="rounded bg-rose-500/10 border border-rose-500/20 py-1">
                    <div className="text-rose-300 font-semibold text-sm">{sentiment.bear}</div>
                    <div className="text-muted-foreground">bear</div>
                  </div>
                </div>
                <div className="text-[10px] text-muted-foreground">
                  net sentiment bias:{' '}
                  <span className={sentiment.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {sentiment.net >= 0 ? '+' : ''}{sentiment.net.toFixed(2)}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

function Metric({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  const color = positive === undefined ? 'text-foreground' : positive ? 'text-emerald-300' : 'text-rose-300'
  return (
    <div className="rounded-md border border-border/60 bg-background/70 px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      <div className={`text-xs font-mono ${color}`}>{value}</div>
    </div>
  )
}

function FactorRow({ label, value, positive, negative }: { label: string; value: string; positive?: boolean; negative?: boolean }) {
  const color = positive ? 'text-emerald-300' : negative ? 'text-rose-300' : 'text-muted-foreground'
  return (
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-medium ${color}`}>{value}</span>
    </div>
  )
}
