'use client'

import { Activity, ShieldCheck } from 'lucide-react'

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto max-w-[1600px] px-4 md:px-6 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <Activity className="size-3.5 text-emerald-400" />
          <span>Live data: <span className="font-mono text-foreground">Bitget Perp Futures (USDT-FUTURES) · CoinGecko · Cointelegraph · Decrypt · NewsBTC · Crypto Briefing · Bitcoin.com · Crypto News · CryptoPotato · BeInCrypto · Mastodon · 4chan /biz/ · Lemmy</span></span>
        </div>
        <span className="hidden sm:inline">ticks on WS push · EMA on close · IFVG &amp; S/D every 10s · funding rate + OI every 30s · sentiment via z-ai LLM</span>
        <div className="ml-auto flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1">
          <ShieldCheck className="size-3 text-emerald-300" />
          <span className="text-emerald-200">real-time market data · not financial advice</span>
        </div>
      </div>
    </footer>
  )
}
