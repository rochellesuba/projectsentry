'use client'

import { useMemo, useState } from 'react'
import {
  Newspaper, Flame, ExternalLink, Sparkles, X, Filter,
  MessageCircle, Ghost, Users, Hash,
} from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { formatRelative } from '@/lib/format'
import type { SentimentItem } from '@/lib/market-types'

const SOURCE_META: Record<
  SentimentItem['source'],
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  twitter: { label: 'X / Twitter', icon: MessageCircle, color: 'text-sky-300' },
  reddit: { label: 'Reddit', icon: Hash, color: 'text-orange-300' },
  news: { label: 'News', icon: Newspaper, color: 'text-emerald-300' },
  telegram: { label: 'Telegram', icon: MessageCircle, color: 'text-cyan-300' },
  mastodon: { label: 'Mastodon (Twitter-like)', icon: MessageCircle, color: 'text-purple-300' },
  '4chan': { label: '4chan /biz/', icon: Ghost, color: 'text-green-400' },
  lemmy: { label: 'Lemmy', icon: Users, color: 'text-orange-300' },
}

type Tab = 'news' | 'social'

export function SentimentStream() {
  const snapshot = useMarketStore((s) => s.snapshot)
  const detailSymbol = useMarketStore((s) => s.detailSymbol)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)
  const allNews = snapshot?.sentimentFeed ?? []
  const allSocial = snapshot?.socialFeed ?? []
  const byCoin = snapshot?.sentimentByCoin ?? {}
  const [tab, setTab] = useState<Tab>('news')

  const newsFeed = useMemo(
    () => (detailSymbol ? allNews.filter((it) => it.coin === detailSymbol) : allNews),
    [allNews, detailSymbol]
  )
  const socialFeed = useMemo(
    () => (detailSymbol ? allSocial.filter((it) => it.coin === detailSymbol) : allSocial),
    [allSocial, detailSymbol]
  )

  const feed = tab === 'news' ? newsFeed : socialFeed
  const feedLabel = tab === 'news' ? 'Live News' : 'Social Mentions'
  const feedSubtitle = detailSymbol
    ? `filtered for $${detailSymbol}`
    : tab === 'news'
    ? '8 RSS sources · LLM-classified'
    : 'Mastodon · 4chan /biz/ · Lemmy'

  const stats = useMemo(() => {
    let bull = 0, bear = 0, neutral = 0, net = 0
    for (const it of feed) {
      bull += it.sentiment === 'bullish' ? 1 : 0
      bear += it.sentiment === 'bearish' ? 1 : 0
      neutral += it.sentiment === 'neutral' ? 1 : 0
      net += it.score
    }
    return { bull, bear, neutral, total: feed.length, net: net / Math.max(1, feed.length) }
  }, [feed])

  const topMentioned = useMemo(() => {
    if (detailSymbol) return []
    return Object.entries(byCoin)
      .map(([sym, v]) => ({ sym, ...v, total: v.bull + v.bear + v.neutral }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8)
  }, [byCoin, detailSymbol])

  const coinSentiment = detailSymbol ? byCoin[detailSymbol] : null

  return (
    <section className="rounded-xl border border-border/70 bg-card/60 backdrop-blur-sm overflow-hidden flex flex-col h-[640px]">
      <div className="px-4 py-3 border-b border-border/60">
        <div className="flex items-center gap-2">
          <Flame className="size-4 text-orange-400" />
          <h2 className="text-sm font-semibold tracking-tight">{feedLabel}</h2>
          <span className="text-xs text-muted-foreground">{feedSubtitle}</span>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
            <Sparkles className="size-3" />
            LLM sentiment
          </span>
        </div>

        {detailSymbol && (
          <div className="mt-2 flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5">
            <Filter className="size-3 text-amber-300" />
            <span className="text-[11px] text-amber-200">
              Filtered for <span className="font-mono font-semibold text-amber-100">${detailSymbol}</span>
              {coinSentiment && (
                <span className="ml-2 text-amber-300/70">· {coinSentiment.bull} bull / {coinSentiment.bear} bear / {coinSentiment.neutral} neutral</span>
              )}
            </span>
            <button
              onClick={() => setDetailSymbol(null)}
              className="ml-auto size-5 rounded hover:bg-amber-500/20 flex items-center justify-center text-amber-300 hover:text-amber-100"
              title="Clear filter (show all coins)"
              aria-label="clear coin filter"
            >
              <X className="size-3" />
            </button>
          </div>
        )}

        <div className={`mt-2 flex items-center gap-1 rounded-md border border-border/60 bg-background/70 p-0.5 w-fit ${detailSymbol ? 'mt-2' : ''}`}>
          <button
            onClick={() => setTab('news')}
            className={`px-3 py-1 rounded text-[10px] uppercase tracking-wider transition-colors inline-flex items-center gap-1 ${
              tab === 'news' ? 'bg-emerald-500/20 text-emerald-300' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Newspaper className="size-3" />
            News ({newsFeed.length})
          </button>
          <button
            onClick={() => setTab('social')}
            className={`px-3 py-1 rounded text-[10px] uppercase tracking-wider transition-colors inline-flex items-center gap-1 ${
              tab === 'social' ? 'bg-purple-500/20 text-purple-300' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <MessageCircle className="size-3" />
            Social ({socialFeed.length})
          </button>
        </div>

        <div className="mt-2 grid grid-cols-4 gap-2 text-[10px]">
          <StatChip label="Bull" value={stats.bull} color="text-emerald-300" />
          <StatChip label="Bear" value={stats.bear} color="text-rose-300" />
          <StatChip label="Neutral" value={stats.neutral} color="text-amber-300" />
          <StatChip label="Net Bias" value={`${stats.net >= 0 ? '+' : ''}${stats.net.toFixed(2)}`} color={stats.net >= 0 ? 'text-emerald-300' : 'text-rose-300'} />
        </div>
      </div>

      {!detailSymbol && (
        <div className="px-4 py-2 border-b border-border/40">
          <div className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">Most Talked-About</div>
          <div className="flex flex-wrap gap-1.5">
            {topMentioned.length === 0 && <span className="text-[11px] text-muted-foreground">waiting for data…</span>}
            {topMentioned.map((m) => {
              const bias = m.net
              const color = bias > 0.2 ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
                : bias < -0.2 ? 'bg-rose-500/10 text-rose-300 border-rose-500/20'
                : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
              return (
                <button
                  key={m.sym}
                  onClick={() => setDetailSymbol(m.sym)}
                  className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${color} hover:scale-105 transition-transform cursor-pointer`}
                  title={`Click to filter feed for $${m.sym}`}
                >
                  {m.sym} · {m.total}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <ul className="flex-1 overflow-y-auto divide-y divide-border/30 custom-scrollbar">
        {feed.length === 0 && (
          <li className="px-4 py-8 text-center text-xs text-muted-foreground">
            {detailSymbol ? (
              <>
                No recent mentions of <span className="font-mono font-semibold text-foreground">${detailSymbol}</span> in {tab === 'news' ? 'news' : 'social media'}.
                <br />
                Try switching to the {tab === 'news' ? 'Social' : 'News'} tab, or{' '}
                <button onClick={() => setDetailSymbol(null)} className="text-emerald-400 hover:underline">clear the filter</button>.
              </>
            ) : tab === 'social' ? (
              'Waiting for social media posts… (Mastodon, 4chan /biz/, Lemmy)'
            ) : (
              'Waiting for the engine to push news…'
            )}
          </li>
        )}
        {feed.map((it) => {
          const meta = SOURCE_META[it.source] || SOURCE_META.news
          const Icon = meta.icon
          const sColor = it.sentiment === 'bullish' ? 'text-emerald-300' : it.sentiment === 'bearish' ? 'text-rose-300' : 'text-amber-300'
          const sBg = it.sentiment === 'bullish' ? 'bg-emerald-500/15 border-emerald-500/30'
            : it.sentiment === 'bearish' ? 'bg-rose-500/15 border-rose-500/30'
            : 'bg-amber-500/15 border-amber-500/30'
          return (
            <li key={it.id} className="px-4 py-2.5 hover:bg-accent/20 transition-colors">
              <div className="flex items-start gap-3">
                <div className="mt-0.5"><Icon className={`size-3.5 ${meta.color}`} /></div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-[11px]">
                    <span className="font-semibold text-foreground">{it.handle}</span>
                    <span className="text-muted-foreground">· {meta.label}</span>
                    {it.coin && it.coin.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-background/60 border border-border/60 text-[10px] font-mono">${it.coin}</span>
                    )}
                    <span className={`ml-auto px-1.5 py-0.5 rounded-full border text-[10px] font-medium ${sBg} ${sColor}`}>{it.sentiment.toUpperCase()}</span>
                  </div>
                  {it.url ? (
                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs leading-relaxed text-foreground/90 hover:text-emerald-300 hover:underline transition-colors">
                      {it.text}
                      <ExternalLink className="inline-block ml-1 size-2.5 opacity-50" />
                    </a>
                  ) : (
                    <p className="mt-1 text-xs leading-relaxed text-foreground/90">{it.text}</p>
                  )}
                  <div className="mt-1 flex items-center gap-3 text-[10px] text-muted-foreground">
                    <span>impact {it.impact}</span>
                    <span>score {it.score >= 0 ? '+' : ''}{it.score.toFixed(2)}</span>
                    <span className="ml-auto">{formatRelative(it.ts)}</span>
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function StatChip({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div className="rounded-md bg-background/60 border border-border/60 px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-[0.15em] text-muted-foreground">{label}</div>
      <div className={`text-sm font-semibold ${color}`}>{value}</div>
    </div>
  )
}
