'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

type WatchlistState = {
  symbols: string[]
  hydrated: boolean
  toggle: (sym: string) => void
  remove: (sym: string) => void
  clear: () => void
  setHydrated: (h: boolean) => void
}

export const useWatchlist = create<WatchlistState>()(
  persist(
    (set) => ({
      symbols: [],
      hydrated: false,
      toggle: (sym) =>
        set((s) => ({
          symbols: s.symbols.includes(sym)
            ? s.symbols.filter((x) => x !== sym)
            : [...s.symbols, sym],
        })),
      remove: (sym) => set((s) => ({ symbols: s.symbols.filter((x) => x !== sym) })),
      clear: () => set({ symbols: [] }),
      setHydrated: (h) => set({ hydrated: h }),
    }),
    {
      name: 'sentrypulse-watchlist-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ symbols: s.symbols }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true)
      },
    }
  )
)
