# SentryPulse

Realtime crypto bubble-map dashboard. 39 USDT-FUTURES markets from Bitget, live
multi-timeframe prediction coloring, funding-rate / open-interest overlays,
breakout radar, and an SSE-driven bubble map that updates ~every 850 ms.

**Live architecture** — this is a Node app, not a static site:

- Next.js 16 (App Router, `output: "standalone"`)
- Bitget public WebSocket + REST (no API key needed for public market data)
- SSE stream at `/api/bubble-map/stream` (~850 ms push cadence)
- In-memory candle state (no database at runtime)
- Optional ZAI SDK for news/social sentiment (falls back to keyword mode without it)

## Quick start (local)

```bash
npm install
npx prisma generate || true     # only needed if you touch db.ts
npm run dev                     # http://localhost:3000
```

The market engine connects to Bitget public WS on first request and fills the
bubble map within a few seconds.

## Deploy (free hosts)

This repo ships with a multi-stage `Dockerfile` that builds the standalone and
serves it. Pick a host that runs Node + allows long-running processes + SSE/WebSockets:

| Host | Free | RAM | Sleep? | Notes |
|------|------|-----|--------|-------|
| **Koyeb** | yes | 512MB | no | Connect this repo, Dockerfile detected, Free plan. |
| **Render** | yes | 512MB | yes (15 min) | Connect repo, `render.yaml` auto-configures it. |
| **Fly.io** | yes | 256MB | optional | `fly launch` → `fly deploy` (remote builder, no local Docker). |

> InfinityFree, GitHub Pages, Cloudflare Pages, Netlify, Vercel (static) will
> **not** run this app — they don't support Node servers / SSE / WebSockets.

### Koyeb (recommended — 512MB, no idle sleep)
1. Push this repo to GitHub.
2. koyeb.com → Create Service → GitHub → pick this repo → Dockerfile builder → Free.
3. Deploy. Public URL on first success.

### Render
1. Push to GitHub.
2. render.com → New + Web Service → connect repo. `render.yaml` is picked up
   automatically (env: docker, plan: free, health check `/`).
3. Deploy. Free tier sleeps after 15 min idle; first request wakes it in ~30 s
   and the engine re-fetches live data.

### Fly.io
```bash
curl -L https://fly.io/install.sh | sh
fly launch          # detects Dockerfile + fly.toml
fly deploy
```
256MB is tight — edit the runner `NODE_OPTIONS` in `Dockerfile` to
`--max-old-space-size=256` before deploying.

## Environment

No secrets are required for the core dashboard (Bitget public data needs no key).

| Var | Required | Purpose |
|-----|----------|---------|
| `PORT` | set by host | HTTP port (host injects this) |
| `HOSTNAME` | set by host | bind address (`0.0.0.0`) |
| `DATABASE_URL` | no | only if you use the Prisma models (unused at runtime) |
| `ZAI_*` | no | ZAI SDK creds for AI news/social sentiment; falls back to keyword mode |

## Project structure

```
src/
  app/                      Next.js App Router
    page.tsx                dashboard shell, mounts <BubbleMap/>
    layout.tsx              root layout + Toaster
    globals.css             tailwind + theme tokens
    api/
      bubble-map/stream/    SSE endpoint (~850ms push)
      bubble-map/           snapshot
      snapshot/ predict/ predict-mtf/ detail/ backtest/ status/
  components/
    dashboard/              BubbleMap, CoinDetailPanel, CandlestickPredictionChart, …
    ui/                     shadcn/ui components
  lib/
    market-engine.ts        Bitget WS/REST + in-memory candle state (the core)
    bubble-map.ts           bubble layout + prediction coloring
    news-service.ts social-service.ts   sentiment (ZAI SDK + keyword fallback)
    confluence.ts format.ts market-types.ts utils.ts
  hooks/                    use-bubble-map, use-market-data, use-toast, …
  store/                    zustand stores
public/                     robots.txt, logo.svg
Dockerfile                  multi-stage build → standalone runner
render.yaml  fly.toml       host blueprints
```

## Tech

Next.js 16 · React 19 · Tailwind 4 · shadcn/ui · zustand · recharts · Bitget WS · SSE
