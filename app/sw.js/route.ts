import { SERVICE_WORKER_SOURCE } from "@/lib/pwa/service-worker"

// Generated at build time, stamped with the deploy's commit so every deploy is a new worker.
export const dynamic = "force-static"

const VERSION = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.NEXT_PUBLIC_BUILD_ID || `build-${Date.now()}`).slice(0, 12)

export function GET() {
  return new Response(SERVICE_WORKER_SOURCE.replace("__SW_VERSION__", VERSION), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
    },
  })
}
