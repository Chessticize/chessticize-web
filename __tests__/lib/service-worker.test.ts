import { describe, expect, it, vi } from "vitest"
import { SERVICE_WORKER_SOURCE } from "@/lib/pwa/service-worker"

type Handler = (event: any) => void

function loadWorker() {
  const handlers: Record<string, Handler> = {}
  const self = {
    location: { origin: "https://chessticize.test" },
    addEventListener: (type: string, handler: Handler) => {
      handlers[type] = handler
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
  }
  const cache = { match: async () => undefined, put: async () => undefined }
  const caches = { open: async () => cache }
  const response = { ok: true, type: "basic", redirected: false, clone: () => response }
  new Function("self", "caches", "fetch", SERVICE_WORKER_SOURCE.replace("__SW_VERSION__", "test"))(self, caches, vi.fn().mockResolvedValue(response))
  return { handlers, self }
}

function fetchEvent(url: string, init: { method?: string; mode?: string } = {}) {
  return { request: { url, method: init.method ?? "GET", mode: init.mode ?? "cors" }, respondWith: vi.fn() }
}

describe("service worker routing", () => {
  const { handlers, self } = loadWorker()
  const origin = "https://chessticize.test"

  it("never handles API, auth, non-GET or cross-origin requests", () => {
    for (const event of [
      fetchEvent(`${origin}/api/firebase-init`),
      fetchEvent(`${origin}/__/auth/handler`, { mode: "navigate" }),
      fetchEvent(`${origin}/auth`, { mode: "navigate" }),
      fetchEvent(`${origin}/auth/magic-link?x=1`, { mode: "navigate" }),
      fetchEvent(`${origin}/login`, { mode: "navigate" }),
      fetchEvent(`${origin}/_next/static/chunks/a.js`, { method: "POST" }),
      fetchEvent("https://api.chessticize.com/api/v2/me/bootstrap"),
      fetchEvent(`${origin}/sw.js`),
    ]) {
      handlers.fetch(event)
      expect(event.respondWith, event.request.url).not.toHaveBeenCalled()
    }
  })

  it("serves pages and static assets, and leaves other same-origin requests alone", () => {
    for (const url of [`${origin}/_next/static/chunks/a.js`, `${origin}/icons/icon-192x192.png`, `${origin}/stockfish/sf16-7.wasm`, `${origin}/pieces/merida/wK.svg`]) {
      const event = fetchEvent(url)
      handlers.fetch(event)
      expect(event.respondWith, url).toHaveBeenCalled()
    }
    const page = fetchEvent(`${origin}/puzzle-sprint`, { mode: "navigate" })
    handlers.fetch(page)
    expect(page.respondWith).toHaveBeenCalled()
    const other = fetchEvent(`${origin}/robots.txt`)
    handlers.fetch(other)
    expect(other.respondWith).not.toHaveBeenCalled()
  })

  it("only takes over when asked", () => {
    handlers.message({ data: { type: "NOPE" } })
    expect(self.skipWaiting).not.toHaveBeenCalled()
    handlers.message({ data: { type: "SKIP_WAITING" } })
    expect(self.skipWaiting).toHaveBeenCalled()
  })
})
