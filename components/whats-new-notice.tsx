"use client"

import { useEffect, useState } from "react"
import {
  Activity,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useI18n } from "@/components/i18n/i18n-provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export const WHATS_NEW_STORAGE_KEY =
  "chessticize_whats_new_arrow_duel_rating_2026_11_dismissed"

interface WhatsNewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAcknowledge?: () => void
}

export function WhatsNewDialog({
  open,
  onOpenChange,
  onAcknowledge,
}: WhatsNewDialogProps) {
  const { t } = useI18n()

  const handleConfirm = () => {
    onAcknowledge?.()
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl border-slate-200 dark:border-[#38383A] bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-[#F2F2F7] p-6">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
              <Sparkles className="h-3 w-3" />
              {t("whatsNew.badge")}
            </span>
            <span className="text-xs text-slate-500 dark:text-[#AEAEB2]">
              {t("whatsNew.dialogMeta")}
            </span>
          </div>
          <DialogTitle className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-[#F2F2F7]">
            {t("whatsNew.dialogTitle")}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {t("whatsNew.bannerSummary")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 my-1">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-[#38383A] bg-slate-50/75 dark:bg-[#262628] p-3.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              <Target className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
                {t("whatsNew.whatChangedTitle")}
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#D1D1D6]">
                {t("whatsNew.whatChangedBody")}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-[#38383A] bg-slate-50/75 dark:bg-[#262628] p-3.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 dark:bg-[#0B2A4D] text-blue-700 dark:text-[#4DA3FF]">
              <Activity className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
                {t("whatsNew.eloImpactTitle")}
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#D1D1D6]">
                {t("whatsNew.eloImpactBody")}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-[#38383A] bg-slate-50/75 dark:bg-[#262628] p-3.5">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-[#FFB340]">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F2F2F7]">
                {t("whatsNew.adjustTipTitle")}
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#D1D1D6]">
                {t("whatsNew.adjustTipBody")}
              </p>
            </div>
          </div>
        </div>

        <DialogFooter className="pt-1">
          <Button
            type="button"
            onClick={handleConfirm}
            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white"
          >
            {t("whatsNew.gotIt")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface WhatsNewBannerProps {
  className?: string
}

export function WhatsNewBanner({ className }: WhatsNewBannerProps) {
  const { t } = useI18n()
  const [dismissed, setDismissed] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    try {
      if (window.localStorage.getItem(WHATS_NEW_STORAGE_KEY) === "1") {
        setDismissed(true)
      }
    } catch {
      // Ignore storage read errors
    }
  }, [])

  const persistDismiss = () => {
    setDismissed(true)
    try {
      window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, "1")
    } catch {
      // Ignore storage write errors
    }
  }

  if (dismissed && !dialogOpen) {
    return null
  }

  return (
    <>
      {!dismissed && (
        <div
          role="region"
          aria-label={t("whatsNew.badge")}
          className={cn(
            "relative rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/75 dark:bg-emerald-950/35 px-4 py-3.5 pr-10 text-slate-800 dark:text-[#F2F2F7] shadow-2xs",
            className,
          )}
        >
          <button
            type="button"
            onClick={persistDismiss}
            aria-label={t("whatsNew.dismissAria")}
            className="absolute right-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-emerald-100/80 hover:text-slate-900 dark:text-[#AEAEB2] dark:hover:bg-emerald-900/50 dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="space-y-1 text-xs sm:text-sm leading-relaxed">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-emerald-100 dark:bg-emerald-900/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    {t("whatsNew.badge")}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-[#F2F2F7]">
                    {t("whatsNew.bannerTitle")}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-[#D1D1D6]">
                  {t("whatsNew.bannerSummary")}
                </p>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDialogOpen(true)}
              className="self-start sm:self-center shrink-0 border-emerald-300 dark:border-emerald-800 bg-white/90 dark:bg-[#1C1C1E] text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/70"
            >
              <span>{t("whatsNew.readDetails")}</span>
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      <WhatsNewDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onAcknowledge={persistDismiss}
      />
    </>
  )
}
