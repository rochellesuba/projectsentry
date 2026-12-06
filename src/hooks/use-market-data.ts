'use client'

import { useEffect, useRef } from 'react'
import { useMarketStore } from '@/store/market-store'
import type { CoinDetail, Snapshot } from '@/lib/market-types'

const SNAPSHOT_INTERVAL = 1500
const DETAIL_INTERVAL = 2000

export function useMarketData() {
  const setSnapshot = useMarketStore((s) => s.setSnapshot)
  const setDetail = useMarketStore((s) => s.setDetail)
  const setConnected = useMarketStore((s) => s.setConnected)
  const detailSymbol = useMarketStore((s) => s.detailSymbol)

  const snapshotTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const detailTimer = useRef<ReturnType<typeof setInterval> | null>(null)
  const failedAttempts = useRef(0)

  useEffect(() => {
    let cancelled = false

    const tick = async () => {
      try {
        const res = await fetch('/api/snapshot', { cache: 'no-store' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data: Snapshot = await res.json()
        if (cancelled) return
        setSnapshot(data)
        setConnected(true)
        failedAttempts.current = 0
      } catch (err) {
        if (cancelled) return
        failedAttempts.current++
        if (failedAttempts.current >= 3) setConnected(false)
      }
    }

    tick()
    snapshotTimer.current = setInterval(tick, SNAPSHOT_INTERVAL)

    return () => {
      cancelled = true
      if (snapshotTimer.current) clearInterval(snapshotTimer.current)
    }
  }, [setSnapshot, setConnected])

  useEffect(() => {
    if (!detailSymbol) {
      if (detailTimer.current) clearInterval(detailTimer.current)
      detailTimer.current = null
      return
    }

    let cancelled = false
    const tick = async () => {
      try {
        const res = await fetch(`/api/detail?symbol=${detailSymbol}`, { cache: 'no-store' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data: CoinDetail = await res.json()
        if (!cancelled) setDetail(data)
      } catch (err) {
        // silent
      }
    }
    tick()
    detailTimer.current = setInterval(tick, DETAIL_INTERVAL)
    return () => {
      cancelled = true
      if (detailTimer.current) clearInterval(detailTimer.current)
    }
  }, [detailSymbol, setDetail])
}
