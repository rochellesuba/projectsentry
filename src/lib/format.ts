// Formatting helpers

export const formatPrice = (n: number): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (abs >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 4 })
  if (abs >= 0.01) return n.toLocaleString('en-US', { maximumFractionDigits: 6 })
  return n.toExponential(2)
}

export const formatPct = (n: number, digits = 2): string => {
  if (n === null || n === undefined || Number.isNaN(n)) return '—'
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toFixed(digits)}%`
}

export const formatTime = (ts: number): string => {
  const d = new Date(ts)
  const hh = d.getHours().toString().padStart(2, '0')
  const mm = d.getMinutes().toString().padStart(2, '0')
  const ss = d.getSeconds().toString().padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

export const formatRelative = (ts: number): string => {
  const diff = Date.now() - ts
  if (diff < 60_000) return `${Math.round(diff / 1000)}s ago`
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`
  return `${Math.round(diff / 3_600_000)}h ago`
}

export const scoreColor = (score: number): string => {
  if (score >= 50) return 'text-emerald-400'
  if (score >= 25) return 'text-emerald-300'
  if (score <= -50) return 'text-rose-400'
  if (score <= -25) return 'text-rose-300'
  return 'text-amber-300'
}

export const scoreBg = (score: number): string => {
  if (score >= 35) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  if (score <= -35) return 'bg-rose-500/15 text-rose-300 border-rose-500/30'
  return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
}

export const dirLabel = (dir: 'long' | 'short' | 'neutral'): string =>
  dir === 'long' ? 'LONG' : dir === 'short' ? 'SHORT' : 'NEUTRAL'

export const dirColor = (dir: 'long' | 'short' | 'neutral'): string =>
  dir === 'long'
    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    : dir === 'short'
    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
