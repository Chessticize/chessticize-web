"use client"

import { useEffect, useRef, useState } from "react"
import { RefreshCw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"

/**
 * Registers the service worker in production builds and offers a reload when a new
 * version has installed. The new worker only takes over when the user asks for it.
 */
export function ServiceWorkerRegistration({ enabled = process.env.NODE_ENV === "production" }: { enabled?: boolean }) {
  const { t } = useI18n()
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  // "Later" hides the prompt until the next visit; the update applies on its own once every tab closes.
  const [dismissed, setDismissed] = useState(false)
  const reloadRequested = useRef(false)

  useEffect(() => {
    if (!enabled || !("serviceWorker" in navigator)) return
    const container = navigator.serviceWorker
    let registration: ServiceWorkerRegistration | null = null

    const onControllerChange = () => {
      // The first install also takes control; only reload when the user picked the update.
      if (reloadRequested.current) window.location.reload()
    }
    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && container.controller) setWaiting(worker)
      })
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void registration?.update().catch(() => {})
    }

    container.addEventListener("controllerchange", onControllerChange)
    document.addEventListener("visibilitychange", onVisible)
    container
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        registration = reg
        if (reg.waiting && container.controller) setWaiting(reg.waiting)
        reg.addEventListener("updatefound", () => watch(reg.installing))
      })
      .catch(() => {
        // The app works without the worker.
      })

    return () => {
      container.removeEventListener("controllerchange", onControllerChange)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [enabled])

  if (!waiting || dismissed) return null

  return (
    <div
      role="status"
      data-testid="pwa-update"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg dark:border-[#38383A] dark:bg-[#1C1C1E] lg:bottom-6"
    >
      <span className="flex-1 text-sm text-slate-800 dark:text-[#F2F2F7]">{t("pwa.update.available")}</span>
      <Button
        type="button"
        size="sm"
        onClick={() => {
          reloadRequested.current = true
          waiting.postMessage({ type: "SKIP_WAITING" })
        }}
      >
        <RefreshCw className="mr-1.5 h-4 w-4" />
        {t("pwa.update.reload")}
      </Button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t("common.close")}
        className="-mr-1 rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-[#AEAEB2] dark:hover:bg-[#2C2C2E] dark:hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
