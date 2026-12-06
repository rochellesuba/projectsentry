'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { Bell, BellOff } from 'lucide-react'
import { useMarketStore } from '@/store/market-store'
import { formatPrice } from '@/lib/format'

const ALERT_THRESHOLD = 50
const ALERT_COOLDOWN_MS = 5 * 60 * 1000

type LastAlert = { ts: number; dir: 'long' | 'short' }

export function useBreakoutAlerts() {
  const snapshot = useMarketStore((s) => s.snapshot)
  const setDetailSymbol = useMarketStore((s) => s.setDetailSymbol)
  const prevScoresRef = useRef<Map<string, number>>(new Map())
  const lastAlertRef = useRef<Map<string, LastAlert>>(new Map())
  const [enabled, setEnabled] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  )

  useEffect(() => {
    if (!enabled || !snapshot) return
    const prev = prevScoresRef.current
    const now = Date.now()

    for (const coin of snapshot.coins) {
      const prevScore = prev.get(coin.symbol)
      if (prevScore === undefined) {
        prev.set(coin.symbol, coin.breakoutScore)
        continue
      }
      const crossedLong =
        prevScore < ALERT_THRESHOLD && coin.breakoutScore >= ALERT_THRESHOLD
      const crossedShort =
        prevScore > -ALERT_THRESHOLD && coin.breakoutScore <= -ALERT_THRESHOLD

      if (crossedLong || crossedShort) {
        const dir = crossedLong ? 'long' : 'short'
        const key = `${coin.symbol}:${dir}`
        const last = lastAlertRef.current.get(key)
        if (last && now - last.ts < ALERT_COOLDOWN_MS) {
          prev.set(coin.symbol, coin.breakoutScore)
          continue
        }
        lastAlertRef.current.set(key, { ts: now, dir })

        const title = `${coin.symbol} ${dir === 'long' ? 'bullish' : 'bearish'} breakout signal`
        const description =
          `${coin.name} · $${formatPrice(coin.price)} · score ${coin.breakoutScore > 0 ? '+' : ''}${coin.breakoutScore.toFixed(0)} ` +
          `· ${coin.unmitBullIfvg} bull IFVG / ${coin.unmitBearIfvg} bear IFVG`

        if (dir === 'long') {
          toast.success(title, {
            description,
            duration: 12000,
            action: {
              label: 'View chart',
              onClick: () => setDetailSymbol(coin.symbol),
            },
          })
        } else {
          toast.error(title, {
            description,
            duration: 12000,
            action: {
              label: 'View chart',
              onClick: () => setDetailSymbol(coin.symbol),
            },
          })
        }

        if (permission === 'granted' && typeof Notification !== 'undefined') {
          try {
            const n = new Notification(title, {
              body: description,
              tag: key,
              silent: false,
            })
            n.onclick = () => {
              window.focus()
              setDetailSymbol(coin.symbol)
              n.close()
            }
          } catch {
            // ignore
          }
        }
      }
      prev.set(coin.symbol, coin.breakoutScore)
    }
  }, [snapshot, enabled, permission, setDetailSymbol])

  const toggle = useCallback(async () => {
    if (!enabled) {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        const p = await Notification.requestPermission()
        setPermission(p)
      }
      setEnabled(true)
      toast.success('Breakout alerts enabled', {
        description: `Will fire when any coin's score crosses ±${ALERT_THRESHOLD}`,
        duration: 4000,
      })
    } else {
      setEnabled(false)
      toast.info('Breakout alerts disabled', { duration: 3000 })
    }
  }, [enabled, permission])

  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now()
      for (const [key, val] of lastAlertRef.current.entries()) {
        if (now - val.ts > ALERT_COOLDOWN_MS * 2) {
          lastAlertRef.current.delete(key)
        }
      }
    }, 5 * 60 * 1000)
    return () => clearInterval(id)
  }, [])

  return { enabled, toggle, permission }
}

export function AlertBellButton() {
  const { enabled, toggle, permission } = useBreakoutAlerts()
  const Icon = enabled ? Bell : BellOff
  const color = enabled
    ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10'
    : 'text-muted-foreground border-border/60 bg-background/70'
  const tooltip = enabled
    ? permission === 'granted'
      ? 'Alerts ON · click to disable'
      : 'Alerts ON (toasts only · notifications blocked)'
    : 'Click to enable breakout alerts'

  return (
    <button
      onClick={toggle}
      title={tooltip}
      className={`relative size-9 rounded-xl border flex items-center justify-center transition-colors hover:scale-105 ${color}`}
      aria-label="Toggle breakout alerts"
    >
      <Icon className="size-4" />
      {enabled && (
        <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-400 animate-pulse" />
      )}
    </button>
  )
}
