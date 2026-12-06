import { getBubbleMap } from '@/lib/bubble-map'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs' // SSE streaming requires the Node runtime

// Realtime bubble-map stream (Server-Sent Events).
//
// Pushes the full bubble-map state on connect and then every PUSH_INTERVAL ms.
// The engine's Bitget WebSocket updates prices/funding/OI continuously; this
// poll the engine on a short cadence and serializes the fresh state, so the
// client sees sub-second-to-1s updates without REST polling. The expensive MTF
// bias is served from its 8s cache inside getBubbleMap(), so each push is cheap.
//
// The client connects with EventSource('/api/bubble-map/stream'), which
// auto-reconnects on drop. We stop pushing when the request aborts (client
// closed the tab / navigated away).

const PUSH_INTERVAL = 850 // ms

export async function GET(request: Request) {
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false

      const send = (obj: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`))
        } catch {
          // controller may already be closed
          closed = true
        }
      }

      const push = () => {
        try {
          send(getBubbleMap())
        } catch {
          // engine not ready yet — skip this tick
        }
      }

      // initial state immediately, then cadence
      push()
      const timer = setInterval(push, PUSH_INTERVAL)

      const cleanup = () => {
        closed = true
        clearInterval(timer)
        try {
          controller.close()
        } catch {
          // already closed
        }
      }

      // AbortController.signal fires when the client disconnects.
      request.signal.addEventListener('abort', cleanup, { once: true })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // Disable proxy buffering (Caddy / nginx) so events flush immediately.
      'X-Accel-Buffering': 'no',
    },
  })
}
