'use client'

import { useMarketData } from '@/hooks/use-market-data'
import { Header } from '@/components/dashboard/Header'
import { BreakoutRadar } from '@/components/dashboard/BreakoutRadar'
import { CoinScreener } from '@/components/dashboard/CoinScreener'
import { SentimentStream } from '@/components/dashboard/SentimentStream'
import { CoinDetailPanel } from '@/components/dashboard/CoinDetailPanel'
import { WatchlistPanel } from '@/components/dashboard/WatchlistPanel'
import { BubbleMap } from '@/components/dashboard/BubbleMap'
import { Footer } from '@/components/dashboard/Footer'

export default function Home() {
  useMarketData()

  return (
    <div className="dark min-h-screen flex flex-col bg-background text-foreground">
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(circle at 20% 0%, rgba(16,185,129,0.10), transparent 45%), radial-gradient(circle at 80% 100%, rgba(56,189,248,0.08), transparent 45%)',
        }}
      />
      <Header />

      <main className="flex-1 mx-auto w-full max-w-[1600px] px-4 md:px-6 py-6 space-y-6">
        <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
          <div className="space-y-6">
            <BreakoutRadar />
            <CoinDetailPanel />
          </div>
          <SentimentStream />
        </div>

        <BubbleMap />

        <WatchlistPanel />

        <CoinScreener />
      </main>

      <Footer />
    </div>
  )
}
