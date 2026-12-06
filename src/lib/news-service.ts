// =============================================================================
// SentryPulse — News Service
// Real crypto news from 8 RSS feeds + LLM sentiment classification
// =============================================================================

import { XMLParser } from 'fast-xml-parser'
import ZAI from 'z-ai-web-dev-sdk'

export type NewsItem = {
  id: string
  title: string
  url: string
  source: string
  ts: number
  coin: string
  sentiment: 'bullish' | 'bearish' | 'neutral'
  score: number
  impact: number
}

const COIN_PATTERNS: Array<{ symbol: string; pattern: RegExp }> = [
  { symbol: 'BTC', pattern: /\b(bitcoin|btc)\b/i },
  { symbol: 'ETH', pattern: /\b(ethereum|eth|ether)\b/i },
  { symbol: 'USDT', pattern: /\b(tether|usdt)\b/i },
  { symbol: 'BNB', pattern: /\b(binance coin|bnb)\b/i },
  { symbol: 'SOL', pattern: /\b(solana|sol)\b/i },
  { symbol: 'XRP', pattern: /\b(ripple|xrp)\b/i },
  { symbol: 'ADA', pattern: /\b(cardano|ada)\b/i },
  { symbol: 'AVAX', pattern: /\b(avalanche|avax)\b/i },
  { symbol: 'DOGE', pattern: /\b(dogecoin|doge)\b/i },
  { symbol: 'TRX', pattern: /\b(tron|trx)\b/i },
  { symbol: 'LINK', pattern: /\b(chainlink|link)\b/i },
  { symbol: 'DOT', pattern: /\b(polkadot|dot)\b/i },
  { symbol: 'MATIC', pattern: /\b(polygon|matic)\b/i },
  { symbol: 'TON', pattern: /\b(toncoin|ton)\b/i },
  { symbol: 'SHIB', pattern: /\b(shibainu|shib)\b/i },
  { symbol: 'LTC', pattern: /\b(litecoin|ltc)\b/i },
  { symbol: 'BCH', pattern: /\b(bitcoin cash|bch)\b/i },
  { symbol: 'NEAR', pattern: /\b(near protocol|near)\b/i },
  { symbol: 'ATOM', pattern: /\b(cosmos|atom)\b/i },
  { symbol: 'APT', pattern: /\b(aptos|apt)\b/i },
  { symbol: 'OP', pattern: /\b(optimism|op)\b/i },
  { symbol: 'ARB', pattern: /\b(arbitrum|arb)\b/i },
  { symbol: 'PEPE', pattern: /\b(pepe)\b/i },
  { symbol: 'SUI', pattern: /\b(sui)\b/i },
  { symbol: 'SEI', pattern: /\b(sei)\b/i },
  { symbol: 'INJ', pattern: /\b(injective|inj)\b/i },
  { symbol: 'TIA', pattern: /\b(celestia|tia)\b/i },
  { symbol: 'FET', pattern: /\b(fetch.ai|fet)\b/i },
  { symbol: 'RNDR', pattern: /\b(render|rndr)\b/i },
  { symbol: 'WIF', pattern: /\b(dogwifhat|wif)\b/i },
  { symbol: 'JUP', pattern: /\b(jupiter|jup)\b/i },
  { symbol: 'BONK', pattern: /\b(bonk)\b/i },
  { symbol: 'FLOKI', pattern: /\b(floki)\b/i },
  { symbol: 'TRUMP', pattern: /\b(trump|maga)\b/i },
  { symbol: 'PNUT', pattern: /\b(pnut|peanut)\b/i },
  { symbol: 'PUMP', pattern: /\b(pump\.?fun|pump)\b/i },
  { symbol: 'HYPE', pattern: /\b(hyperliquid|hype)\b/i },
  { symbol: 'ENA', pattern: /\b(ethena|ena)\b/i },
  { symbol: 'ZRO', pattern: /\b(layerzero|zro)\b/i },
  { symbol: 'PENGU', pattern: /\b(pudgy penguins|pengu)\b/i },
  { symbol: 'MORPHO', pattern: /\b(morpho)\b/i },
  { symbol: 'ORDI', pattern: /\b(ordi)\b/i },
  { symbol: 'SATS', pattern: /\b(sats)\b/i },
  { symbol: 'MEME', pattern: /\b(memecoin|meme\s+coin)\b/i },
  { symbol: 'GOAT', pattern: /\b(goatseus|goat)\b/i },
  { symbol: 'MOODENG', pattern: /\b(moo\s*deng|moodeng)\b/i },
  { symbol: 'NEIRO', pattern: /\b(neiro)\b/i },
  { symbol: 'MELANIA', pattern: /\b(melania)\b/i },
  { symbol: 'UNI', pattern: /\b(uniswap|uni)\b/i },
  { symbol: 'AERO', pattern: /\b(aerodrome|aero)\b/i },
  { symbol: 'QNT', pattern: /\b(quant|qnt)\b/i },
  { symbol: 'ICP', pattern: /\b(internet computer|icp)\b/i },
  { symbol: 'STRK', pattern: /\b(starknet|strk)\b/i },
  { symbol: 'IRYS', pattern: /\b(irys)\b/i },
  { symbol: 'TAO', pattern: /\b(bittao|tao)\b/i },
]

const extractCoin = (title: string): string => {
  for (const { symbol, pattern } of COIN_PATTERNS) {
    if (pattern.test(title)) return symbol
  }
  return ''
}

const decodeEntities = (s: string): string => {
  return s
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

const FEEDS: Array<{ url: string; source: string }> = [
  { url: 'https://cointelegraph.com/rss', source: 'Cointelegraph' },
  { url: 'https://decrypt.co/feed', source: 'Decrypt' },
  { url: 'https://www.newsbtc.com/feed/', source: 'NewsBTC' },
  { url: 'https://cryptobriefing.com/feed/', source: 'Crypto Briefing' },
  { url: 'https://news.bitcoin.com/feed/', source: 'Bitcoin.com' },
  { url: 'https://crypto.news/feed/', source: 'Crypto News' },
  { url: 'https://cryptopotato.com/feed/', source: 'CryptoPotato' },
  { url: 'https://beincrypto.com/feed/', source: 'BeInCrypto' },
]

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
})

class NewsService {
  private items: NewsItem[] = []
  private seenUrls: Set<string> = new Set()
  private coinBias: Record<string, number> = {}
  private fetchTimer: NodeJS.Timeout | null = null
  private zai: any = null
  private zaiInitPromise: Promise<any> | null = null
  private started = false

  start() {
    if (this.started) return
    this.started = true
    this.poll().catch((e) => console.warn('[news] initial poll failed:', e?.message || e))
    this.fetchTimer = setInterval(
      () => this.poll().catch((e) => console.warn('[news] poll failed:', e?.message || e)),
      90_000
    )
    this.zaiInitPromise = ZAI.create().then((z) => {
      this.zai = z
      console.log('[news] z-ai SDK ready for sentiment analysis')
    }).catch((e) => {
      console.warn('[news] z-ai SDK init failed, falling back to keyword sentiment:', e?.message || e)
    })
  }

  dispose() {
    if (this.fetchTimer) clearInterval(this.fetchTimer)
    this.fetchTimer = null
    this.started = false
  }

  private async poll() {
    const newItems: Array<Omit<NewsItem, 'sentiment' | 'score' | 'impact'>> = []
    const feedResults = await Promise.allSettled(
      FEEDS.map(async (feed) => {
        try {
          const res = await fetch(feed.url, {
            headers: {
              accept: 'application/rss+xml, application/xml, text/xml',
              'user-agent':
                'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(8000),
          })
          if (!res.ok) {
            console.warn(`[news] ${feed.source} HTTP ${res.status}`)
            return []
          }
          const xml = await res.text()
          const parsed = parser.parse(xml)
          return this.extractItems(parsed, feed.source)
        } catch (e: any) {
          console.warn(`[news] failed ${feed.source}:`, e?.message || e)
          return []
        }
      })
    )
    for (const r of feedResults) {
      if (r.status === 'fulfilled') {
        for (const item of r.value) {
          if (this.seenUrls.has(item.url)) continue
          this.seenUrls.add(item.url)
          newItems.push(item)
        }
      }
    }
    if (newItems.length === 0) return
    if (this.seenUrls.size > 5000) {
      this.seenUrls = new Set([...this.seenUrls].slice(-2000))
    }
    const toClassify = newItems.slice(0, 5)
    if (this.zaiInitPromise) {
      await Promise.race([this.zaiInitPromise, new Promise((r) => setTimeout(r, 5000))])
    }
    for (const item of toClassify) {
      const { sentiment, score, impact } = this.zai
        ? await this.classifyWithLLM(item.title)
        : classifyWithKeywords(item.title)
      this.items.unshift({ ...item, sentiment, score, impact })
      if (this.zai) await new Promise((r) => setTimeout(r, 1200))
    }
    for (const item of newItems.slice(5)) {
      const { sentiment, score, impact } = classifyWithKeywords(item.title)
      this.items.unshift({ ...item, sentiment, score, impact })
    }
    if (this.items.length > 80) this.items = this.items.slice(0, 80)
    this.items.sort((a, b) => b.ts - a.ts)
    this.recomputeBias()
    console.log(`[news] fetched ${newItems.length} new items; total ${this.items.length}`)
  }

  private extractItems(parsed: any, source: string): Array<Omit<NewsItem, 'sentiment' | 'score' | 'impact'>> {
    let rawItems: any[] = []
    if (parsed?.rss?.channel?.item) {
      rawItems = Array.isArray(parsed.rss.channel.item)
        ? parsed.rss.channel.item
        : [parsed.rss.channel.item]
    } else if (parsed?.feed?.entry) {
      rawItems = Array.isArray(parsed.feed.entry) ? parsed.feed.entry : [parsed.feed.entry]
    }
    const out: Array<Omit<NewsItem, 'sentiment' | 'score' | 'impact'>> = []
    const now = Date.now()
    const maxAgeMs = 48 * 60 * 60 * 1000
    for (const it of rawItems) {
      const title = it.title
      const linkRaw = it.link
      const link =
        typeof linkRaw === 'string'
          ? linkRaw
          : linkRaw?.['@_href'] || linkRaw?.href || ''
      const pubDateStr = it.pubDate || it.published || it.updated || ''
      const ts = pubDateStr ? Date.parse(pubDateStr) : Date.now()
      if (!title || !link) continue
      if (link.includes('/videos/')) continue
      if (Number.isFinite(ts) && now - ts > maxAgeMs) continue
      out.push({
        id: `${source}-${link}`,
        title: decodeEntities(String(title).trim()),
        url: link,
        source,
        ts: Number.isFinite(ts) ? ts : Date.now(),
        coin: extractCoin(String(title)),
      })
    }
    return out
  }

  private async classifyWithLLM(title: string): Promise<{ sentiment: 'bullish' | 'bearish' | 'neutral'; score: number; impact: number }> {
    try {
      if (!this.zai) throw new Error('zai not ready')
      const prompt = `You are a crypto sentiment classifier. Given this news headline, return JSON with three fields:\n- "sentiment": "BULLISH", "BEARISH", or "NEUTRAL"\n- "score": a float from -1 (very bearish) to +1 (very bullish)\n- "impact": integer 0-100 indicating how market-moving this news is\n\nHeadline: "${title}"\n\nReply with ONLY the JSON object, no prose.`
      const completion = await this.zai.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 80,
      })
      const text = completion.choices?.[0]?.message?.content || ''
      const match = text.match(/\{[^{}]*\}/)
      if (match) {
        const obj = JSON.parse(match[0])
        const sentiment = String(obj.sentiment || 'NEUTRAL').toLowerCase() as 'bullish' | 'bearish' | 'neutral'
        const score = typeof obj.score === 'number' ? Math.max(-1, Math.min(1, obj.score)) : 0
        const impact = typeof obj.impact === 'number' ? Math.max(0, Math.min(100, Math.round(obj.impact))) : 50
        return { sentiment, score, impact }
      }
      throw new Error('no JSON in LLM response')
    } catch {
      return classifyWithKeywords(title)
    }
  }

  private recomputeBias() {
    const bias: Record<string, number> = {}
    const now = Date.now()
    for (const it of this.items) {
      if (!it.coin) continue
      const ageH = (now - it.ts) / 3_600_000
      if (ageH > 24) continue
      const weight = Math.max(0, 1 - ageH / 24)
      if (!bias[it.coin]) bias[it.coin] = 0
      bias[it.coin] += it.score * (it.impact / 100) * weight
    }
    for (const c of Object.keys(bias)) {
      bias[c] = Math.max(-1, Math.min(1, bias[c]))
    }
    this.coinBias = bias
  }

  getCoinBias(symbol: string): number {
    return this.coinBias[symbol] ?? 0
  }

  getNews(limit = 30): NewsItem[] {
    return this.items.slice(0, limit)
  }
}

const BULL_KEYWORDS =
  /\b(surge|soar|pump|moon|rally|gain|jump|rises|climb|bull|breakout|all-time high|ath|record high|inflow|adoption|approve|approved|partnership|integration|launch|upgrade|milestone|explosive|rallying|skyrocket|buy|long|accumulate|whale\s+buy|holder\s+gain)\b/i
const BEAR_KEYWORDS =
  /\b(crash|plunge|dump|tank|collapse|bear|decline|fall|drop|hack|exploit|ban|lawsuit|sell[- ]?off|liquidation|outflow|reject|resistance|fraud|investigation|delist|fear|warning|slide|tumble|bloodbath|loss|down|red|short|bearish|distribute|whale\s+sell|holder\s+loss|scam|rug)\b/i

function classifyWithKeywords(title: string): { sentiment: 'bullish' | 'bearish' | 'neutral'; score: number; impact: number } {
  const bull = BULL_KEYWORDS.test(title)
  const bear = BEAR_KEYWORDS.test(title)
  if (bull && !bear) return { sentiment: 'bullish', score: 0.55, impact: 55 }
  if (bear && !bull) return { sentiment: 'bearish', score: -0.55, impact: 55 }
  if (bull && bear) return { sentiment: 'neutral', score: 0, impact: 40 }
  return { sentiment: 'neutral', score: 0, impact: 30 }
}

const globalForNews = globalThis as unknown as { __newsService?: NewsService; __newsServiceDispose?: () => void }
if (globalForNews.__newsServiceDispose) {
  try { globalForNews.__newsServiceDispose() } catch { /* ignore */ }
}
const newsService = new NewsService()
globalForNews.__newsService = newsService
globalForNews.__newsServiceDispose = () => newsService.dispose()
newsService.start()

export function getNewsService(): NewsService {
  return newsService
}
