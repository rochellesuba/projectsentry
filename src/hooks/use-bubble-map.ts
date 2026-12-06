'use client'

import { useEffect, useRef, useState } from 'react'
import type { BubbleMapData } from '@/lib/market-types'

/**
 * Realtime bubble-map feed via Server-Sent Events.
 *
 * Opens an EventSource against /api/bubble-map/stream. The server pushes the
 * full bubble-map state (~850ms cadence); we store the latest payload and track
 * connection state. EventSource auto-reconnects on drop, so we only flip
 * `connected` to false until the next successful message arrives.
 *
 * Returns { data: null, connected: false } during SSR / before the first
 * message; consumers should fall back to the snapshot store while data is null.
 */
export function useBubbleMapStream() {
  const [data, setData] = useState<BubbleMapData | null>(null)
  const [connected, setConnected] = useState(false)
  const esRef = useRef<EventSource | null>(null)

  useEffect(() => {
    // EventSource is browser-only.
    const es = new EventSource('/api/bubble-map/stream')
    esRef.current = es

    es.onopen = () => setConnected(true)

    es.onmessage = (ev) => {
      try {
        const parsed: BubbleMapData = JSON.parse(ev.data)
        if (parsed && parsed.coins) {
          setData(parsed)
          setConnected(true)
        }
      } catch {
        // ignore malformed frame
      }
    }

    es.onerror = () => {
      setConnected(false)
      // EventSource retries automatically; data stays at last-good value.
    }

    return () => {
      es.close()
      esRef.current = null
    }
  }, [])

  return { data, connected }
}
