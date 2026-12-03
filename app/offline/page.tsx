"use client"

import { WifiOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/i18n/i18n-provider"

/** Shown by the service worker when a page isn't available offline. */
export default function OfflinePage() {
  const { t } = useI18n()
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 dark:bg-[#0B0D12]">
      <div className="max-w-sm text-center">
        <WifiOff className="mx-auto h-8 w-8 text-slate-400 dark:text-[#8E8E93]" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-[#F2F2F7]">{t("pwa.offline.title")}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#AEAEB2]">{t("pwa.offline.body")}</p>
        <Button type="button" className="mt-6" onClick={() => window.location.reload()}>
          {t("common.tryAgain")}
        </Button>
      </div>
    </main>
  )
}
