// =============================================================================
// SentryPulse — Social Service
// Real-time social media coin mentions from Mastodon + 4chan /biz/ + Lemmy
// =============================================================================

import ZAI from 'z-ai-web-dev-sdk'

export type SocialItem = {
  id: string
  source: 'mastodon' | '4chan' | 'lemmy'
  handle: string
  text: string
  url: string
  ts: number
  coin: string
  sentiment: 'bullish' | 'bearish' | 'neutral'
  score: number
  impact: number
}

const COIN_HASHTAGS: Array<{ symbol: string; tags: string[] }> = [
  { symbol: 'BTC', tags: ['bitcoin', 'btc'] },
  { symbol: 'ETH', tags: ['ethereum', 'eth', 'ether'] },
  { symbol: 'SOL', tags: ['solana', 'sol'] },
  { symbol: 'BNB', tags: ['binance', 'bnb'] },
  { symbol: 'XRP', tags: ['ripple', 'xrp'] },
  { symbol: 'ADA', tags: ['cardano', 'ada'] },
  { symbol: 'AVAX', tags: ['avalanche', 'avax'] },
  { symbol: 'DOGE', tags: ['dogecoin', 'doge'] },
  { symbol: 'TRX', tags: ['tron', 'trx'] },
  { symbol: 'LINK', tags: ['chainlink', 'link'] },
  { symbol: 'DOT', tags: ['polkadot', 'dot'] },
  { symbol: 'PEPE', tags: ['pepe'] },
  { symbol: 'WIF', tags: ['dogwifhat', 'wif'] },
  { symbol: 'BONK', tags: ['bonk'] },
  { symbol: 'FLOKI', tags: ['floki'] },
  { symbol: 'TRUMP', tags: ['trump', 'maga'] },
  { symbol: 'SHIB', tags: ['shibainu', 'shib'] },
  { symbol: 'TON', tags: ['toncoin', 'ton'] },
  { symbol: 'NEAR', tags: ['nearprotocol', 'near'] },
  { symbol: 'ATOM', tags: ['cosmos', 'atom'] },
  { symbol: 'ARB', tags: ['arbitrum', 'arb'] },
  { symbol: 'OP', tags: ['optimism', 'op'] },
  { symbol: 'APT', tags: ['aptos', 'apt'] },
  { symbol: 'INJ', tags: ['injective', 'inj'] },
  { symbol: 'SUI', tags: ['sui'] },
  { symbol: 'SEI', tags: ['sei'] },
  { symbol: 'TIA', tags: ['celestia', 'tia'] },
  { symbol: 'HYPE', tags: ['hyperliquid', 'hype'] },
  { symbol: 'ENA', tags: ['ethena', 'ena'] },
  { symbol: 'ZEC', tags: ['zcash', 'zec'] },
  { symbol: 'LTC', tags: ['litecoin', 'ltc'] },
  { symbol: 'PUMP', tags: ['pumpfun', 'pump'] },
  { symbol: 'PENGU', tags: ['pengu', 'pudgypenguins'] },
  { symbol: 'MORPHO', tags: ['morpho'] },
  { symbol: 'ORDI', tags: ['ordi'] },
  { symbol: 'MEME', tags: ['memecoin'] },
  { symbol: 'GOAT', tags: ['goatseus', 'goat'] },
  { symbol: 'MOODENG', tags: ['moodeng', 'moo deng'] },
  { symbol: 'NEIRO', tags: ['neiro'] },
  { symbol: 'MELANIA', tags: ['melania'] },
  { symbol: 'UNI', tags: ['uniswap', 'uni'] },
  { symbol: 'AERO', tags: ['aerodrome', 'aero'] },
  { symbol: 'QNT', tags: ['quant', 'qnt'] },
  { symbol: 'STRK', tags: ['starknet', 'strk'] },
  { symbol: 'IRYS', tags: ['irys'] },
  { symbol: 'TAO', tags: ['bittensor', 'tao'] },
  { symbol: 'ICP', tags: ['internetcomputer', 'icp'] },
  { symbol: 'PNUT', tags: ['pnut', 'peanut'] },
]

const COIN_REGEX_PATTERNS: Array<{ symbol: string; pattern: RegExp }> = COIN_HASHTAGS.map(({ symbol, tags }) => {
  const escapedTags = tags.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return {
    symbol,
    pattern: new RegExp(`\\$${symbol}\\b|\\b(?:${escapedTags})\\b`, 'i'),
  }
})

const extractCoinFromText = (text: string): string => {
  for (const { symbol, pattern } of COIN_REGEX_PATTERNS) {
    if (pattern.test(text)) return symbol
  }
  return ''
}

const stripHtml = (html: string): string => {
  if (!html) return ''
  return html
    .replace(/<a[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/gi, '$2')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim()
}

class SocialService {
  private items: SocialItem[] = []
  private seenIds: Set<string> = new Set()
  private coinBias: Record<string, number> = {}
  private fetchTimer: NodeJS.Timeout | null = null
  private zai: any = null
  private zaiInitPromise: Promise<any> | null = null
  private started = false

  start() {
    if (this.started) return
    this.started = true
    this.poll().catch((e) => console.warn('[social] initial poll failed:', e?.message || e))
    this.fetchTimer = setInterval(
      () => this.poll().catch((e) => console.warn('[social] poll failed:', e?.message || e)),
      60_000
    )
    this.zaiInitPromise = ZAI.create().then((z) => {
      this.zai = z
      console.log('[social] z-ai SDK ready for social sentiment analysis')
    }).catch((e) => {
      console.warn('[social] z-ai SDK init failed, falling back to keyword sentiment:', e?.message || e)
    })
  }

  dispose() {
    if (this.fetchTimer) clearInterval(this.fetchTimer)
    this.fetchTimer = null
    this.started = false
  }

  private async poll() {
    const newItems: Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>> = []
    const results = await Promise.allSettled([
      this.fetchMastodon(),
      this.fetch4chan(),
      this.fetchLemmy(),
    ])
    for (const r of results) {
      if (r.status === 'fulfilled') {
        for (const item of r.value) {
          if (this.seenIds.has(item.id)) continue
          this.seenIds.add(item.id)
          newItems.push(item)
        }
      }
    }
    if (newItems.length === 0) return
    if (this.seenIds.size > 5000) {
      this.seenIds = new Set([...this.seenIds].slice(-2000))
    }
    const toClassify = newItems.slice(0, 3)
    if (this.zaiInitPromise) {
      await Promise.race([this.zaiInitPromise, new Promise((r) => setTimeout(r, 5000))])
    }
    for (const item of toClassify) {
      const { sentiment, score, impact } = this.zai
        ? await this.classifyWithLLM(item.text)
        : classifyWithKeywords(item.text)
      this.items.unshift({ ...item, sentiment, score, impact })
      if (this.zai) await new Promise((r) => setTimeout(r, 1200))
    }
    for (const item of newItems.slice(3)) {
      const { sentiment, score, impact } = classifyWithKeywords(item.text)
      this.items.unshift({ ...item, sentiment, score, impact })
    }
    if (this.items.length > 80) this.items = this.items.slice(0, 80)
    this.items.sort((a, b) => b.ts - a.ts)
    this.recomputeBias()
    console.log(`[social] fetched ${newItems.length} new items; total ${this.items.length}`)
  }

  private async fetchMastodon(): Promise<Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>>> {
    const out: Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>> = []
    const tagsToPoll = COIN_HASHTAGS.slice(0, 5).map((c) => c.tags[0])
    const results = await Promise.allSettled(
      tagsToPoll.map(async (tag) => {
        try {
          const res = await fetch(`https://mastodon.social/api/v1/timelines/tag/${tag}?limit=4`, {
            headers: {
              accept: 'application/json',
              'user-agent': 'Mozilla/5.0 (compatible; SentryPulse/1.0)',
            },
            cache: 'no-store',
            signal: AbortSignal.timeout(6000),
          })
          if (!res.ok) return []
          const data = (await res.json()) as Array<any>
          return data.map((p) => ({
            id: `masto-${p.id}`,
            source: 'mastodon' as const,
            handle: p.account?.acct || 'unknown',
            text: stripHtml(p.content || ''),
            url: p.url || '',
            ts: new Date(p.created_at).getTime() || Date.now(),
            coin: '',
          }))
        } catch {
          return []
        }
      })
    )
    for (const r of results) {
      if (r.status === 'fulfilled') {
        for (const item of r.value) {
          item.coin = extractCoinFromText(item.text)
          out.push(item)
        }
      }
    }
    return out
  }

  private async fetch4chan(): Promise<Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>>> {
    try {
      const res = await fetch('https://a.4cdn.org/biz/catalog.json', {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      })
      if (!res.ok) return []
      const data = (await res.json()) as Array<{ threads: Array<any> }>
      const out: Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>> = []
      for (const page of data.slice(0, 3)) {
        for (const t of page.threads || []) {
          const sub = t.sub || ''
          const com = t.com || ''
          const text = stripHtml(`${sub} ${com}`)
          const coin = extractCoinFromText(text)
          if (!coin) continue
          out.push({
            id: `4chan-${t.no}`,
            source: '4chan',
            handle: 'Anonymous',
            text: text.slice(0, 280),
            url: `https://boards.4chan.org/biz/thread/${t.no}`,
            ts: (t.time || 0) * 1000,
            coin,
          })
        }
      }
      return out
    } catch {
      return []
    }
  }

  private async fetchLemmy(): Promise<Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>>> {
    const communities = ['cryptocurrency', 'bitcoin', 'ethtrader']
    const results = await Promise.allSettled(
      communities.map(async (comm) => {
        try {
          const res = await fetch(
            `https://lemmy.world/api/v3/post/list?community_name=${comm}&limit=4&sort=New`,
            { cache: 'no-store', signal: AbortSignal.timeout(6000) }
          )
          if (!res.ok) return []
          const data = (await res.json()) as { posts: Array<{ post: any; creator: any }> }
          return (data.posts || []).map((p) => ({
            id: `lemmy-${p.post?.ap_id || p.post?.id}`,
            source: 'lemmy' as const,
            handle: p.creator?.name || `r/${comm}`,
            text: stripHtml(`${p.post?.name || ''} ${(p.post?.body || '').slice(0, 200)}`).slice(0, 280),
            url: p.post?.ap_id || p.post?.url || '',
            ts: new Date(p.post?.published || Date.now()).getTime(),
            coin: '',
          }))
        } catch {
          return []
        }
      })
    )
    const out: Array<Omit<SocialItem, 'sentiment' | 'score' | 'impact'>> = []
    for (const r of results) {
      if (r.status === 'fulfilled') {
        for (const item of r.value) {
          item.coin = extractCoinFromText(item.text)
          out.push(item)
        }
      }
    }
    return out
  }

  private async classifyWithLLM(text: string): Promise<{ sentiment: 'bullish' | 'bearish' | 'neutral'; score: number; impact: number }> {
    try {
      if (!this.zai) throw new Error('zai not ready')
      const prompt = `You are a crypto social media sentiment classifier. Given this post, return JSON with three fields:\n- "sentiment": "BULLISH", "BEARISH", or "NEUTRAL"\n- "score": a float from -1 (very bearish) to +1 (very bullish)\n- "impact": integer 0-100 indicating how market-moving this post is\n\nPost: "${text.slice(0, 250)}"\n\nReply with ONLY the JSON object, no prose.`
      const completion = await this.zai.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 80,
      })
      const text2 = completion.choices?.[0]?.message?.content || ''
      const match = text2.match(/\{[^{}]*\}/)
      if (match) {
        const obj = JSON.parse(match[0])
        const sentiment = String(obj.sentiment || 'NEUTRAL').toLowerCase() as 'bullish' | 'bearish' | 'neutral'
        const score = typeof obj.score === 'number' ? Math.max(-1, Math.min(1, obj.score)) : 0
        const impact = typeof obj.impact === 'number' ? Math.max(0, Math.min(100, Math.round(obj.impact))) : 40
        return { sentiment, score, impact }
      }
      throw new Error('no JSON in LLM response')
    } catch {
      return classifyWithKeywords(text)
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

  getItems(limit = 30): SocialItem[] {
    return this.items.slice(0, limit)
  }
}

const BULL_KEYWORDS =
  /\b(surge|soar|pump|moon|rally|gain|jump|rises|climb|bull|breakout|all-time high|ath|record high|inflow|adoption|approve|approved|partnership|integration|launch|upgrade|milestone|explosive|rallying|skyrocket|buy|long|accumulate|whale\s+buy|holder\s+gain)\b/i
const BEAR_KEYWORDS =
  /\b(crash|plunge|dump|tank|collapse|bear|decline|fall|drop|hack|exploit|ban|lawsuit|sell[- ]?off|liquidation|outflow|reject|resistance|fraud|investigation|delist|fear|warning|slide|tumble|bloodbath|loss|down|red|short|bearish|distribute|whale\s+sell|holder\s+loss|scam|rug)\b/i

function classifyWithKeywords(text: string): { sentiment: 'bullish' | 'bearish' | 'neutral'; score: number; impact: number } {
  const bull = BULL_KEYWORDS.test(text)
  const bear = BEAR_KEYWORDS.test(text)
  if (bull && !bear) return { sentiment: 'bullish', score: 0.55, impact: 50 }
  if (bear && !bull) return { sentiment: 'bearish', score: -0.55, impact: 50 }
  if (bull && bear) return { sentiment: 'neutral', score: 0, impact: 35 }
  return { sentiment: 'neutral', score: 0, impact: 25 }
}

const globalForSocial = globalThis as unknown as { __socialService?: SocialService; __socialServiceDispose?: () => void }
if (globalForSocial.__socialServiceDispose) {
  try { globalForSocial.__socialServiceDispose() } catch { /* ignore */ }
}
const socialService = new SocialService()
globalForSocial.__socialService = socialService
globalForSocial.__socialServiceDispose = () => socialService.dispose()
socialService.start()

export function getSocialService(): SocialService {
  return socialService
}
