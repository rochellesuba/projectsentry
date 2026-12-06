'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { Snapshot, CoinDetail } from '@/lib/market-types'

type MarketState = {
  snapshot: Snapshot | null
  detail: CoinDetail | null
  detailSymbol: string | null
  connected: boolean
  hydrated: boolean
  setSnapshot: (s: Snapshot) => void
  setDetail: (d: CoinDetail) => void
  setDetailSymbol: (sym: string | null) => void
  setConnected: (c: boolean) => void
  setHydrated: (h: boolean) => void
}

export const useMarketStore = create<MarketState>()(
  persist(
    (set) => ({
      snapshot: null,
      detail: null,
      detailSymbol: null,
      connected: false,
      hydrated: false,
      setSnapshot: (s) => set({ snapshot: s }),
      setDetail: (d) => set({ detail: d }),
      setDetailSymbol: (sym) => set({ detailSymbol: sym }),
      setConnected: (c) => set({ connected: c }),
      setHydrated: (h) => set({ hydrated: h }),
    }),
    {
      name: 'sentrypulse-cache-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        snapshot: s.snapshot,
        detail: s.detail,
        detailSymbol: s.detailSymbol,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true)
      },
    }
  )
)
